-- DRAFT ONLY — NOT APPLIED. B4 shadow-process hardening (immutability / shadow-only guards).
-- Apply only in isolated environment. Do NOT apply to production without owner decision.

begin;

-- Immutability: daily snapshots must not be updated or deleted after insert.
create or replace function public.b4_prevent_mutation_catchup_daily_snapshots()
returns trigger language plpgsql as $$
begin
  raise exception 'catchup_daily_snapshots is immutable (%, %)', tg_op, old.id;
end;
$$;

drop trigger if exists trg_b4_catchup_daily_snapshots_immutable on public.catchup_daily_snapshots;
create trigger trg_b4_catchup_daily_snapshots_immutable
before update or delete on public.catchup_daily_snapshots
for each row execute function public.b4_prevent_mutation_catchup_daily_snapshots();

-- Shadow-process run journal (idempotency / observability / no real accruals).
create table if not exists public.b4_shadow_runs (
  id uuid primary key default gen_random_uuid(),
  process text not null,
  season_id uuid not null references public.seasons(id) on delete cascade,
  game_date date not null,
  rules_version text not null,
  engine_mode text not null default 'shadow' check (engine_mode = 'shadow'),
  source_type text not null check (source_type in ('snapshot_json','live_db_capture')),
  source_ref text not null,
  captured_at timestamptz not null,
  idempotency_key text not null unique,
  participants_total integer not null,
  active_participants integer not null,
  snapshots_inserted integer not null,
  snapshots_skipped_existing integer not null,
  distance_awards_inserted integer not null,
  distance_awards_skipped_existing integer not null,
  no_real_accruals boolean not null default true check (no_real_accruals = true),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.b4_shadow_runs enable row level security;
drop policy if exists b4_shadow_runs_admin_all on public.b4_shadow_runs;
create policy b4_shadow_runs_admin_all on public.b4_shadow_runs for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists b4_shadow_runs_read_own on public.b4_shadow_runs;
create policy b4_shadow_runs_read_own on public.b4_shadow_runs for select using (public.is_admin());

commit;
