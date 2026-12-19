-- Stage 04.4: tactical item application (additive).
-- Server flag remains OFF by default; this migration only provides storage.

alter table public.season_players
  add column if not exists tactical_auto_shield boolean not null default true;

create table if not exists public.season_tactical_actions (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  target_profile_id uuid references public.profiles(id) on delete set null,
  item text not null,
  action_kind text not null,
  status text not null default 'applied',
  source_pending_id uuid references public.pending_actions(id) on delete set null,
  roll_id uuid references public.rolls(id) on delete set null,
  idempotency_key text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists season_tactical_actions_actor_created_idx
  on public.season_tactical_actions (season_id, profile_id, created_at desc);

create index if not exists season_tactical_actions_target_created_idx
  on public.season_tactical_actions (season_id, target_profile_id, created_at desc);

create unique index if not exists season_tactical_actions_actor_idem_uidx
  on public.season_tactical_actions (season_id, profile_id, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.season_tactical_notifications (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  actor_profile_id uuid references public.profiles(id) on delete set null,
  item text not null,
  kind text not null,
  message text not null,
  payload jsonb not null default '{}'::jsonb,
  seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists season_tactical_notifications_profile_created_idx
  on public.season_tactical_notifications (season_id, profile_id, created_at desc);

create table if not exists public.season_tactical_immunities (
  season_id uuid not null references public.seasons(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  immune_until timestamptz not null,
  source_action_id uuid references public.season_tactical_actions(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (season_id, profile_id)
);

alter table public.season_tactical_actions enable row level security;
alter table public.season_tactical_notifications enable row level security;
alter table public.season_tactical_immunities enable row level security;

-- No public policies: server/service role only (same pattern as other internal tactical tables).

grant select, insert, update, delete on public.season_tactical_actions to service_role;
grant select, insert, update, delete on public.season_tactical_notifications to service_role;
grant select, insert, update, delete on public.season_tactical_immunities to service_role;
