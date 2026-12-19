-- The server reads an optional, precomputed public season. A cold cache has no rows.
create table if not exists public.season_snapshot_cache (
  cache_key text primary key,
  payload jsonb not null
);
alter table public.season_snapshot_cache enable row level security;
revoke all on public.season_snapshot_cache from public, anon, authenticated;
grant select, insert, update, delete on public.season_snapshot_cache to service_role;

-- The UPDATE trigger does not cover the initial INSERT of a self profile.
-- Keep profiles_admin_all for authorized role management.
alter policy profiles_self_insert on public.profiles
  with check (id = auth.uid() and role <> 'admin'::public.user_role);

