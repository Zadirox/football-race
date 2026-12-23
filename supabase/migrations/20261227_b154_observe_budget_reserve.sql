-- B15.4: reserve part of shared SStats daily budget for Bonus 2.0 observe lane.
alter table public.sstats_budget add column if not exists observe_reserved integer not null default 0;
update public.sstats_budget set observe_reserved = 50 where singleton and observe_reserved = 0;
