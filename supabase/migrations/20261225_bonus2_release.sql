-- Сопоставление проверяется отдельно от изменяемого matches.raw.
create table public.bonus2_match_links (
 match_id uuid primary key references public.matches(id),
 provider text not null check(provider in ('football-data','sstats')),
 external_id text not null, league_code text not null, kickoff timestamptz not null,
 home_name text not null, away_name text not null,
 game jsonb not null, evidence text not null check(length(trim(evidence))>0),
 verified_at timestamptz not null default now(), revoked_at timestamptz,
 check ((game->>'statusName'='Finished' and game->>'id'<>'' and game->>'flashId'<>''
   and game#>>'{season,league,id}'<>'' and game#>>'{homeTeam,id}'<>game#>>'{awayTeam,id}'
   and game#>>'{homeTeam,flashId}'<>game#>>'{awayTeam,flashId}'
   and (game->>'date')::timestamptz=kickoff
   and (provider<>'sstats' or external_id=game->>'id')) is true)
);
create unique index bonus2_unique_ls on public.bonus2_match_links ((game->>'flashId'));
create unique index bonus2_unique_sa on public.bonus2_match_links ((game->>'id'));
create table public.bonus2_checks (
 slot_id uuid references public.lineup_slots(id) on delete cascade,
 mode text check(mode in ('shadow','enabled')), primary key(slot_id,mode),
 context_key text not null, first_ft timestamptz not null default now(),
 second_at timestamptz not null, next_at timestamptz,
 phase text not null default 'first' check(phase in ('first','second','late','review','done')),
 attempt int not null default 0, retry_from timestamptz, claim uuid,
 sample text, sampled_at timestamptz, reason text
);
create table public.bonus2_observations (
 slot_id uuid not null, mode text not null, claim uuid primary key,
 observed_at timestamptz not null default clock_timestamp(), digest text not null,
 stats jsonb not null, multiplier numeric not null, phase text not null,
 foreign key(slot_id,mode) references public.bonus2_checks on delete cascade
);
alter table public.bonus2_match_links enable row level security;
alter table public.bonus2_checks enable row level security;
alter table public.bonus2_observations enable row level security;
revoke all on public.bonus2_match_links, public.bonus2_checks, public.bonus2_observations from public,anon,authenticated;
-- До первого перемещения после открытия дня фиксируем исходную позицию.
create table public.bonus2_open_positions(
 season_id uuid not null, profile_id uuid not null, game_date date not null, position int not null,
 primary key(season_id,profile_id,game_date)
);
alter table public.bonus2_open_positions enable row level security;
revoke all on public.bonus2_open_positions from public,anon,authenticated;
create function public.bonus2_save_position() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.bonus2_open_positions
 select old.season_id,old.profile_id,d.game_date,old.position from public.matchdays d
 where d.season_id=old.season_id and d.opens_at<=now()
 and not exists(select from public.catchup_daily_snapshots s where s.season_id=d.season_id
   and s.profile_id=old.profile_id and s.game_date=d.game_date and s.engine_mode='enabled')
 and exists(select from public.bonus2_engine_settings where key='b13_release'
   and value->>'mode' in ('shadow','enabled') and d.opens_at >= (value->>'boundary')::timestamptz)
 on conflict do nothing;
 return new;
end $$;
revoke all on function public.bonus2_save_position() from public,anon,authenticated;
create trigger bonus2_save_position before update of position on public.season_players
 for each row when(old.position is distinct from new.position) execute function public.bonus2_save_position();

-- Одобрение относится к конкретному набору результатов. Смена данных снимает публикацию.
create table public.bonus2_week_publications(
 season_id uuid references public.seasons(id), week_start date, primary key(season_id,week_start),
 approved_version text not null, coverage_evidence text not null check(length(trim(coverage_evidence))>0),
 approved_by uuid not null references public.profiles(id), approved_at timestamptz not null default now(),
 check(extract(isodow from week_start)=1)
);
alter table public.bonus2_week_publications enable row level security;
revoke all on public.bonus2_week_publications from public,anon,authenticated;
create view public.bonus2_week_review with (security_invoker=true) as
with games as (
 select d.season_id,m.id, date_trunc('week',m.kickoff_utc at time zone 'Europe/Moscow')::date wk,
 m.status,m.kickoff_utc,m.home_name,m.away_name,b.game->>'flashId' link
 from public.matchdays d join public.matchday_matches mm on mm.matchday_id=d.id and mm.in_scope
 join public.matches m on m.id=mm.match_id
 left join public.bonus2_match_links b on b.match_id=m.id and b.revoked_at is null
 where m.status not in ('CANC','ABD')
)
select g.season_id,g.wk week_start,
 bool_and(coalesce(g.status='FT' and g.link=e.provider_match_id and e.finalizable_now
   and e.finalized_at is not null and e.status='resolved' and e.participated and e.provider_player_id is not null
   and (e.source_stats->>'minutesPlayed')::float>0,false)) as covered,
 count(distinct g.id) games,count(distinct l.id) slots,
 md5(jsonb_agg(jsonb_build_array(g.id,extract(epoch from g.kickoff_utc),g.home_name,g.away_name,g.link,
 l.id,e.provider_player_id,e.evaluation_hash,e.max_proven_level,e.position_group,e.source_stats->>'minutesPlayed')
 order by g.id,l.id)::text) as version
from games g left join public.lineup_slots l on l.match_id=g.id and l.season_id=g.season_id
left join public.player_performance_evaluations e on e.lineup_slot_id=l.id and e.engine_mode='enabled'
group by g.season_id,g.wk;
revoke all on public.bonus2_week_review from public,anon,authenticated;

create table public.bonus2_runner(
 singleton boolean primary key default true check(singleton),
 owner uuid, expires_at timestamptz not null default '-infinity',
 last_finished timestamptz, last_status text
);
insert into public.bonus2_runner default values;
alter table public.bonus2_runner enable row level security;
revoke all on public.bonus2_runner from public,anon,authenticated;

-- При позднем изменении старой проводки сохраняем сумму на открытие ещё не снятого дня.
create table public.bonus2_open_scores(
 season_id uuid not null, profile_id uuid not null, game_date date not null, points int not null,
 primary key(season_id,profile_id,game_date)
);
alter table public.bonus2_open_scores enable row level security;
revoke all on public.bonus2_open_scores from public,anon,authenticated;
create function public.bonus2_save_score() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.bonus2_open_scores
 select old.season_id,old.profile_id,d.game_date,
   (select coalesce(sum(e.points),0) from public.score_events e where e.season_id=d.season_id
      and e.profile_id=old.profile_id and e.created_at<d.opens_at)
 from public.matchdays d where d.season_id=old.season_id and d.opens_at<=now() and old.created_at<d.opens_at
 and exists(select from public.bonus2_engine_settings where key='b13_release'
   and value->>'mode' in ('shadow','enabled') and d.opens_at >= (value->>'boundary')::timestamptz)
 and not exists(select from public.catchup_daily_snapshots s where s.season_id=d.season_id
   and s.profile_id=old.profile_id and s.game_date=d.game_date and s.engine_mode='enabled')
 on conflict do nothing;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function public.bonus2_save_score() from public,anon,authenticated;
create trigger bonus2_save_score before update of points or delete on public.score_events
 for each row execute function public.bonus2_save_score();
