-- SQUAD EXPANSION: shadow only; no match activation or award writer.
-- Additive, no activation rows, no grants or game balance writes.
begin;
create table if not exists public.match_squad_mode_v2 (
  season_id uuid not null references public.seasons(id) on delete restrict,
  match_id uuid not null references public.matches(id) on delete restrict,
  rule_version text not null check(length(rule_version)>0),
  mode text not null check(mode = 'shadow'),
  deadline_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key(season_id, match_id),
  unique(match_id)
);
-- Absence of mode row always means legacy. Pin only a future match that has no legacy lineups.
create table if not exists public.match_squad_rosters_v2 (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null,
  match_id uuid not null,
  profile_id uuid not null references public.profiles(id) on delete restrict,
  revision bigint not null default 0 check(revision>=0),

  created_at timestamptz not null default now(),
  foreign key(season_id, match_id) references public.match_squad_mode_v2(season_id,match_id) on delete restrict,
  unique(season_id,match_id,profile_id)
);
create table if not exists public.match_squad_revisions_v2 (
  roster_id uuid not null references public.match_squad_rosters_v2(id) on delete restrict,
  revision bigint not null check(revision>0),
  primary_outfield text[] not null,
  created_at timestamptz not null default now(),
  primary key(roster_id,revision),
  check(cardinality(primary_outfield)=2 and array_ndims(primary_outfield)=1
        and array_position(primary_outfield,null) is null
        and primary_outfield<@array['DEF','MID','FWD','FLEX']::text[]
        and primary_outfield[1]<>primary_outfield[2])
);
-- Append-only snapshots: selected IDs below are immutable historical references, not foreign keys
-- to mutable ownership. Owner/card/match validity MUST be resolved and locked by server before insert.
create table if not exists public.match_squad_entries_v2 (
  roster_id uuid not null,
  revision bigint not null,
  slot text not null check(slot in ('GK','DEF','MID','FWD','FLEX','B1','B2')),
  card_instance_id uuid not null,
  canonical_player_id text not null check(length(canonical_player_id)>0),
  role_group text not null check(role_group in ('GK','DEF','MID','FWD')),
  target_slot text,
  card_facts jsonb not null check(jsonb_typeof(card_facts)='object'),
  primary key(roster_id,revision,slot),
  foreign key(roster_id,revision) references public.match_squad_revisions_v2(roster_id,revision) on delete restrict,
  unique(roster_id,revision,card_instance_id),
  unique(roster_id,revision,canonical_player_id),
  check((slot in ('B1','B2') and target_slot is not null and target_slot in ('GK','DEF','MID','FWD','FLEX')
      and ((target_slot='FLEX' and role_group<>'GK') or target_slot=role_group))
     or (slot not in ('B1','B2') and target_slot is null
      and ((slot='FLEX' and role_group<>'GK') or slot=role_group)))
);
create table if not exists public.match_squad_mutation_receipts_v2 (
  roster_id uuid not null,
  request_id text not null check(length(request_id) between 1 and 200),
  payload_sha256 text not null check(payload_sha256 ~ '^[0-9a-f]{64}$'),
  revision bigint not null,
  response jsonb not null check(jsonb_typeof(response)='object'),
  created_at timestamptz not null default now(),
  primary key(roster_id, request_id),
  foreign key(roster_id,revision) references public.match_squad_revisions_v2(roster_id,revision) on delete restrict
);
-- Stable paid seat, so reserve substitutions and corrected facts do not duplicate score events.
create table if not exists public.match_squad_paid_seats_v2 (
  id uuid primary key default gen_random_uuid(),
  roster_id uuid not null references public.match_squad_rosters_v2(id) on delete restrict,
  slot text not null check(slot in ('GK','DEF','MID','FWD','FLEX')),
  unique(roster_id,slot)
);
-- Proposed immutable shadow/settlement evidence, not an actual score_events writer.
create table if not exists public.match_squad_evaluations_v2 (
  id uuid primary key default gen_random_uuid(),
  roster_id uuid not null,
  revision bigint not null,
  source_hash text not null check(source_hash ~ '^[0-9a-f]{64}$'),
  rule_version text not null,
  status text not null check(status in ('pending','final','manual_review')),
  payload jsonb not null check(jsonb_typeof(payload)='object'),
  created_at timestamptz not null default now(),
  foreign key(roster_id,revision) references public.match_squad_revisions_v2(roster_id,revision) on delete restrict,
  unique(roster_id,revision,rule_version,source_hash)
);
create table public.match_squad_absences_v2 (
  season_id uuid not null,
  match_id uuid not null,
  first_at timestamptz not null default clock_timestamp(),
  first_digest text not null,
  first_sample jsonb not null check(jsonb_typeof(first_sample)='array'),
  confirmed jsonb check(jsonb_typeof(confirmed)='array'),
  foreign key(season_id, match_id) references public.match_squad_mode_v2(season_id,match_id),
  primary key(season_id,match_id)
);
-- No browser writes; backend service must enforce owner/season/in_scope/role and transactions.
alter table public.match_squad_mode_v2 enable row level security;
alter table public.match_squad_rosters_v2 enable row level security;
alter table public.match_squad_revisions_v2 enable row level security;
alter table public.match_squad_entries_v2 enable row level security;
alter table public.match_squad_mutation_receipts_v2 enable row level security;
alter table public.match_squad_paid_seats_v2 enable row level security;
alter table public.match_squad_evaluations_v2 enable row level security;
alter table public.match_squad_absences_v2 enable row level security;
revoke all on public.match_squad_mode_v2,public.match_squad_rosters_v2,public.match_squad_revisions_v2,
  public.match_squad_entries_v2,public.match_squad_mutation_receipts_v2,public.match_squad_paid_seats_v2,
  public.match_squad_evaluations_v2,public.match_squad_absences_v2 from public, anon, authenticated;

-- The legacy and 5+2 writers take the same match-row lock. A mode is pinned
-- before play and stays pinned even when the preview flag is switched off.
create function public.squad52_pin_mode() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
declare fixture public.matches;
begin
  if tg_op <> 'INSERT' then
    raise exception 'Версия состава для матча уже зафиксирована' using errcode = '23514';
  end if;
  select * into fixture from public.matches where id=new.match_id for update;
  if fixture.id is null or fixture.status <> 'NS' or fixture.kickoff_utc <= clock_timestamp()
    or fixture.kickoff_utc is distinct from new.deadline_at
    or not exists (
      select 1 from public.matchday_matches mm join public.matchdays md on md.id=mm.matchday_id
      join public.seasons s on s.id=md.season_id and s.status='active'
      where mm.match_id=new.match_id and mm.in_scope and md.season_id=new.season_id
    ) or exists (select 1 from public.lineup_slots where match_id=new.match_id)
  then
    raise exception 'Матч недоступен для фиксации состава 5+2' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger squad52_pin_on_insert
before insert or update or delete on public.match_squad_mode_v2
for each row execute function public.squad52_pin_mode();

create function public.squad52_protect_legacy_slots() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform 1 from public.matches where id=new.match_id for update;
  if exists (select 1 from public.match_squad_mode_v2 where match_id=new.match_id) then
    raise exception 'Для матча доступен только состав 5+2' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger squad52_block_legacy_on_pinned_match
before insert or update on public.lineup_slots
for each row execute function public.squad52_protect_legacy_slots();

revoke all on function public.squad52_pin_mode(), public.squad52_protect_legacy_slots() from public, anon, authenticated;
commit;
