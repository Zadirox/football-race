-- Map invitation is independent of the arrival cutscene and the reward ledger.
-- This table contains presentation state only; no rewards are selected/opened here.
create table public.season_promotion_notices (
  season_id uuid not null,
  profile_id uuid not null,
  chapter smallint not null,
  lease_token uuid not null,
  lease_until timestamptz not null,
  shown_at timestamptz,
  primary key (season_id, profile_id, chapter),
  foreign key (season_id, profile_id, chapter)
    references public.season_chapter_entries (season_id, profile_id, chapter)
    on delete cascade
);
alter table public.season_promotion_notices enable row level security;
