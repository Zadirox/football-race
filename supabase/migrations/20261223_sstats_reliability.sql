create table public.sstats_budget (
  singleton boolean primary key default true check(singleton),
  rpm integer not null default 150 check(rpm between 1 and 150),
  starts bigint[] not null default '{}',
  cooldown bigint not null default 0
);
insert into public.sstats_budget default values;

create table public.sstats_flights (
  fingerprint text primary key,
  owner uuid,
  expires bigint not null,
  status integer,
  body text
);
create index sstats_expiry on public.sstats_flights(expires);
alter table public.sstats_budget enable row level security;
alter table public.sstats_flights enable row level security;
revoke all on public.sstats_budget, public.sstats_flights from public, anon, authenticated;
