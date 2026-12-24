-- B21: Team of Week auto-publication + separate TOTW SStats campaign counter.
-- Safe/idempotent. No data loss. Preserves existing manual publications.

alter table public.bonus2_week_publications
  add column if not exists publication_source text not null default 'manual',
  add column if not exists snapshot_hash text,
  add column if not exists payload_json jsonb;

alter table public.bonus2_week_publications
  alter column approved_by drop not null;

do $$ begin
  if not exists (select 1 from pg_constraint where conname='bonus2_week_publications_source_check') then
    alter table public.bonus2_week_publications
      add constraint bonus2_week_publications_source_check check (publication_source in ('manual','automatic'));
  end if;
  if not exists (select 1 from pg_constraint where conname='bonus2_week_publications_author_check') then
    alter table public.bonus2_week_publications
      add constraint bonus2_week_publications_author_check
        check ((publication_source='manual' and approved_by is not null) or (publication_source='automatic'));
  end if;
end $$;

create table if not exists public.bonus2_week_publication_history (
  id bigserial primary key,
  season_id uuid not null,
  week_start date not null,
  action text not null check (action in ('published','republished','invalidated','skipped')),
  publication_source text not null check (publication_source in ('manual','automatic')),
  approved_version text not null,
  snapshot_hash text,
  payload_json jsonb,
  coverage_evidence text,
  actor_profile_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists bonus2_week_publication_history_lookup
  on public.bonus2_week_publication_history (season_id, week_start, created_at desc);
create unique index if not exists bonus2_week_publication_history_dedupe
  on public.bonus2_week_publication_history (season_id, week_start, action, publication_source, approved_version, coalesce(snapshot_hash, ''));
alter table public.bonus2_week_publication_history enable row level security;
revoke all on public.bonus2_week_publication_history from public, anon, authenticated;

-- Separate TOTW restoration campaign counter (does NOT touch b16_reserved).
alter table public.sstats_budget add column if not exists totw_reserved integer not null default 0;
alter table public.sstats_budget add column if not exists totw_limit integer not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='sstats_budget_totw_reserved_check') then
    alter table public.sstats_budget add constraint sstats_budget_totw_reserved_check check (totw_reserved >= 0 and totw_limit >= 0 and totw_reserved <= greatest(totw_limit, 0));
  end if;
end $$;
