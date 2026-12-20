-- DRAFT ONLY — NOT APPLIED. B4 Competitive Balance / Catch-up / Ratings support (isolated).
-- Safe hybrid model: existing score_events / dice_rolls remain source of truth for real accrual.
-- B4 tables store snapshots, idempotency, audit, and shadow calculations.

begin;

create table if not exists public.bonus2_engine_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid null references auth.users(id)
);

-- Immutable daily compensation snapshot (Europe/Moscow game day, boundary 09:00 MSK).
create table if not exists public.catchup_daily_snapshots (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  game_date date not null, -- Moscow game day
  anchor_top3_avg_points numeric(12,4) not null,
  anchor_top3_avg_position numeric(12,4) not null,
  anchor_active_count integer not null,
  player_points integer not null,
  player_position integer not null,
  points_gap_ratio numeric(10,6) not null,
  distance_gap_ratio numeric(10,6) not null,
  points_multiplier numeric(4,2) not null,
  distance_reward_tier text not null check (distance_reward_tier in ('none','wood_1','silver_1','silver_2','silver_3')),
  rules_version text not null,
  engine_mode text not null default 'shadow' check (engine_mode in ('shadow','dry_run','enabled')),
  source text not null default 'daily_snapshot_job',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint catchup_daily_snapshots_uniq unique (season_id, profile_id, game_date, rules_version, engine_mode)
);

create index if not exists catchup_daily_snapshots_day_idx
  on public.catchup_daily_snapshots (season_id, game_date);

-- Points catch-up award ledger. Base points remain in existing economy; compensation is separate.
create table if not exists public.catchup_points_awards (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  matchday_id uuid null references public.matchdays(id) on delete set null,
  game_date date not null,
  source_kind text not null check (source_kind in ('prediction_hit','exact_score','card_bonus')),
  source_event_key text not null, -- stable idempotency key from source domain
  base_points integer not null check (base_points >= 0),
  multiplier numeric(4,2) not null check (multiplier >= 1.00 and multiplier <= 2.00),
  compensation_points integer not null check (compensation_points >= 0),
  total_points integer not null check (total_points = base_points + compensation_points),
  snapshot_id uuid null references public.catchup_daily_snapshots(id) on delete set null,
  rules_version text not null,
  engine_mode text not null default 'shadow' check (engine_mode in ('shadow','dry_run','enabled')),
  status text not null default 'calculated' check (status in ('calculated','awarded','shadowed','skipped','void')),
  applied_score_event_id uuid null references public.score_events(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catchup_points_awards_source_uniq unique (season_id, profile_id, source_kind, source_event_key, rules_version, engine_mode)
);

create index if not exists catchup_points_awards_profile_day_idx
  on public.catchup_points_awards (season_id, profile_id, game_date);
create index if not exists catchup_points_awards_status_idx
  on public.catchup_points_awards (status, game_date);

-- Distance catch-up award ledger. Real dice (when enabled) go to dice_rolls; this is audit/idempotency.
create table if not exists public.catchup_distance_awards (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  game_date date not null,
  matchday_id uuid null references public.matchdays(id) on delete set null,
  available_predictions integer not null default 0 check (available_predictions >= 0),
  answered_predictions integer not null default 0 check (answered_predictions >= 0),
  prediction_coverage numeric(6,5) not null default 0,
  qualified boolean not null default false,
  distance_gap_ratio numeric(10,6) not null default 0,
  reward_tier text not null check (reward_tier in ('none','wood_1','silver_1','silver_2','silver_3')),
  cubes_wood integer not null default 0 check (cubes_wood >= 0),
  cubes_silver integer not null default 0 check (cubes_silver >= 0),
  cubes_total integer not null default 0 check (cubes_total >= 0 and cubes_total <= 3),
  bank_unused_before integer not null default 0 check (bank_unused_before >= 0),
  bank_unused_after integer not null default 0 check (bank_unused_after >= 0),
  snapshot_id uuid null references public.catchup_daily_snapshots(id) on delete set null,
  rules_version text not null,
  engine_mode text not null default 'shadow' check (engine_mode in ('shadow','dry_run','enabled')),
  status text not null default 'calculated' check (status in ('calculated','awarded','shadowed','skipped','void')),
  idempotency_key text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catchup_distance_awards_day_uniq unique (season_id, profile_id, game_date, rules_version, engine_mode),
  constraint catchup_distance_awards_idem_uniq unique (idempotency_key)
);

create index if not exists catchup_distance_awards_profile_idx
  on public.catchup_distance_awards (season_id, profile_id, game_date);

-- B4 ruleset registry (versions / rollout status).
create table if not exists public.bonus2_rulesets (
  id uuid primary key default gen_random_uuid(),
  domain text not null check (domain in ('performance','points_catchup','distance_catchup','accuracy_rating','manager_rating','collector_rating')),
  version text not null,
  status text not null default 'draft' check (status in ('draft','dry_run','shadow','approved','enabled','retired')),
  config jsonb not null default '{}'::jsonb,
  notes text null,
  created_at timestamptz not null default now(),
  unique(domain, version)
);

alter table public.bonus2_engine_settings enable row level security;
alter table public.catchup_daily_snapshots enable row level security;
alter table public.catchup_points_awards enable row level security;
alter table public.catchup_distance_awards enable row level security;
alter table public.bonus2_rulesets enable row level security;

drop policy if exists b4_settings_admin_all on public.bonus2_engine_settings;
create policy b4_settings_admin_all on public.bonus2_engine_settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists b4_snap_read_own on public.catchup_daily_snapshots;
create policy b4_snap_read_own on public.catchup_daily_snapshots for select using (profile_id = auth.uid() or public.is_admin());
drop policy if exists b4_snap_admin_write on public.catchup_daily_snapshots;
create policy b4_snap_admin_write on public.catchup_daily_snapshots for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists b4_pts_read_own on public.catchup_points_awards;
create policy b4_pts_read_own on public.catchup_points_awards for select using (profile_id = auth.uid() or public.is_admin());
drop policy if exists b4_pts_admin_write on public.catchup_points_awards;
create policy b4_pts_admin_write on public.catchup_points_awards for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists b4_dist_read_own on public.catchup_distance_awards;
create policy b4_dist_read_own on public.catchup_distance_awards for select using (profile_id = auth.uid() or public.is_admin());
drop policy if exists b4_dist_admin_write on public.catchup_distance_awards;
create policy b4_dist_admin_write on public.catchup_distance_awards for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists b4_rules_admin_all on public.bonus2_rulesets;
create policy b4_rules_admin_all on public.bonus2_rulesets for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists b4_rules_read_auth on public.bonus2_rulesets;
create policy b4_rules_read_auth on public.bonus2_rulesets for select using (auth.uid() is not null or public.is_admin());

grant select on public.catchup_daily_snapshots, public.catchup_points_awards, public.catchup_distance_awards, public.bonus2_rulesets to authenticated;

commit;
