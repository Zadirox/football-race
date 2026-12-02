-- 0020: cache for precomputed season snapshot (public).
-- Additive and idempotent.

create table if not exists season_snapshot_cache (
  cache_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

comment on table season_snapshot_cache is 'Precomputed snapshots for fast page loads (e.g. public season snapshot).';
