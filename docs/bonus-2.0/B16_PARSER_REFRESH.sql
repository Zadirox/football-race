-- Однократная постановка пропущенных замен старой версии. Не сбрасывает попытки и приоритет новых матчей.
with resumed as (
 update public.bonus2_protocol_queue set reason='parser_refresh',next_at=now()
 where updated_at<'2026-12-24 12:40:09+00' and reason='incomplete' and stage=0
   and protocol is not null and attempt<6 and lease is null and not isfinite(next_at)
   and exists(select from public.sstats_budget where singleton and b16_reserved=231)
   and exists(select from public.bonus2_engine_settings where key='b13_release' and value->>'mode'='shadow')
 returning match_id
) select count(*) as queued from resumed;
