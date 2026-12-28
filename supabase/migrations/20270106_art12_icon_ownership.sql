begin;
alter table public.secret_wish_gifts add column delivery_resources jsonb;
create table public.secret_wish_icon_grants (
 profile_id uuid not null references public.profiles(id),
 canonical_key text not null,
 card_instance_id uuid unique references public.card_instances(id) on delete set null,
 gift_id uuid not null unique references public.secret_wish_gifts(gift_id),
 granted_at timestamptz not null default clock_timestamp(),
 primary key (profile_id, canonical_key)
);
alter table public.secret_wish_icon_grants enable row level security;
revoke all on public.secret_wish_icon_grants from public, anon, authenticated;
grant select, insert on public.secret_wish_icon_grants to service_role;
commit;
