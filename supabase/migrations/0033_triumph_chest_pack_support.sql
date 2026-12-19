-- 0033: Triumph Chest Stage 04.2 support.
-- Extends pack_grants for triumph-issued packs (custom odds/count, idempotency).
-- Additive; no existing rows changed.

alter table public.pack_grants
  add column if not exists triumph_chest_id uuid references public.triumph_chests(id) on delete set null,
  add column if not exists odds_override jsonb,
  add column if not exists cards_count_override smallint;

do $$ begin
  alter table public.pack_grants drop constraint if exists pack_grants_source_check;
  alter table public.pack_grants
    add constraint pack_grants_source_check
    check (source in ('admin', 'matchday', 'cell', 'triumph_chest'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.pack_grants
    add constraint pack_grants_cards_count_override_check
    check (cards_count_override is null or (cards_count_override >= 1 and cards_count_override <= 10));
exception when duplicate_object then null; end $$;

create unique index if not exists pack_grants_triumph_chest_uidx
  on public.pack_grants (triumph_chest_id, grant_index)
  where triumph_chest_id is not null;

create index if not exists pack_grants_triumph_chest_idx
  on public.pack_grants (triumph_chest_id)
  where triumph_chest_id is not null;
