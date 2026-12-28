begin;
create table public.secret_wish_late_draw_audit (
 campaign_id text primary key references public.secret_wish_campaigns(campaign_id),
 actor_id uuid not null references public.profiles(id),
 locked_at timestamptz not null,
 participants int not null check (participants between 2 and 500)
);
alter table public.secret_wish_late_draw_audit enable row level security;
revoke all on public.secret_wish_late_draw_audit from public, anon, authenticated;
grant select, insert on public.secret_wish_late_draw_audit to service_role;
commit;
