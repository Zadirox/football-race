create table public.winter_aura_equipment (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  grant_id uuid not null unique references public.achievement_grants(id) on delete cascade,
  equipped_at timestamptz not null default now()
);

alter table public.winter_aura_equipment enable row level security;

revoke all on public.winter_aura_equipment from public, anon, authenticated;
grant select, insert, delete on public.winter_aura_equipment to service_role;
