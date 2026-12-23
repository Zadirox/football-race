-- Apply after 20261223_sstats_reliability with workers drained.
alter table public.sstats_budget
  add column daily_limit integer not null default 10000 check(daily_limit between 1 and 10000),
  add column daily_starts bigint[] not null default '{}';
update public.sstats_budget set daily_starts=starts;

create table public.sstats_slot_checks (
  slot_id uuid primary key references public.lineup_slots(id) on delete cascade,
  first_at timestamptz not null default now(),
  attempts integer not null default 0 check(attempts >= 0),
  next_at timestamptz default now(),
  reason text not null default 'incomplete'
);
alter table public.sstats_slot_checks enable row level security;
revoke all on public.sstats_slot_checks from public, anon, authenticated;
