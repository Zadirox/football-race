-- B22 FULL DATA RECOVERY (owner-authorized 2026-12-25)
-- Purpose: remove stale campaign blockers and raise SStats budget for full-season recovery.
-- Safety: DOES NOT reset factual spend counters (daily_starts/b16_reserved/totw_reserved preserved).
-- Re-runnable: yes (idempotent DDL / stable updates).
-- Apply manually in production after review. Do not auto-apply from agent.

begin;

-- Keep factual counters. Relax stale TOTW cap coupling (totw_limit=0 means "no separate cap" in code).
alter table public.sstats_budget drop constraint if exists sstats_budget_totw_reserved_check;
alter table public.sstats_budget
  add constraint sstats_budget_totw_reserved_check
  check (totw_reserved >= 0 and totw_limit >= 0 and (totw_limit = 0 or totw_reserved <= totw_limit));

-- Raise limits (owner-authorized). Do NOT touch daily_starts / b16_reserved / totw_reserved / cooldown.
update public.sstats_budget
set
  daily_limit = 10000,
  rpm = 150,
  totw_limit = 0,
  observe_reserved = 0
where singleton;

-- B22: prevent infinite retries for problematic matches (item 4).
create table if not exists public.bonus2_totw_collect_attempts (
  match_id uuid primary key references public.matches(id) on delete cascade,
  attempts integer not null default 0 check (attempts >= 0),
  last_attempt_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  last_reason text,
  last_status text
);
alter table public.bonus2_totw_collect_attempts enable row level security;
revoke all on public.bonus2_totw_collect_attempts from public,anon,authenticated;
create index if not exists bonus2_totw_collect_attempts_next_idx
  on public.bonus2_totw_collect_attempts (next_attempt_at);

create table if not exists public.bonus2_link_recovery_attempts (
  match_id uuid primary key references public.matches(id) on delete cascade,
  attempts integer not null default 0 check (attempts >= 0),
  last_attempt_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  last_reason text,
  last_status text
);
alter table public.bonus2_link_recovery_attempts enable row level security;
revoke all on public.bonus2_link_recovery_attempts from public,anon,authenticated;
create index if not exists bonus2_link_recovery_attempts_next_idx
  on public.bonus2_link_recovery_attempts (next_attempt_at);

commit;

-- Verification (read-only):
-- select singleton, rpm, daily_limit, observe_reserved, b16_reserved, totw_reserved, totw_limit,
--        cardinality(array(select t from unnest(daily_starts) t where t > extract(epoch from clock_timestamp())*1000-86400000)) as recent_24h,
--        cooldown
-- from public.sstats_budget where singleton;
-- select to_regclass('public.bonus2_totw_collect_attempts'), to_regclass('public.bonus2_link_recovery_attempts');
