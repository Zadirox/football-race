begin;
create table public.secret_wish_collection_grants (
 profile_id uuid not null references public.profiles(id),
 collection_key text not null check (collection_key in ('divinity','singularity','rebirth')),
 gift_id uuid not null unique references public.secret_wish_gifts(gift_id),
 granted_at timestamptz not null default clock_timestamp(),
 primary key (profile_id, collection_key)
);
alter table public.secret_wish_collection_grants enable row level security;
revoke all on public.secret_wish_collection_grants from public, anon, authenticated;
grant select, insert on public.secret_wish_collection_grants to service_role;
commit;
