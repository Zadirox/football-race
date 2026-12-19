-- Existing seasons retain their 80-cell route. New route versions are selected when creating a season.
alter table public.seasons
  add column route_version text not null default 'legacy-v1'
    check (route_version in ('legacy-v1', 'large-season-v1'));

alter table public.season_players
  drop constraint season_players_position_check,
  add constraint season_players_position_check check (position between 1 and 400);

alter table public.cells
  drop constraint cells_idx_check,
  add constraint cells_idx_check check (idx between 1 and 400);

create function public.check_season_route_range() returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  route text;
  coordinate integer;
begin
  if tg_table_name = 'cells' then
    coordinate := new.idx;
  else
    coordinate := new.position;
  end if;

  select s.route_version into route
    from public.seasons s
    where s.id = new.season_id;

  -- The existing foreign key enforces that the season exists.
  if route = 'legacy-v1' and coordinate > 80 then
    raise check_violation using message = 'Position outside the legacy route';
  end if;
  if route = 'large-season-v1' and coordinate > 160 then
    raise check_violation using message = 'Position outside the open large-season route';
  end if;
  return new;
end;
$$;

create trigger season_players_route_range
  before insert or update of season_id, position on public.season_players
  for each row execute function public.check_season_route_range();

create trigger cells_route_range
  before insert or update of season_id, idx on public.cells
  for each row execute function public.check_season_route_range();

create function public.prevent_season_route_change() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if new.route_version is distinct from old.route_version then
    raise check_violation using message = 'Season route version is set at creation';
  end if;
  return new;
end;
$$;

create trigger seasons_immutable_route_version
  before update of route_version on public.seasons
  for each row execute function public.prevent_season_route_change();

create table public.season_chapter_entries (
  season_id uuid not null,
  profile_id uuid not null,
  chapter smallint not null check (chapter between 2 and 5),
  entered_at timestamptz not null default now(),
  primary key (season_id, profile_id, chapter),
  foreign key (season_id, profile_id)
    references public.season_players (season_id, profile_id) on delete cascade
);

alter table public.season_chapter_entries enable row level security;

create policy season_chapter_entries_read_own on public.season_chapter_entries
  for select to authenticated using (profile_id = auth.uid());

revoke all on public.season_chapter_entries from public, anon, authenticated;
grant select on public.season_chapter_entries to authenticated;
grant select, insert on public.season_chapter_entries to service_role;

create table public.season_route_holds (
  season_id uuid not null,
  profile_id uuid not null,
  next_chapter smallint not null check (next_chapter between 3 and 5),
  retained_steps integer not null check (retained_steps > 0),
  primary key (season_id, profile_id),
  foreign key (season_id, profile_id)
    references public.season_players (season_id, profile_id) on delete cascade
);

alter table public.season_route_holds enable row level security;

create policy season_route_holds_read_own on public.season_route_holds
  for select to authenticated using (profile_id = auth.uid());

revoke all on public.season_route_holds from public, anon, authenticated;
grant select on public.season_route_holds to authenticated;
grant select, insert, update, delete on public.season_route_holds to service_role;
