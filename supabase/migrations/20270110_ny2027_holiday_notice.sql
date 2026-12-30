alter table public.new_year_campaign_profiles
  add column if not exists holiday_notice_shown_at timestamptz;
