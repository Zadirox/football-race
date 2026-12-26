-- Наблюдения для интерфейса. Контур начислений и его кэш подтверждений не читают эту таблицу.
create table public.bonus2_live_impact (
  match_id uuid primary key references public.matches(id) on delete cascade,
  binding jsonb not null,
  attempted_phase text check (attempted_phase in ('live','ft')),
  observed_phase text check (observed_phase in ('live','ft')),
  fetched_at timestamptz,
  players jsonb,
  last_error boolean not null default false,
  attempts int not null default 0,
  next_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz
);
alter table public.bonus2_live_impact enable row level security;
revoke all on public.bonus2_live_impact from public,anon,authenticated;

create view public.bonus2_live_candidates with (security_invoker=true) as
select m.id, m.status, m.kickoff_utc,
  jsonb_build_array(g->>'flashId',g#>>'{homeTeam,flashId}',g#>>'{awayTeam,flashId}',
    g#>>'{homeTeam,id}',g#>>'{awayTeam,id}') binding,
  exists(select from public.lineup_slots l where l.match_id=m.id and l.card_instance_id is not null) has_slots
from public.matches m
left join public.bonus2_match_links b on b.match_id=m.id and b.revoked_at is null
  and b.provider=m.provider and b.external_id=m.external_id and b.kickoff=m.kickoff_utc
  and b.league_code=m.league_code and b.home_name=m.home_name and b.away_name=m.away_name
  and (m.status<>'FT' or (b.game->>'homeResult'=m.home_score::text and b.game->>'awayResult'=m.away_score::text))
cross join lateral (select coalesce(b.game,case when m.provider='sstats' and m.raw->>'id'=m.external_id
  and case when pg_input_is_valid(m.raw->>'date','timestamp with time zone') then (m.raw->>'date')::timestamptz=m.kickoff_utc else false end then m.raw end) g) source
where m.status in ('LIVE','HT','FT')
  and g->>'flashId'<>'' and g#>>'{homeTeam,flashId}'<>g#>>'{awayTeam,flashId}'
  and g#>>'{homeTeam,id}'<>g#>>'{awayTeam,id}'
  and (m.provider<>'sstats' or nullif(m.raw->>'flashId','') is null or m.raw->>'flashId'=g->>'flashId')
  and (b.match_id is not null or not exists(select from public.bonus2_match_links canonical
    where canonical.revoked_at is null and canonical.match_id<>m.id and canonical.game->>'flashId'=g->>'flashId'))
  and not exists(select from public.bonus2_match_links revoked where revoked.match_id=m.id and revoked.revoked_at is not null)
  and exists(select from public.matchday_matches mm join public.matchdays d on d.id=mm.matchday_id
    join public.seasons s on s.id=d.season_id and s.status='active' where mm.match_id=m.id and mm.in_scope);
revoke all on public.bonus2_live_candidates from public,anon,authenticated;
