begin;
alter table public.triumph_chests add column secret_wish_gift_id uuid references public.secret_wish_gifts(gift_id);
alter table public.triumph_chests drop constraint triumph_chests_source_kind_check,
 add constraint triumph_chests_source_kind_check check (source_kind in ('promotion','achievement_threshold','manual_test','santa_gift','secret_wish'));
alter table public.triumph_chests drop constraint triumph_chests_promotion_shape_check,
 add constraint triumph_chests_promotion_shape_check check (
  (source_kind='promotion' and chapter is not null) or
  (source_kind in ('santa_gift','secret_wish') and chapter is null) or
  source_kind in ('achievement_threshold','manual_test'));
alter table public.triumph_chests add constraint triumph_chests_secret_wish_shape_check check (
 (source_kind='secret_wish')=(secret_wish_gift_id is not null)
 and (source_kind<>'secret_wish' or (level_earned=1 and level_final=1 and (selected_family is null or selected_family='scout_draft'))));
alter table public.pack_grants add column secret_wish_gift_id uuid references public.secret_wish_gifts(gift_id);
alter table public.pack_grants drop constraint pack_grants_source_check,
 add constraint pack_grants_source_check check (source in ('admin','matchday','cell','triumph_chest','secret_wish')),
 add constraint pack_grants_secret_wish_shape_check check ((source='secret_wish')=(secret_wish_gift_id is not null));
create unique index pack_grants_secret_wish_uidx on public.pack_grants(secret_wish_gift_id,grant_index) where secret_wish_gift_id is not null;
alter table public.season_tactical_pending add column secret_wish_gift_id uuid references public.secret_wish_gifts(gift_id);
alter table public.winter_cosmetic_grants drop constraint winter_cosmetic_grants_source_kind_check,
 add constraint winter_cosmetic_grants_source_kind_check check (source_kind in ('promotion_reward','test_fixture','santa_gift_bonus','secret_wish'));
commit;
