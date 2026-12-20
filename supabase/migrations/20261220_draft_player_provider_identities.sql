-- DRAFT ONLY — NOT APPLIED. B2 mapping table (approved by owner 2026-12-20).
-- Purpose: store confirmed/candidate mappings between internal catalog players and provider IDs.
-- Rule: auto_confirmed only with unambiguous reliable evidence; ambiguous/candidate never used for auto bonus.

create table if not exists public.player_provider_identities (
  id uuid primary key default gen_random_uuid(),
  internal_player_key text not null,          -- stable key: club:{club_slug}:{player_slug} | nation:{team_slug}:{player_slug}
  internal_kind text not null check (internal_kind in ('club','national')),
  card_player_name text not null,
  card_team_key text not null,
  card_team_name text not null,
  role_group text null check (role_group in ('GK','DEF','MID','FWD')),
  provider text not null,                      -- 'sstats_sa' | 'sstats_ls'
  provider_player_id text not null,
  provider_player_name text null,
  provider_team_id text null,
  provider_team_name text null,
  provider_birth_date date null,
  match_method text not null,                  -- roster_exact_dob_name | roster_name_unique | manual | import_reviewed | ...
  match_confidence numeric(5,2) not null check (match_confidence >= 0 and match_confidence <= 100),
  status text not null check (status in ('candidate','auto_confirmed','confirmed','rejected','ambiguous','unmatched')),
  evidence jsonb not null default '{}'::jsonb,
  review_note text null,
  reviewed_by uuid null references auth.users(id),
  reviewed_at timestamptz null,
  source_snapshot text null,                   -- e.g. club-cards.master.json / players_nation_league_positions.csv
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint player_provider_identities_unique_provider_player unique (provider, provider_player_id, internal_player_key)
);

-- One confirmed mapping per internal player per provider.
create unique index if not exists player_provider_identities_confirmed_unique
  on public.player_provider_identities (internal_player_key, provider)
  where status in ('auto_confirmed','confirmed');

-- Fast lookups by provider id (for lineup->bonus resolution).
create index if not exists player_provider_identities_provider_player_idx
  on public.player_provider_identities (provider, provider_player_id)
  where status in ('auto_confirmed','confirmed');

create index if not exists player_provider_identities_status_idx
  on public.player_provider_identities (status);

create index if not exists player_provider_identities_internal_idx
  on public.player_provider_identities (internal_player_key);

comment on table public.player_provider_identities is 'B2 draft: mapping between internal card players and SSTATS/LS provider player IDs. Not applied automatically.';
