create table if not exists public.game_update_auto_show_claims (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  release_id text not null references public.game_update_releases(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (profile_id, release_id)
);
comment on table public.game_update_auto_show_claims is 'Idempotent auto-show claim to prevent double visual presentation across devices; does not mark release as seen.';

alter table public.game_update_auto_show_claims enable row level security;

drop policy if exists game_update_auto_show_claims_read_own on public.game_update_auto_show_claims;
create policy game_update_auto_show_claims_read_own
  on public.game_update_auto_show_claims
  for select
  using (auth.uid() = profile_id);

revoke all on table public.game_update_auto_show_claims from anon, authenticated;
grant select on table public.game_update_auto_show_claims to authenticated;
grant all on table public.game_update_auto_show_claims to service_role;
