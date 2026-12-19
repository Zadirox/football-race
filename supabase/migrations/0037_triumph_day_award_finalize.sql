-- Stage 04.3.1: deferred day-award finalization to support same-day priority upgrades without double reset.
alter table public.triumph_achievement_day_awards
  add column if not exists finalized_at timestamptz;
alter table public.triumph_achievement_day_awards
  add column if not exists winner_meta jsonb not null default '{}'::jsonb;

create index if not exists triumph_achievement_day_awards_pending_idx
  on public.triumph_achievement_day_awards (profile_id, game_date)
  where finalized_at is null;
