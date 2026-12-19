create table public.season_promotion_claims (
  season_id uuid not null,
  profile_id uuid not null,
  chapter smallint not null,
  reward text not null check (reward in ('promotion_pack', 'tactical_set', 'scout_draft', 'mystery_case', 'individuality_set', 'racer_pack')),
  rules_version text not null,
  claimed_at timestamptz not null default now(),
  primary key (season_id, profile_id, chapter),
  foreign key (season_id, profile_id, chapter)
    references public.season_chapter_entries (season_id, profile_id, chapter) on delete cascade
);

alter table public.season_promotion_claims enable row level security;

create policy season_promotion_claims_read_own on public.season_promotion_claims
  for select to authenticated using (profile_id = auth.uid());

revoke all on public.season_promotion_claims from public, anon, authenticated;
grant select on public.season_promotion_claims to authenticated;
grant select, insert on public.season_promotion_claims to service_role;
