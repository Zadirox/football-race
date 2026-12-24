-- Только чтение. Не список для прямой выдачи. Перед начислением обязательна проверка движка.
select d.game_date,l.match_id,c.phase,c.reason,c.next_at,
  count(*) as slots,count(s.id) as enabled_snapshots,
  count(*) filter(where e.finalized_at is not null and e.finalizable_now) as stable_shadow
from bonus2_checks c join lineup_slots l on l.id=c.slot_id
join matchdays d on d.id=l.matchday_id join seasons se on se.id=l.season_id and se.status='active'
left join catchup_daily_snapshots s on s.season_id=l.season_id and s.profile_id=l.profile_id
  and s.game_date=d.game_date and s.engine_mode='enabled'
left join lateral (select finalized_at,finalizable_now from player_performance_evaluations
  where lineup_slot_id=l.id and engine_mode='shadow' order by last_evaluated_at desc limit 1) e on true
where c.mode='shadow' and not exists(select from lineup_card_results r where r.lineup_slot_id=l.id)
  and not exists(select from score_events x where x.ref_id=l.id and x.kind='lineup_bonus' and x.season_id=l.season_id and x.profile_id=l.profile_id)
group by 1,2,3,4,5 order by 1,2;
