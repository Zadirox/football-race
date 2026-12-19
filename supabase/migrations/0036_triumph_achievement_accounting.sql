-- 0036: Triumph Chest achievement accounting (Stage 04.3, variant F).
-- Additive only. Server-only writes. No backfill, no public issuance.
-- Accounting is gated by WINTER_TRIUMPH_CHESTS_ENABLED + explicit launch boundary row.

create table if not exists public.triumph_achievement_launch (
  key text primary key check (char_length(trim(key)) > 0 and char_length(key) <= 80),
  started_at timestamptz not null,
  created_at timestamptz not null default now(),
  note text
);

create table if not exists public.triumph_achievement_progress (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid references public.seasons(id) on delete set null,
  direction text not null check (direction in ('predictions','accuracy','collection','lineup_activity')),
  counter_key text not null check (char_length(trim(counter_key)) > 0 and char_length(counter_key) <= 120),
  progress integer not null default 0 check (progress >= 0),
  window_start_at timestamptz,
  window_end_at timestamptz,
  meta jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create unique index if not exists triumph_achievement_progress_uidx
  on public.triumph_achievement_progress (
    profile_id,
    coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid),
    direction,
    counter_key
  );

create table if not exists public.triumph_achievement_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid references public.seasons(id) on delete set null,
  direction text not null check (direction in ('predictions','accuracy','collection','lineup_activity')),
  event_key text not null check (char_length(trim(event_key)) > 0 and char_length(event_key) <= 240),
  threshold_key text check (threshold_key is null or (char_length(trim(threshold_key)) > 0 and char_length(threshold_key) <= 120)),
  occurred_at timestamptz not null,
  game_date date,
  value integer not null default 1 check (value >= 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists triumph_achievement_events_uidx
  on public.triumph_achievement_events (
    profile_id,
    coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid),
    direction,
    event_key
  );

create index if not exists triumph_achievement_events_profile_idx
  on public.triumph_achievement_events (profile_id, direction, occurred_at desc, id desc);
create index if not exists triumph_achievement_events_game_date_idx
  on public.triumph_achievement_events (profile_id, season_id, direction, game_date);

-- One earned right per direction per game day (when game_date is known).
create table if not exists public.triumph_achievement_day_awards (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  season_id uuid references public.seasons(id) on delete set null,
  direction text not null check (direction in ('predictions','accuracy','collection','lineup_activity')),
  game_date date not null,
  threshold_key text not null check (char_length(trim(threshold_key)) > 0 and char_length(threshold_key) <= 120),
  level_earned smallint not null check (level_earned between 1 and 4),
  source_event_key text not null check (char_length(trim(source_event_key)) > 0 and char_length(source_event_key) <= 240),
  earned_at timestamptz not null,
  chest_id uuid references public.triumph_chests(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists triumph_achievement_day_awards_uidx
  on public.triumph_achievement_day_awards (
    profile_id,
    coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid),
    direction,
    game_date
  );

create index if not exists triumph_achievement_day_awards_profile_idx
  on public.triumph_achievement_day_awards (profile_id, direction, earned_at desc, id desc);

alter table public.triumph_achievement_launch enable row level security;
alter table public.triumph_achievement_progress enable row level security;
alter table public.triumph_achievement_events enable row level security;
alter table public.triumph_achievement_day_awards enable row level security;

revoke all on public.triumph_achievement_launch from public, anon, authenticated;
revoke all on public.triumph_achievement_progress from public, anon, authenticated;
revoke all on public.triumph_achievement_events from public, anon, authenticated;
revoke all on public.triumph_achievement_day_awards from public, anon, authenticated;
grant select, insert, update, delete on public.triumph_achievement_launch to service_role;
grant select, insert, update, delete on public.triumph_achievement_progress to service_role;
grant select, insert, update, delete on public.triumph_achievement_events to service_role;
grant select, insert, update, delete on public.triumph_achievement_day_awards to service_role;

comment on table public.triumph_achievement_launch is 'Explicit server start boundary for Triumph Chest achievement accounting. No boundary => no accounting.';
comment on table public.triumph_achievement_progress is 'Idempotent per-counter progress for Triumph Chest achievement directions (variant F).';
comment on table public.triumph_achievement_events is 'Idempotent source events for Triumph Chest achievement accounting; prevents double counting/replay.';
comment on table public.triumph_achievement_day_awards is 'One Triumph Chest right per profile/season/direction/game day; stores selected threshold/level.';
