-- Однократный предел кампании. Повторный запуск не меняет счётчики.
alter table public.sstats_budget add column if not exists b16_reserved integer not null default 0
  check(b16_reserved between 0 and 519);
create table if not exists public.bonus2_protocol_queue (
 match_id uuid primary key references public.bonus2_match_links(match_id),
 stage int not null default 0 check(stage between 0 and 3),
 next_at timestamptz default now(), attempt int not null default 0,
 retry_from timestamptz, lease uuid, reason text,
 preliminary_at timestamptz, first_at timestamptz, second_at timestamptz,
 sample text, protocol jsonb, updated_at timestamptz not null default now()
);
alter table public.bonus2_protocol_queue enable row level security;
revoke all on public.bonus2_protocol_queue from public, anon, authenticated;
