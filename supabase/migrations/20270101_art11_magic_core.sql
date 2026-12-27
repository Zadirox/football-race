-- ART-11: preserve superseded unfinished attempts as an audit trail, without
-- a defeat/cooldown and without creating any confirmed win, reward or progress.
-- Old completed attempts and all other trials are deliberately untouched.
begin;
alter table public.winter_trial_attempts
  drop constraint if exists winter_trial_attempts_status_check;
alter table public.winter_trial_attempts
  add constraint winter_trial_attempts_status_check
  check (status in ('active', 'won', 'lost', 'expired') or (status = 'voided' and trial_id = 'magic'));
update public.winter_trial_attempts a
   set status = 'voided', finished_at = greatest(a.play_at, clock_timestamp())
 where a.trial_id = 'magic'
   and a.rules_version <> 'magic-core/1.0.0'
   and a.status = 'active'
   and not exists (select 1 from public.winter_trial_wins w where w.attempt_id = a.id);
commit;
