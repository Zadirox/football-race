-- 0030: Own Chapter II first-arrival cinematic acknowledgement.
-- The authoritative entry fact is season_chapter_entries (0020). This table stores
-- only the cinematic acknowledgement for the owning player's own first entry.
create table if not exists public.season_chapter_arrival_ack (
  season_id uuid not null,
  profile_id uuid not null,
  chapter smallint not null check (chapter between 2 and 5),
  result text not null check (result in ('completed', 'skipped', 'reduced-motion')),
  acknowledged_at timestamptz not null default now(),
  primary key (season_id, profile_id, chapter),
  foreign key (season_id, profile_id, chapter)
    references public.season_chapter_entries (season_id, profile_id, chapter) on delete cascade
);

create index if not exists season_chapter_arrival_ack_profile_idx
  on public.season_chapter_arrival_ack (profile_id, acknowledged_at desc);

alter table public.season_chapter_arrival_ack enable row level security;

drop policy if exists season_chapter_arrival_ack_read_own on public.season_chapter_arrival_ack;
create policy season_chapter_arrival_ack_read_own on public.season_chapter_arrival_ack
  for select to authenticated using (profile_id = auth.uid());

-- Server-only writes; action validates auth + own entry ownership.
revoke all on public.season_chapter_arrival_ack from public, anon, authenticated;
grant select on public.season_chapter_arrival_ack to authenticated;
grant select, insert, update, delete on public.season_chapter_arrival_ack to service_role;

comment on table public.season_chapter_arrival_ack is 'Idempotent acknowledgement of own Chapter II first-entry cinematic. art-unavailable is not stored.';
