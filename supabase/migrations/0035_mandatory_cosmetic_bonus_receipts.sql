-- 0035: Mandatory cosmetic bonus receipt (Santa gift / other trusted mandatory sources).
-- Additive only. No backfill, no destructive changes.

alter table public.winter_cosmetic_grants
  drop constraint if exists winter_cosmetic_grants_source_kind_check;
alter table public.winter_cosmetic_grants
  add constraint winter_cosmetic_grants_source_kind_check
  check (source_kind in ('promotion_reward', 'test_fixture', 'santa_gift_bonus'));

create table if not exists public.winter_mandatory_cosmetic_bonus_receipts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  source_kind text not null,
  source_id text not null,
  season_id uuid references public.seasons(id) on delete set null,
  outcome_kind text not null,
  cosmetic_item_id text,
  dice_tier text,
  dice_count int,
  created_at timestamptz not null default now(),
  constraint winter_mandatory_cosmetic_bonus_receipts_source_kind_check
    check (source_kind in ('santa_gift_bonus', 'test_fixture')),
  constraint winter_mandatory_cosmetic_bonus_receipts_source_id_check
    check (char_length(trim(source_id)) > 0 and char_length(source_id) <= 200),
  constraint winter_mandatory_cosmetic_bonus_receipts_outcome_kind_check
    check (outcome_kind in ('cosmetic_item', 'gold_die')),
  constraint winter_mandatory_cosmetic_bonus_receipts_cosmetic_check
    check (
      (outcome_kind = 'cosmetic_item' and cosmetic_item_id is not null and dice_tier is null and dice_count is null)
      or (outcome_kind = 'gold_die' and cosmetic_item_id is null and dice_tier = 'gold' and dice_count = 1)
    ),
  constraint winter_mandatory_bonus_cosmetic_shape_check
    check (
      cosmetic_item_id is null
      or cosmetic_item_id in (
        'token-01','token-02','token-03','token-04','token-05','token-06',
        'dice-absolute-zero','dice-magma','dice-emperor','dice-matrix','dice-christmas','dice-singularity',
        'trail-01','trail-02','trail-03','trail-04','trail-05','trail-06',
        'aura-01','aura-02','aura-03','aura-04','aura-05','aura-06'
      )
    )
);

create unique index if not exists winter_mandatory_cosmetic_bonus_receipts_uidx
  on public.winter_mandatory_cosmetic_bonus_receipts (profile_id, source_kind, source_id);
create index if not exists winter_mandatory_cosmetic_bonus_receipts_profile_idx
  on public.winter_mandatory_cosmetic_bonus_receipts (profile_id, created_at desc);

alter table public.winter_mandatory_cosmetic_bonus_receipts enable row level security;
revoke all on public.winter_mandatory_cosmetic_bonus_receipts from public, anon, authenticated;
grant select, insert, update, delete on public.winter_mandatory_cosmetic_bonus_receipts to service_role;
