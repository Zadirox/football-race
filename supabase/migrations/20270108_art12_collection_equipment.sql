begin;
create table public.secret_wish_collection_equipment (
 profile_id uuid not null,
 slot text not null check (slot in ('aura','frame','background','emblem')),
 collection_key text not null,
 primary key(profile_id,slot),
 foreign key (profile_id,collection_key) references public.secret_wish_collection_grants(profile_id,collection_key)
);
alter table public.secret_wish_collection_equipment enable row level security;
revoke all on public.secret_wish_collection_equipment from public, anon, authenticated;
grant select, insert, update, delete on public.secret_wish_collection_equipment to service_role;
commit;
