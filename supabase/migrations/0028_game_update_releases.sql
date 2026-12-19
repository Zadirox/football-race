-- 0028: Authoritative game update release publication state.
-- Content/art stays in the typed registry; this table controls publication/visibility/order.
create table if not exists public.game_update_releases (
  id text primary key,
  status text not null check (status in ('draft', 'published', 'withdrawn')),
  published_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint game_update_releases_published_at_check check (
    (status = 'published' and published_at is not null) or (status <> 'published')
  )
);

create index if not exists game_update_releases_visible_idx
  on public.game_update_releases (status, published_at desc, sort_order desc, id asc);

alter table public.game_update_releases enable row level security;

-- No direct client reads. Server reads through service-role/sql and returns only allowed releases.
revoke all on public.game_update_releases from public, anon, authenticated;
grant select, insert, update, delete on public.game_update_releases to service_role;

comment on table public.game_update_releases is 'Authoritative publication state for game update releases. Content lives in code registry.';
