alter table public.packs
  add column if not exists restricted_club_id uuid references public.clubs(id) on delete restrict;
