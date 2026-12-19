-- 0029: Server-authoritative per-profile game update seen state.
create table if not exists public.game_update_seen (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  release_id text not null references public.game_update_releases(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (profile_id, release_id)
);

create index if not exists game_update_seen_profile_seen_idx
  on public.game_update_seen (profile_id, seen_at desc);

alter table public.game_update_seen enable row level security;

drop policy if exists game_update_seen_read_own on public.game_update_seen;
create policy game_update_seen_read_own on public.game_update_seen
  for select to authenticated using (profile_id = auth.uid());

-- Writes go through server action using authenticated session + SQL transaction.
-- No direct client insert/update/delete to prevent forged profile IDs / arbitrary writes.
revoke all on public.game_update_seen from public, anon, authenticated;
grant select on public.game_update_seen to authenticated;
grant select, insert, update, delete on public.game_update_seen to service_role;

comment on table public.game_update_seen is 'Idempotent per-profile seen markers for published game update releases.';
