-- Ограничение согласованной пробы B16. Счётчик меняется до HTTP в одной транзакции с суточной квотой.
create or replace function public.b16_pilot_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if new.b16_reserved<>old.b16_reserved+1 or new.b16_reserved>519 then
   raise exception 'B16: invalid reservation';
 end if;
 if old.b16_reserved=6 and not (
   exists(select from public.bonus2_runner r
     join public.bonus2_protocol_queue q on q.preliminary_at<=r.last_finished
     join public.bonus2_match_links b on b.match_id=q.match_id and b.revoked_at is null
     join public.player_performance_evaluations e on e.match_id=b.match_id
     join public.player_match_stat_snapshots s on s.id=e.snapshot_id
     join public.lineup_slots l on l.id=e.lineup_slot_id and l.match_id=b.match_id
       and l.card_instance_id=e.card_instance_id and l.profile_id=e.profile_id and l.season_id=e.season_id
     join public.matches m on m.id=b.match_id and m.status='FT'
     where r.singleton and q.protocol is not null and jsonb_array_length(q.protocol)>0
       and s.provider_match_id=b.game->>'flashId' and s.provider_player_id=e.provider_player_id
       and e.provider_match_id=s.provider_match_id and e.engine_mode='shadow' and e.status='resolved'
       and e.source_stats->>'rating' is not null and s.minutes_played>0
       and e.awarded_points=0 and e.topup_points=0)
   and exists(select from public.bonus2_engine_settings where key='b13_release' and value->>'mode'='shadow')
   and not exists(select from public.player_performance_evaluations
     where engine_mode='enabled' or awarded_points<>0 or topup_points<>0)
 ) then
   raise exception 'B16: pilot not verified';
 end if;
 -- После последнего резерва B16 штатная синхронизация получает постоянную квоту.
 if new.b16_reserved=519 and new.daily_limit=729 and new.observe_reserved=579 then
   new.daily_limit:=10000;
   new.observe_reserved:=60;
 end if;
 return new;
end $$;
revoke all on function public.b16_pilot_guard() from public,anon,authenticated;
