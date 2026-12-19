-- 0027: Permanent ordinary winter cosmetic ownership and unified loadout.
-- Ordinary cosmetics (24) are owned permanently per profile (cross-season).
-- Exclusive christmas-thief ownership stays in achievement_grants (separate path).
-- Loadout is the authoritative active-slot projection for all 4 slots.
-- winter_aura_equipment remains a compatibility mirror for the exclusive aura.

create table if not exists public.winter_cosmetic_grants (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null,
  slot text not null,
  source_kind text not null,
  source_id text not null,
  granted_at timestamptz not null default now(),
  constraint winter_cosmetic_grants_item_slot_check check (
    (slot = 'token' and item_id in ('token-01','token-02','token-03','token-04','token-05','token-06'))
    or (slot = 'dice' and item_id in ('dice-absolute-zero','dice-magma','dice-emperor','dice-matrix','dice-christmas','dice-singularity'))
    or (slot = 'trail' and item_id in ('trail-01','trail-02','trail-03','trail-04','trail-05','trail-06'))
    or (slot = 'aura' and item_id in ('aura-01','aura-02','aura-03','aura-04','aura-05','aura-06'))
  ),
  constraint winter_cosmetic_grants_source_kind_check check (source_kind in ('promotion_reward', 'test_fixture')),
  constraint winter_cosmetic_grants_source_id_check check (char_length(trim(source_id)) > 0 and char_length(source_id) <= 200)
);

create unique index if not exists winter_cosmetic_grants_owner_item_uidx
  on public.winter_cosmetic_grants (profile_id, item_id);
create unique index if not exists winter_cosmetic_grants_source_uidx
  on public.winter_cosmetic_grants (source_kind, source_id, profile_id, item_id);
create index if not exists winter_cosmetic_grants_profile_idx
  on public.winter_cosmetic_grants (profile_id, granted_at desc);

create table if not exists public.winter_cosmetic_loadout (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  token_item_id text,
  dice_item_id text,
  trail_item_id text,
  aura_item_id text,
  updated_at timestamptz not null default now(),
  constraint winter_cosmetic_loadout_token_check check (
    token_item_id is null or token_item_id in ('token-01','token-02','token-03','token-04','token-05','token-06')),
  constraint winter_cosmetic_loadout_dice_check check (
    dice_item_id is null or dice_item_id in ('dice-absolute-zero','dice-magma','dice-emperor','dice-matrix','dice-christmas','dice-singularity')),
  constraint winter_cosmetic_loadout_trail_check check (
    trail_item_id is null or trail_item_id in ('trail-01','trail-02','trail-03','trail-04','trail-05','trail-06')),
  constraint winter_cosmetic_loadout_aura_check check (
    aura_item_id is null or aura_item_id in ('aura-01','aura-02','aura-03','aura-04','aura-05','aura-06','christmas-thief'))
);

-- Backfill unified loadout for existing exclusive aura owners.
-- Priority rule: preserve exclusive as current if contradictory state is ever found.
insert into public.winter_cosmetic_loadout (profile_id, revision, aura_item_id, updated_at)
select e.profile_id, 1, 'christmas-thief', e.equipped_at
from public.winter_aura_equipment e
on conflict (profile_id) do update
  set aura_item_id = case
    when public.winter_cosmetic_loadout.aura_item_id is null then 'christmas-thief'
    when public.winter_cosmetic_loadout.aura_item_id = 'christmas-thief' then public.winter_cosmetic_loadout.aura_item_id
    else public.winter_cosmetic_loadout.aura_item_id
  end,
  updated_at = case
    when public.winter_cosmetic_loadout.aura_item_id is null then excluded.updated_at
    else public.winter_cosmetic_loadout.updated_at
  end;

alter table public.winter_cosmetic_grants enable row level security;
alter table public.winter_cosmetic_loadout enable row level security;

revoke all on public.winter_cosmetic_grants from public, anon, authenticated;
revoke all on public.winter_cosmetic_loadout from public, anon, authenticated;
grant select, insert, update, delete on public.winter_cosmetic_grants to service_role;
grant select, insert, update, delete on public.winter_cosmetic_loadout to service_role;
