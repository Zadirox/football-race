-- Stage 04.5.2: additive fix for santa_gift bonus metadata storage.
-- triumph_chests.details is used by NY2027 bonus idempotency/receipt markers.
alter table public.triumph_chests
  add column if not exists details jsonb not null default '{}'::jsonb;
