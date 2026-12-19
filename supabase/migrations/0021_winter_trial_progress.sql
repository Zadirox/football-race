-- Only server-side verifiers can write attempts. Seeds, layouts and answers are private to the server.
create table public.winter_trial_attempts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  trial_id text not null check (trial_id in (
    'grinch', 'snowman', 'gift', 'fan', 'passenger', 'magic', 'chimneySanta', 'manholeUltra'
  )),
  rules_version text not null,
  seed text not null,
  started_at timestamptz not null default now(),
  play_at timestamptz not null,
  expires_at timestamptz not null,
  finished_at timestamptz,
  status text not null default 'active' check (status in ('active', 'won', 'lost', 'expired')),
  game_state jsonb not null,
  check (expires_at > play_at and play_at >= started_at),
  check (finished_at is null or finished_at >= play_at),
  check ((status = 'active') = (finished_at is null)),
  unique (id, profile_id, trial_id)
);

create unique index winter_trial_one_active_per_player
  on public.winter_trial_attempts (profile_id, trial_id) where status = 'active';

create index winter_trial_failed_attempts
  on public.winter_trial_attempts (profile_id, trial_id, finished_at desc)
  where status in ('lost', 'expired');

create table public.winter_trial_wins (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  trial_id text not null,
  attempt_id uuid not null,
  won_at timestamptz not null,
  primary key (profile_id, trial_id),
  foreign key (attempt_id, profile_id, trial_id)
    references public.winter_trial_attempts (id, profile_id, trial_id) on delete cascade
);

alter table public.winter_trial_attempts enable row level security;
alter table public.winter_trial_wins enable row level security;

create policy winter_trial_wins_read_own on public.winter_trial_wins
  for select to authenticated using (profile_id = auth.uid());

revoke all on public.winter_trial_attempts, public.winter_trial_wins from public, anon, authenticated;
grant select on public.winter_trial_wins to authenticated;
grant select, insert, update on public.winter_trial_attempts to service_role;
grant select, insert on public.winter_trial_wins to service_role;
