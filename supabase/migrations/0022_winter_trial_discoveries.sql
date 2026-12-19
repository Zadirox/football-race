-- The map's server-side discovery handler writes rows after validating the activation.
create table public.winter_trial_discoveries (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  trial_id text not null check (trial_id in (
    'grinch', 'snowman', 'gift', 'fan', 'passenger', 'magic', 'chimneySanta', 'manholeUltra'
  )),
  discovered_at timestamptz not null default now(),
  primary key (profile_id, trial_id)
);

alter table public.winter_trial_discoveries enable row level security;

create policy winter_trial_discoveries_read_own on public.winter_trial_discoveries
  for select to authenticated using (profile_id = auth.uid());

revoke all on public.winter_trial_discoveries from public, anon, authenticated;
grant select on public.winter_trial_discoveries to authenticated;
grant select, insert on public.winter_trial_discoveries to service_role;
