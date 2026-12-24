-- Завершение до исчерпания 519. Только когда исчерпаны все плановые проверки, кроме отложенных вручную.
create function public.b16_finish_budget() returns trigger language plpgsql set search_path='' as $$
begin
 if new.last_status='ok'
   and exists(select from public.sstats_budget where singleton and daily_limit=729 and observe_reserved=579 and b16_reserved>=231)
   and (select count(*) from public.bonus2_protocol_queue)>=173
   and not exists(select from public.bonus2_protocol_queue where lease is not null or isfinite(next_at) or reason='parser_refresh')
   and not exists(select from public.bonus2_checks where mode='shadow' and (claim is not null or isfinite(next_at)))
 then
   update public.sstats_budget set daily_limit=10000,observe_reserved=60
     where singleton and daily_limit=729 and observe_reserved=579;
 end if;
 return new;
end $$;
revoke all on function public.b16_finish_budget() from public,anon,authenticated;
create trigger b16_finish after update of last_finished on public.bonus2_runner
 for each row execute function public.b16_finish_budget();
