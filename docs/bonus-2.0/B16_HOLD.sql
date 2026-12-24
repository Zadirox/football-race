-- Пауза неполных данных B16, без расхода новых попыток.
create or replace function public.b16_hold_missing() returns trigger language plpgsql set search_path='' as $$
begin
 new.next_at:='infinity'::timestamptz;
 return new;
end $$;
revoke all on function public.b16_hold_missing() from public,anon,authenticated;
create trigger b16_hold before update on public.bonus2_checks for each row
 when (new.mode='shadow' and new.claim is null and new.reason in ('no_stats','incomplete_stats') and new.next_at is not null)
 execute function public.b16_hold_missing();
create trigger b16_hold before update on public.bonus2_protocol_queue for each row
 when (new.lease is null and new.reason='incomplete' and new.next_at is not null)
 execute function public.b16_hold_missing();
update public.bonus2_checks set next_at=next_at where mode='shadow' and claim is null and reason in ('no_stats','incomplete_stats') and next_at is not null;
update public.bonus2_protocol_queue set next_at=next_at where lease is null and reason='incomplete' and next_at is not null;
