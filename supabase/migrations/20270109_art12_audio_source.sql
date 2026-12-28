begin;
alter table public.secret_wish_campaigns add column audio_base_url text;
commit;
