-- psql -v boundary=... -v mode=shadow (либо enabled). Только чтение.
begin isolation level repeatable read read only;
select current_database(),current_user,now(), :'boundary'::timestamptz as activation;
select key,value->>'mode' as mode,value->>'boundary' as boundary
from public.bonus2_engine_settings where key in ('b13_release','bonus2_isolated_test_contour');
select rpm,daily_limit,cardinality(daily_starts) reserved,cooldown from public.sstats_budget;
select expires_at,last_finished,last_status from public.bonus2_runner;
select relname,relrowsecurity,has_table_privilege('anon',oid,'SELECT') anon_read,
  has_table_privilege('authenticated',oid,'UPDATE') authenticated_write
from pg_class where relnamespace='public'::regnamespace and relkind='r'
 and (relname like 'bonus2_%' or relname like 'sstats_%' or relname like 'catchup_%');
with cards_in_game as (
 select c.id,(case cs.kind when 'club' then 'club:'||cl.slug else 'nation:'||nt.slug end)||':'||c.player_slug k
 from cards c join card_sets cs on cs.id=c.set_id
 left join clubs cl on cl.id=c.club_id left join national_teams nt on nt.id=c.national_team_id
)
select count(*) cards,count(distinct k) card_keys,count(distinct k) filter(where ls.id is not null) historical_pairs
from cards_in_game c left join player_provider_identities sa on sa.internal_player_key=c.k
 and sa.provider='sstats_sa' and sa.status in ('confirmed','auto_confirmed')
left join player_provider_identities ls on ls.internal_player_key=c.k and ls.provider='sstats_ls'
 and ls.status in ('confirmed','auto_confirmed') and ls.canonical_player_key=sa.canonical_player_key
 and ls.provider_birth_date=sa.provider_birth_date;
select d.id,d.game_date,p.profile_id,count(s.id) snapshots
from matchdays d join season_players p on p.season_id=d.season_id and p.is_active and p.joined_at<=d.opens_at
left join catchup_daily_snapshots s on s.profile_id=p.profile_id and s.season_id=p.season_id
 and s.game_date=d.game_date and s.engine_mode=:'mode'
where d.opens_at>=:'boundary'::timestamptz and d.opens_at<=now()
group by d.id,d.game_date,p.profile_id having count(s.id)<>1;
select m.id,m.provider,m.external_id,m.league_code,m.kickoff_utc,m.home_name,m.away_name,
 b.game->>'flashId' ls,b.game->>'id' sa,b.game#>>'{season,league,id}' league,
 b.game#>>'{homeTeam,id}' home_sa,b.game#>>'{awayTeam,id}' away_sa,
 b.game#>>'{homeTeam,flashId}' home_ls,b.game#>>'{awayTeam,flashId}' away_ls,
 coalesce(b.provider=m.provider and b.external_id=m.external_id and b.kickoff=m.kickoff_utc
 and b.league_code=m.league_code and b.home_name=m.home_name and b.away_name=m.away_name
 and b.game->>'homeResult'=m.home_score::text and b.game->>'awayResult'=m.away_score::text,false) as context_matches,
 count(distinct l.id) slots,count(distinct c.slot_id) checks
from matches m join lineup_slots l on l.match_id=m.id
left join bonus2_match_links b on b.match_id=m.id and b.revoked_at is null
left join bonus2_checks c on c.slot_id=l.id and c.mode=:'mode'
where m.status='FT' and m.kickoff_utc>=:'boundary'::timestamptz
group by m.id,b.match_id order by m.kickoff_utc;
select slot_id,phase,reason,attempt,next_at from bonus2_checks
where mode=:'mode' and phase<>'done' and (next_at is null or next_at<now()-interval '10 minutes');
select e.id from player_performance_evaluations e join matches m on m.id=e.match_id
left join player_match_stat_snapshots st on st.id=e.snapshot_id
left join lineup_card_results r on r.lineup_slot_id=e.lineup_slot_id
where e.engine_mode='enabled' and e.provider='sstats_ls' and m.kickoff_utc>=:'boundary'::timestamptz
 and (st.id is null or st.provider_player_id<>e.provider_player_id or st.provider_match_id<>e.provider_match_id
   or r.method='manual' or (e.awarded_points>0 and not coalesce(r.awarded,false)));
select season_id,week_start,games,slots,covered,version from bonus2_week_review
where week_start>=(:'boundary'::timestamptz at time zone 'Europe/Moscow')::date-6;
rollback;
