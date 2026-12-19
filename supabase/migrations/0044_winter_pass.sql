-- Локальный журнал допуска. Клиенту и PostgREST не даём ни чтение, ни запись.
create table public.season_winter_pass_rolls (
  roll_id uuid primary key references public.rolls(id) on delete cascade,
  season_id uuid not null,
  profile_id uuid not null,
  event_start date not null,
  game_day date not null check (game_day >= event_start and game_day <= event_start + 6),
  foreign key (season_id, profile_id) references public.season_players(season_id, profile_id) on delete cascade
);
create index season_winter_pass_rolls_day on public.season_winter_pass_rolls (season_id, profile_id, event_start, game_day);
alter table public.season_winter_pass_rolls enable row level security;
revoke all on public.season_winter_pass_rolls from public, anon, authenticated;
grant select, insert on public.season_winter_pass_rolls to service_role;
