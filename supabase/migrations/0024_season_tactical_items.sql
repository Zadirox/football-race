create table public.season_tactical_items (
  season_id uuid not null,
  profile_id uuid not null,
  slot smallint not null check (slot between 1 and 5),
  item text not null check (item in ('shield', 'second-chance', 'cleanse', 'trip')),
  copy smallint not null check (copy between 1 and 2),
  primary key (season_id, profile_id, slot),
  unique (season_id, profile_id, item, copy),
  foreign key (season_id, profile_id)
    references public.season_players (season_id, profile_id) on delete cascade
);

alter table public.season_tactical_items enable row level security;

revoke all on public.season_tactical_items from public, anon, authenticated;
grant select, insert, delete on public.season_tactical_items to service_role;
