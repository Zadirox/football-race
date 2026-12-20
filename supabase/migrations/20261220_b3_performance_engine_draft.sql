-- DRAFT ONLY — NOT APPLIED. B3 Performance Engine (isolated).
-- Safe hybrid model: existing lineup_card_results remain untouched.
-- New engine writes to separate tables; no production accrual by default.

begin;

-- 1) Provider identities (production-ready evolution of B2 draft)
create table if not exists public.player_provider_identities (
  id uuid primary key default gen_random_uuid(),
  internal_player_key text not null,          -- stable key: club:{club_slug}:{player_slug} | nation:{team_slug}:{player_slug}
  internal_kind text not null check (internal_kind in ('club','national')),
  canonical_player_key text not null,         -- merges club+national for same real player when confirmed
  card_player_name text not null,
  card_team_key text not null,
  card_team_name text not null,
  role_group text null check (role_group in ('GK','DEF','MID','FWD')),
  provider text not null check (provider in ('sstats', 'sstats_sa', 'sstats_ls')),
  provider_player_id text not null,
  provider_player_name text null,
  provider_team_id text null,
  provider_team_name text null,
  provider_birth_date date null,
  match_method text not null,
  match_confidence numeric(5,2) not null check (match_confidence >= 0 and match_confidence <= 100),
  status text not null check (status in ('candidate','auto_confirmed','confirmed','rejected','ambiguous','unmatched')),
  evidence jsonb not null default '{}'::jsonb,
  review_note text null,
  reviewed_by uuid null references auth.users(id),
  reviewed_at timestamptz null,
  source_snapshot text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint player_provider_identities_provider_pid_internal_uniq unique (provider, provider_player_id, internal_player_key)
);

create unique index if not exists player_provider_identities_confirmed_unique
  on public.player_provider_identities (internal_player_key, provider)
  where status in ('auto_confirmed','confirmed');

create index if not exists player_provider_identities_provider_player_idx
  on public.player_provider_identities (provider, provider_player_id)
  where status in ('auto_confirmed','confirmed');

create index if not exists player_provider_identities_canonical_idx
  on public.player_provider_identities (canonical_player_key);

-- 2) Raw/normalized stat snapshots (versioned, auditable)
create table if not exists public.player_match_stat_snapshots (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'sstats',
  provider_match_id text not null,
  provider_player_id text not null,
  provider_team_id text null,
  provider_team_name text null,
  match_date date null,
  competition_id text null,
  competition_name text null,
  season_name text null,
  home_team_id text null,
  away_team_id text null,
  home_team_name text null,
  away_team_name text null,
  player_name text null,
  position_raw text null,
  position_group text null check (position_group in ('GK','DEF','MID','FWD')),
  played boolean null,
  minutes_played integer null,
  stats_raw jsonb not null default '{}'::jsonb,
  stats_normalized jsonb not null default '{}'::jsonb,
  validation_status text not null default 'valid' check (validation_status in ('valid','warning','invalid')),
  validation_errors jsonb not null default '[]'::jsonb,
  source_payload_hash text not null,
  fetched_at timestamptz not null default now(),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  snapshot_version integer not null default 1,
  is_latest boolean not null default true,
  supersedes_snapshot_id uuid null references public.player_match_stat_snapshots(id),
  correction_reason text null
);

create index if not exists pmss_lookup_idx
  on public.player_match_stat_snapshots (provider, provider_match_id, provider_player_id, is_latest);

create index if not exists pmss_hash_idx
  on public.player_match_stat_snapshots (provider, provider_match_id, provider_player_id, source_payload_hash);

-- Latest-pointer uniqueness (one latest snapshot per provider/match/player)
create unique index if not exists pmss_latest_uniq
  on public.player_match_stat_snapshots (provider, provider_match_id, provider_player_id)
  where is_latest = true;

-- 3) Performance evaluation results (separate from lineup_card_results)
create table if not exists public.player_performance_evaluations (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  matchday_id uuid null references public.matchdays(id) on delete set null,
  lineup_slot_id uuid not null references public.lineup_slots(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  card_instance_id uuid not null references public.card_instances(id) on delete cascade,
  card_rarity text not null check (card_rarity in ('common','rare','epic','legend')),
  position_group text not null check (position_group in ('GK','DEF','MID','FWD')),
  provider text not null default 'sstats',
  provider_player_id text null,
  provider_match_id text null,
  snapshot_id uuid null references public.player_match_stat_snapshots(id) on delete set null,
  rule_version text not null,
  status text not null check (status in ('not_participated','resolved','pending_unknown','manual_review')),
  participated boolean null,
  base_eligible_proven boolean not null default false,
  max_proven_level text not null check (max_proven_level in ('x0','x1','x1_5','x2')),
  provisional_level text not null check (provisional_level in ('x0','x1','x1_5','x2')),
  finalizable_now boolean not null default false,
  possible_higher_blocked_by_unknown boolean not null default false,
  blocked_levels jsonb not null default '[]'::jsonb,
  unknown_reasons jsonb not null default '[]'::jsonb,
  matched_criteria jsonb not null default '[]'::jsonb,
  level_evals jsonb not null default '[]'::jsonb,
  source_stats jsonb not null default '{}'::jsonb,
  base_points integer not null,
  proven_multiplier numeric(4,2) not null,
  provisional_multiplier numeric(4,2) not null,
  proven_points integer not null,
  provisional_points integer not null,
  awarded_points integer not null default 0, -- actually awarded by new engine (0 in shadow mode)
  topup_points integer not null default 0,
  engine_mode text not null default 'shadow' check (engine_mode in ('shadow','dry_run','enabled')),
  manual_review_reason text null,
  first_evaluated_at timestamptz not null default now(),
  last_evaluated_at timestamptz not null default now(),
  finalized_at timestamptz null,
  next_recheck_at timestamptz null,
  recheck_attempt integer not null default 0,
  evaluation_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ppe_slot_match_uniq unique (lineup_slot_id, match_id, rule_version, engine_mode)
);

create index if not exists ppe_match_idx on public.player_performance_evaluations (match_id);
create index if not exists ppe_profile_match_idx on public.player_performance_evaluations (profile_id, match_id);
create index if not exists ppe_pending_idx on public.player_performance_evaluations (status, next_recheck_at) where status = 'pending_unknown';
create index if not exists ppe_manual_idx on public.player_performance_evaluations (status) where status = 'manual_review';

-- 4) Award/correction audit (variant C). No automatic negative balance corrections.
create table if not exists public.performance_award_corrections (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid null references public.player_performance_evaluations(id) on delete set null,
  season_id uuid not null references public.seasons(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid null references public.matches(id) on delete set null,
  lineup_slot_id uuid null references public.lineup_slots(id) on delete set null,
  action text not null check (action in ('grant','topup','manual_debit','manual_grant','void')),
  points_delta integer not null,
  before_awarded_points integer not null default 0,
  after_awarded_points integer not null default 0,
  reason text not null,
  evidence jsonb not null default '{}'::jsonb,
  actor_user_id uuid null references auth.users(id),
  approved_by uuid null references auth.users(id),
  approved_at timestamptz null,
  status text not null default 'applied' check (status in ('pending_approval','applied','rejected','cancelled')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists pac_profile_idx on public.performance_award_corrections (profile_id, created_at desc);
create index if not exists pac_eval_idx on public.performance_award_corrections (evaluation_id);

-- 5) RLS
alter table public.player_provider_identities enable row level security;
alter table public.player_match_stat_snapshots enable row level security;
alter table public.player_performance_evaluations enable row level security;
alter table public.performance_award_corrections enable row level security;

drop policy if exists ppi_admin_all on public.player_provider_identities;
create policy ppi_admin_all on public.player_provider_identities for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists pmss_admin_all on public.player_match_stat_snapshots;
create policy pmss_admin_all on public.player_match_stat_snapshots for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists ppe_read_own on public.player_performance_evaluations;
create policy ppe_read_own on public.player_performance_evaluations for select using (profile_id = auth.uid() or public.is_admin());
drop policy if exists ppe_admin_write on public.player_performance_evaluations;
create policy ppe_admin_write on public.player_performance_evaluations for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists pac_read_own on public.performance_award_corrections;
create policy pac_read_own on public.performance_award_corrections for select using (profile_id = auth.uid() or public.is_admin());
drop policy if exists pac_admin_write on public.performance_award_corrections;
create policy pac_admin_write on public.performance_award_corrections for all using (public.is_admin()) with check (public.is_admin());

grant select on public.player_performance_evaluations, public.performance_award_corrections to authenticated;

commit;
