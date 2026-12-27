-- ART-11.1: only magic gains three confirmed-defeat chances per cycle.
-- Historical failures are NOT imported. Running ART-11.0 core attempts use the
-- same deterministic engine: retain their ID, state, timer, and resume position.
begin;
create table if not exists public.winter_magic_attempt_cycles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  losses smallint not null default 0 check (losses between 0 and 3),
  cycle_started_at timestamptz not null default clock_timestamp(),
  cooldown_until timestamptz,
  check ((losses = 3) = (cooldown_until is not null))
);
alter table public.winter_magic_attempt_cycles enable row level security;
revoke all on public.winter_magic_attempt_cycles from public, anon, authenticated;
grant select, insert, update on public.winter_magic_attempt_cycles to service_role;
update public.winter_trial_attempts
   set rules_version='magic-core/1.1.0'
 where trial_id='magic' and status='active' and rules_version='magic-core/1.0.0';
commit;
