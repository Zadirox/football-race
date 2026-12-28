-- ART-12: isolated entitlement/letter ledger. Disabled by default; no economy writes.
begin;
create table if not exists public.secret_wish_campaigns (
 campaign_id text primary key,
 enabled boolean not null default false,
 roster_locked_at timestamptz,
 created_at timestamptz not null default clock_timestamp()
);
insert into public.secret_wish_campaigns(campaign_id) values ('secret-wish-2027') on conflict do nothing;
create table if not exists public.secret_wish_participants (
 campaign_id text not null references public.secret_wish_campaigns(campaign_id),
 profile_id uuid not null references public.profiles(id),
 recipient_id uuid not null references public.profiles(id),
 recipient_seen_at timestamptz,
 sender_revealed_at timestamptz,
 primary key(campaign_id,profile_id),
 unique(campaign_id,recipient_id),
 check(profile_id<>recipient_id),
 foreign key(campaign_id,recipient_id) references public.secret_wish_participants(campaign_id,profile_id) deferrable initially deferred
);
create table if not exists public.secret_wish_letters (
 campaign_id text not null,
 profile_id uuid not null,
 kind text not null check(kind in ('own','other')),
 category text not null check(category in ('icons','jackpot','gold','collection','miracle')),
 body text not null check(char_length(body)<=4000),
 player_card_id uuid references public.cards(id),
 collection_key text check(collection_key in ('divinity','singularity','rebirth')),
 submitted boolean not null default false,
 updated_at timestamptz not null default clock_timestamp(),
 primary key(campaign_id,profile_id,kind),
 foreign key(campaign_id,profile_id) references public.secret_wish_participants(campaign_id,profile_id),
 check(not submitted or (char_length(btrim(body))>0 and (category<>'icons' or player_card_id is not null))),
 check(category='icons' or player_card_id is null),
 check(category='collection' or collection_key is null)
);
create table if not exists public.secret_wish_gifts (
 campaign_id text not null,
 profile_id uuid not null,
 slot text not null check(slot in ('own','incoming')),
 gift_id uuid not null default gen_random_uuid() unique,
 plan jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 delivered_at timestamptz,
 delivery_receipt text unique,
 primary key(campaign_id,profile_id,slot),
 foreign key(campaign_id,profile_id) references public.secret_wish_participants(campaign_id,profile_id),
 check((delivered_at is null)=(delivery_receipt is null))
);
-- Never expose draw/letters through Supabase direct client access.
alter table public.secret_wish_campaigns enable row level security;
alter table public.secret_wish_participants enable row level security;
alter table public.secret_wish_letters enable row level security;
alter table public.secret_wish_gifts enable row level security;
revoke all on public.secret_wish_campaigns,public.secret_wish_participants,public.secret_wish_letters,public.secret_wish_gifts from public,anon,authenticated;
grant select,insert,update on public.secret_wish_campaigns,public.secret_wish_participants,public.secret_wish_letters,public.secret_wish_gifts to service_role;
commit;
