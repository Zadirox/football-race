-- 0032: Triumph Chest infrastructure (Stage 04.1).
-- Server-authoritative rights/chests/receipts. No public issuance, no backfill.
-- New tables start empty. Existing migrations/tables are unchanged.

create table if not exists public.triumph_chests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid references public.seasons(id) on delete set null,
  source_kind text not null check (source_kind in ('promotion', 'achievement_threshold', 'manual_test')),
  source_event_id text not null check (char_length(trim(source_event_id)) > 0 and char_length(source_event_id) <= 200),
  direction text check (direction is null or (char_length(trim(direction)) > 0 and char_length(direction) <= 80)),
  chapter smallint check (chapter is null or chapter between 1 and 5),
  level_earned smallint not null check (level_earned between 1 and 4),
  level_final smallint check (level_final between 1 and 4),
  rules_version text not null check (char_length(trim(rules_version)) > 0),
  status text not null check (status in ('earned', 'available', 'pending_choice', 'completed')),
  selected_family text check (selected_family in ('promotion_pack', 'tactical_set', 'scout_draft', 'mystery_case', 'individuality_set', 'racer_pack')),
  offer jsonb,
  receipt jsonb,
  earned_at timestamptz not null default now(),
  available_at timestamptz,
  opened_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint triumph_chests_promotion_shape_check check (
    -- season_id may become null if a season is deleted; ownership/receipt must survive.
    (source_kind = 'promotion' and chapter is not null)
    or (source_kind <> 'promotion')
  ),
  constraint triumph_chests_available_requires_final_level_check check (
    (status = 'earned' and level_final is null and available_at is null)
    or (status in ('available', 'pending_choice', 'completed') and level_final is not null and available_at is not null)
  ),
  constraint triumph_chests_choice_requires_family_check check (
    (status in ('pending_choice', 'completed') and selected_family is not null)
    or (status in ('earned', 'available') and selected_family is null and receipt is null and completed_at is null)
  ),
  constraint triumph_chests_completed_requires_receipt_check check (
    (status = 'completed' and receipt is not null and completed_at is not null)
    or (status <> 'completed')
  ),
  constraint triumph_chests_opened_check check (
    (opened_at is null) or (status in ('pending_choice', 'completed'))
  )
);

-- Uniqueness considers event scope and works when season_id is NULL.
create unique index if not exists triumph_chests_source_scope_uidx
  on public.triumph_chests (
    profile_id,
    source_kind,
    coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid),
    source_event_id
  );

create index if not exists triumph_chests_profile_status_idx
  on public.triumph_chests (profile_id, status, available_at desc nulls last, earned_at desc, id desc);
create index if not exists triumph_chests_profile_completed_idx
  on public.triumph_chests (profile_id, completed_at desc, id desc) where status = 'completed';
create index if not exists triumph_chests_source_lookup_idx
  on public.triumph_chests (source_kind, source_event_id, season_id, profile_id);
create index if not exists triumph_chests_direction_idx
  on public.triumph_chests (profile_id, direction, available_at desc) where direction is not null;

create table if not exists public.triumph_chest_transitions (
  id uuid primary key default gen_random_uuid(),
  chest_id uuid not null references public.triumph_chests(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  from_status text check (from_status is null or from_status in ('earned', 'available', 'pending_choice', 'completed')),
  to_status text not null check (to_status in ('earned', 'available', 'pending_choice', 'completed')),
  action text not null check (char_length(trim(action)) > 0 and char_length(action) <= 80),
  actor_kind text not null check (actor_kind in ('system', 'user', 'test')),
  request_key text check (request_key is null or char_length(request_key) <= 200),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists triumph_chest_transitions_chest_idx
  on public.triumph_chest_transitions (chest_id, created_at asc, id asc);
create index if not exists triumph_chest_transitions_profile_idx
  on public.triumph_chest_transitions (profile_id, created_at desc, id desc);

alter table public.triumph_chests enable row level security;
alter table public.triumph_chest_transitions enable row level security;

-- Server-only writes/reads via service role. No direct client writes.
revoke all on public.triumph_chests from public, anon, authenticated;
revoke all on public.triumph_chest_transitions from public, anon, authenticated;
grant select, insert, update, delete on public.triumph_chests to service_role;
grant select, insert, update, delete on public.triumph_chest_transitions to service_role;

comment on table public.triumph_chests is 'Authoritative Triumph Chest rights/lifecycle/receipts. Stage 04.1 infrastructure; public issuance disabled by default.';
comment on table public.triumph_chest_transitions is 'Audit log for Triumph Chest state transitions.';
