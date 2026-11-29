-- 0018: Achievements Phase 1 core schema.
-- Stores per-user achievement progress, append-only grant ledger, unlock seen state, and privacy settings.
-- Grant idempotency key: (profile_id, achievement_id, tier, coalesce(season_id, zero-uuid)).

create table if not exists achievement_user_state (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  season_id uuid references seasons(id) on delete cascade,
  achievement_id text not null,
  progress integer not null default 0 check (progress >= 0),
  highest_tier text check (highest_tier in ('bronze', 'silver', 'gold', 'diamond')),
  unlocked_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Lifetime rows use NULL season_id; Postgres unique allows multiple NULLs, so enforce scope with expression index.
create unique index if not exists achievement_user_state_scope_idx
  on achievement_user_state (
    profile_id,
    achievement_id,
    coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create index if not exists achievement_user_state_profile_idx
  on achievement_user_state (profile_id, updated_at desc);

create index if not exists achievement_user_state_profile_season_idx
  on achievement_user_state (profile_id, season_id, updated_at desc);

create table if not exists achievement_grants (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  season_id uuid references seasons(id) on delete cascade,
  achievement_id text not null,
  tier text not null check (tier in ('bronze', 'silver', 'gold', 'diamond')),
  reward_kind text not null check (reward_kind in ('badge', 'points', 'pack', 'valuable_pack', 'cosmetic', 'showcase')),
  reward_amount integer check (reward_amount is null or reward_amount >= 0),
  reward_note text,
  granted_at timestamptz not null default now()
);

-- Append-only idempotency ledger: same profile+achievement+tier+season scope can be granted only once.
create unique index if not exists achievement_grants_idempotency_idx
  on achievement_grants (
    profile_id,
    achievement_id,
    tier,
    coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create index if not exists achievement_grants_profile_granted_idx
  on achievement_grants (profile_id, granted_at desc);

create index if not exists achievement_grants_profile_season_idx
  on achievement_grants (profile_id, season_id, granted_at desc);

create index if not exists achievement_grants_achievement_idx
  on achievement_grants (achievement_id, granted_at desc);

create table if not exists achievement_unlock_seen (
  grant_id uuid not null references achievement_grants(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (grant_id, profile_id)
);

create index if not exists achievement_unlock_seen_profile_idx
  on achievement_unlock_seen (profile_id, seen_at desc);

create index if not exists achievement_unlock_seen_profile_grant_idx
  on achievement_unlock_seen (profile_id, grant_id);

create table if not exists achievement_privacy (
  profile_id uuid primary key references profiles(id) on delete cascade,
  mode text not null default 'public' check (mode in ('public', 'hidden', 'showcase_only')),
  showcase_achievement_ids text[] not null default '{}'::text[],
  updated_at timestamptz not null default now()
);

create index if not exists achievement_privacy_mode_idx
  on achievement_privacy (mode);

alter table achievement_user_state enable row level security;
alter table achievement_grants enable row level security;
alter table achievement_unlock_seen enable row level security;
alter table achievement_privacy enable row level security;

-- User state: owner/admin read only. Writes are performed by trusted server/service role.
drop policy if exists achievement_user_state_read on achievement_user_state;
create policy achievement_user_state_read on achievement_user_state for select
  using (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_user_state_admin_write on achievement_user_state;
create policy achievement_user_state_admin_write on achievement_user_state for all
  using (public.is_admin()) with check (public.is_admin());

-- Grants: append-only ledger, owner/admin read only. Inserts are performed by trusted server/service role; admin insert allowed for support.
drop policy if exists achievement_grants_read on achievement_grants;
create policy achievement_grants_read on achievement_grants for select
  using (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_grants_admin_insert on achievement_grants;
create policy achievement_grants_admin_insert on achievement_grants for insert
  with check (public.is_admin());

-- Unlock seen: owner manages own seen rows; admin can read/support.
drop policy if exists achievement_unlock_seen_read on achievement_unlock_seen;
create policy achievement_unlock_seen_read on achievement_unlock_seen for select
  using (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_unlock_seen_insert on achievement_unlock_seen;
create policy achievement_unlock_seen_insert on achievement_unlock_seen for insert
  with check (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_unlock_seen_update on achievement_unlock_seen;
create policy achievement_unlock_seen_update on achievement_unlock_seen for update
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_unlock_seen_delete on achievement_unlock_seen;
create policy achievement_unlock_seen_delete on achievement_unlock_seen for delete
  using (profile_id = auth.uid() or public.is_admin());

-- Privacy: owner/admin read and manage. Public/other-user visibility is handled by repo-controlled server reads.
drop policy if exists achievement_privacy_read on achievement_privacy;
create policy achievement_privacy_read on achievement_privacy for select
  using (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_privacy_insert on achievement_privacy;
create policy achievement_privacy_insert on achievement_privacy for insert
  with check (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_privacy_update on achievement_privacy;
create policy achievement_privacy_update on achievement_privacy for update
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

drop policy if exists achievement_privacy_admin_delete on achievement_privacy;
create policy achievement_privacy_admin_delete on achievement_privacy for delete
  using (public.is_admin());

grant select on achievement_user_state, achievement_grants, achievement_unlock_seen, achievement_privacy to authenticated;
grant insert, update, delete on achievement_unlock_seen to authenticated;
grant insert, update on achievement_privacy to authenticated;
