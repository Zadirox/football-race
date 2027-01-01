begin;

alter table public.match_squad_mode_v2
  add column matchday_id uuid,
  add foreign key(matchday_id,match_id) references public.matchday_matches(matchday_id,match_id),
  drop constraint match_squad_mode_v2_mode_check,
  add check ((mode='shadow' and matchday_id is null)
    or (mode='enabled' and rule_version='squad-52-full-v1' and matchday_id is not null));

create table public.match_squad_award_sources_v2 (
  seat_id uuid primary key references public.match_squad_paid_seats_v2(id),
  roster_id uuid not null,
  revision bigint not null,
  effective_instance_id uuid,
  evidence_hash text not null check(length(evidence_hash)=64),
  created_at timestamptz not null default clock_timestamp(),
  foreign key(roster_id,revision) references public.match_squad_revisions_v2(roster_id,revision)
);
alter table public.match_squad_award_sources_v2 enable row level security;
revoke all on public.match_squad_award_sources_v2 from public,anon,authenticated;

create table public.match_squad_legacy_archive_v2 (
  legacy_id uuid primary key,
  match_id uuid not null references public.matches(id),
  original jsonb not null,
  archived_at timestamptz not null default clock_timestamp()
);
alter table public.match_squad_legacy_archive_v2 enable row level security;
revoke all on public.match_squad_legacy_archive_v2 from public,anon,authenticated;

alter table public.lineup_slots drop constraint lineup_slots_slot_check,
  add constraint lineup_slots_slot_check check(slot in ('GK','OF1','OF2','DEF','MID','FWD','FLEX'));
alter table public.card_bonus_report_items drop constraint card_bonus_report_items_slot_check,
  add constraint card_bonus_report_items_slot_check check(slot in ('GK','OF1','OF2','DEF','MID','FWD','FLEX'));

create or replace function public.squad52_protect_legacy_slots() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform 1 from public.matches where id=new.match_id for update;
  if exists (select 1 from public.match_squad_mode_v2 where match_id=new.match_id) then
    if not exists (
      select 1 from public.match_squad_award_sources_v2 a
      join public.match_squad_paid_seats_v2 p on p.id=a.seat_id and p.roster_id=a.roster_id
      join public.match_squad_rosters_v2 r on r.id=a.roster_id and r.revision=a.revision
      join public.match_squad_mode_v2 v on v.season_id=r.season_id and v.match_id=r.match_id
      join public.matches m on m.id=r.match_id and m.status='FT'
      where a.seat_id=new.id and a.effective_instance_id=new.card_instance_id and p.slot=new.slot
        and r.profile_id=new.profile_id and r.match_id=new.match_id and r.season_id=new.season_id
        and v.mode='enabled' and v.matchday_id=new.matchday_id
    ) then
      raise exception 'Матч принимает только подтверждённые места состава 5+2' using errcode = '23514';
    end if;
  elsif new.slot not in ('GK','OF1','OF2') then
    raise exception 'Для матча действуют обычные слоты состава' using errcode = '23514';
  end if;
  return new;
end $$;

-- Existing HTTP actions can still receive a stale request from an open
-- legacy tab. It may never delete the paid projection.
create function public.squad52_protect_paid_delete() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if exists(select from public.match_squad_award_sources_v2 where seat_id=old.id) then
    raise exception 'Подтверждённое место 5+2 неизменяемо' using errcode='23514';
  end if;
  return old;
end $$;
create trigger squad52_block_paid_slot_delete before delete on public.lineup_slots
for each row execute function public.squad52_protect_paid_delete();
revoke all on function public.squad52_protect_paid_delete() from public,anon,authenticated;
commit;
