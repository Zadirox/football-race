-- 0034: Tactical item pending queue for Triumph Chest overflow (Stage 04.2).
-- When inventory (5 slots) is full, tactical rewards wait here. Delivery is transactional.

create table if not exists public.season_tactical_pending (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null,
  profile_id uuid not null,
  item text not null check (item in ('shield', 'second-chance', 'cleanse', 'trip')),
  source_chest_id uuid references public.triumph_chests(id) on delete set null,
  source_kind text not null default 'triumph_chest',
  status text not null default 'pending' check (status in ('pending', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  deliver_after timestamptz not null default now(),
  delivered_at timestamptz,
  delivered_slot smallint,
  delivery_note text,
  foreign key (season_id, profile_id)
    references public.season_players (season_id, profile_id) on delete cascade
);

create index if not exists season_tactical_pending_profile_status_idx
  on public.season_tactical_pending (season_id, profile_id, status, created_at asc, id asc);
create index if not exists season_tactical_pending_source_idx
  on public.season_tactical_pending (source_chest_id) where source_chest_id is not null;

alter table public.season_tactical_pending enable row level security;
revoke all on public.season_tactical_pending from public, anon, authenticated;
grant select, insert, update, delete on public.season_tactical_pending to service_role;