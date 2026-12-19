-- 0040_new_year_2027_campaign.sql
-- Stage 04.5: New Year 2027 campaign (santa gifts + holiday tasks + greeting config).
-- Additive only. No production apply by this script.

begin;

-- Extend triumph_chests source_kind for Santa gift (separate from F-queue/promotion/legacy).
alter table public.triumph_chests drop constraint if exists triumph_chests_source_kind_check;
alter table public.triumph_chests
  add constraint triumph_chests_source_kind_check
  check (source_kind in ('promotion', 'achievement_threshold', 'manual_test', 'santa_gift'));

alter table public.triumph_chests drop constraint if exists triumph_chests_promotion_shape_check;
alter table public.triumph_chests
  add constraint triumph_chests_promotion_shape_check check (
    (source_kind = 'promotion' and chapter is not null)
    or (source_kind = 'santa_gift' and chapter is null)
    or (source_kind in ('achievement_threshold', 'manual_test'))
  );

create table if not exists public.new_year_campaign_config (
  campaign_id text primary key check (char_length(trim(campaign_id)) > 0 and char_length(campaign_id) <= 40),
  enabled boolean not null default false,
  greeting_title text not null default 'С Новым 2027 годом!',
  greeting_body text not null default 'С Новым годом, друзья! Спасибо за каждый прогноз, за споры о футболе и за то, что до последней минуты верите в свой счёт. Пусть в 2027-м ваши команды забивают в добавленное время, а кубики почаще показывают шестёрку. Встретимся на финише!',
  greeting_signature text not null default 'Организатор FootballRace',
  updated_at timestamptz not null default now(),
  updated_by uuid null references public.profiles(id) on delete set null
);

create table if not exists public.new_year_campaign_profiles (
  campaign_id text not null check (char_length(trim(campaign_id)) > 0 and char_length(campaign_id) <= 40),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  first_gift_claimed_at timestamptz null,
  first_gift_chest_id uuid null references public.triumph_chests(id) on delete set null,
  greeting_seen_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (campaign_id, profile_id)
);

create table if not exists public.new_year_campaign_foundations (
  campaign_id text not null check (char_length(trim(campaign_id)) > 0 and char_length(campaign_id) <= 40),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  foundation_key text not null check (foundation_key in ('secret_hunter','curfew_battle','holiday_week')),
  earned_at timestamptz not null,
  earned_game_date date null,
  chest_id uuid null references public.triumph_chests(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (campaign_id, profile_id, foundation_key),
  constraint new_year_campaign_foundations_chest_unique unique (chest_id)
);

create table if not exists public.new_year_campaign_visits (
  campaign_id text not null check (char_length(trim(campaign_id)) > 0 and char_length(campaign_id) <= 40),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  msk_date date not null,
  first_seen_at timestamptz not null,
  source text not null default 'app' check (char_length(source) <= 40),
  primary key (campaign_id, profile_id, msk_date)
);

create table if not exists public.new_year_campaign_task_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id text not null check (char_length(trim(campaign_id)) > 0 and char_length(campaign_id) <= 40),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  task_key text not null check (task_key in ('predictions_10','exact_2','steps_20','packs_3','visits_5','tactics_2')),
  event_key text not null check (char_length(trim(event_key)) > 0 and char_length(event_key) <= 200),
  occurred_at timestamptz not null,
  msk_date date not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint new_year_campaign_task_events_unique unique (campaign_id, profile_id, task_key, event_key)
);

create index if not exists idx_new_year_campaign_task_events_profile_task
  on public.new_year_campaign_task_events (campaign_id, profile_id, task_key, occurred_at);
create index if not exists idx_new_year_campaign_visits_profile
  on public.new_year_campaign_visits (campaign_id, profile_id, msk_date);
create index if not exists idx_new_year_campaign_foundations_profile
  on public.new_year_campaign_foundations (campaign_id, profile_id, earned_at);

alter table public.new_year_campaign_config enable row level security;
alter table public.new_year_campaign_profiles enable row level security;
alter table public.new_year_campaign_foundations enable row level security;
alter table public.new_year_campaign_visits enable row level security;
alter table public.new_year_campaign_task_events enable row level security;

grant select, insert, update, delete on public.new_year_campaign_config to service_role;
grant select, insert, update, delete on public.new_year_campaign_profiles to service_role;
grant select, insert, update, delete on public.new_year_campaign_foundations to service_role;
grant select, insert, update, delete on public.new_year_campaign_visits to service_role;
grant select, insert, update, delete on public.new_year_campaign_task_events to service_role;

insert into public.new_year_campaign_config (campaign_id)
values ('ny2027')
on conflict (campaign_id) do nothing;

commit;
