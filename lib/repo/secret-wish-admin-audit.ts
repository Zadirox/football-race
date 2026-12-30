import 'server-only';
import type { Sql, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { WISH_EVENT_ID, type WishSlot } from '@/lib/secret-wish/model';
import { mayReadAuditBody, projectAuditRow, type AuditRawRow, type AuditSnapshot } from '@/lib/secret-wish/admin-audit';

type Query = Sql | TransactionSql;
/** Internal server-only repository. All callers must independently verify admin role. */
export async function readSecretWishAdminAudit(sql: Query, actorId: string, applicationEnabled: boolean): Promise<AuditSnapshot> {
  const [campaign] = await sql<{enabled:boolean;roster_locked_at:Date|null;now:Date;submitted:number;expected:number}[]>`
    select c.enabled,c.roster_locked_at,clock_timestamp() as now,
      (select count(*)::int from public.secret_wish_letters l where l.campaign_id=c.campaign_id and l.submitted) as submitted,
      (select count(*)::int*2 from public.secret_wish_participants p where p.campaign_id=c.campaign_id) as expected
    from public.secret_wish_campaigns c where c.campaign_id=${WISH_EVENT_ID}`;
  if (!campaign) throw new AppError('NOT_FOUND','Кампания не найдена. Проверь миграцию Волшебной почты.');
  // The organizer's own incoming slot has a separate category-only projection.
  // Full incoming metadata, bodies and sender IDs stay outside that projection.
  // Canonical identity is the same as readPlayers(): player_id, falling back
  // to template id when a legacy row has no linked player_id.
  const rows = await sql<AuditRawRow[]>`
    with active_club_cards as (
      select distinct on (coalesce(c.player_id::text,c.id::text)) coalesce(c.player_id::text,c.id::text) as canonical_key,c.rarity,c.id as card_id
      from public.cards c join public.card_sets s on s.id=c.set_id
      where s.is_active and s.kind='club'
      order by coalesce(c.player_id::text,c.id::text),c.rating desc nulls last,c.id
    )
    select p.profile_id::text as "profileId", a.nickname, a.role,
      case when preview.category is not null then jsonb_build_object(
        'category',preview.category,'potentialConflict',preview.potential_conflict
      ) end as "organizerIncoming",
      case when own.submitted and incoming.submitted and own.category='icons' and incoming.category='icons' and owncard.id is not null and incard.id is not null
          and coalesce(owncard.player_id::text,owncard.id::text)=coalesce(incard.player_id::text,incard.id::text)
        then (select count(*)::int from active_club_cards ac where ac.rarity=incard.rarity and ac.canonical_key<>coalesce(owncard.player_id::text,owncard.id::text)
          and not exists(select 1 from public.card_instances ci join public.cards cc on cc.id=ci.card_id where ci.owner_id=p.profile_id and coalesce(cc.player_id::text,cc.id::text)=ac.canonical_key))
        else null end as "sameRarityAlternates",
      case when sent.profile_id is null then 'missing' when sent.submitted then 'sent' else 'draft' end as "outgoingStatus",
      jsonb_build_object(
        'status',case when own.profile_id is null then 'missing' when own.submitted then 'sent' else 'draft' end,
        'category',case when own.submitted then own.category else null end,
        'collection',case when own.submitted then own.collection_key else null end,
        'updatedAt',case when own.submitted then own.updated_at else null end,
        'card',case when own.submitted and owncard.id is not null then jsonb_build_object(
           'key',coalesce(owncard.player_id::text,owncard.id::text),
           'name',owncard.player_name,'club',owncard.club_name,'rating',coalesce(owncard.rating,owncard.overall),'rarity',owncard.rarity,
           'active',exists(select 1 from active_club_cards ac where ac.card_id=owncard.id),
           'owned',exists(select 1 from public.card_instances ci join public.cards cc on cc.id=ci.card_id where ci.owner_id=p.profile_id and coalesce(cc.player_id::text,cc.id::text)=coalesce(owncard.player_id::text,owncard.id::text))
        ) else null end
      ) as own,
      jsonb_build_object(
        'status',case when p.profile_id=${actorId}::uuid then 'hidden' when incoming.profile_id is null then 'missing' when incoming.submitted then 'sent' else 'draft' end,
        'category',case when incoming.submitted then incoming.category else null end,
        'collection',case when incoming.submitted then incoming.collection_key else null end,
        'updatedAt',case when incoming.submitted then incoming.updated_at else null end,
        'card',case when incoming.submitted and incard.id is not null then jsonb_build_object(
           'key',coalesce(incard.player_id::text,incard.id::text),
           'name',incard.player_name,'club',incard.club_name,'rating',coalesce(incard.rating,incard.overall),'rarity',incard.rarity,
           'active',exists(select 1 from active_club_cards ac where ac.card_id=incard.id),
           'owned',exists(select 1 from public.card_instances ci join public.cards cc on cc.id=ci.card_id where ci.owner_id=p.profile_id and coalesce(cc.player_id::text,cc.id::text)=coalesce(incard.player_id::text,incard.id::text))
        ) else null end
      ) as incoming
    from public.secret_wish_participants p
    join public.profiles a on a.id=p.profile_id
    left join public.secret_wish_letters own on own.campaign_id=p.campaign_id and own.profile_id=p.profile_id and own.kind='own'
    left join public.secret_wish_letters sent on sent.campaign_id=p.campaign_id and sent.profile_id=p.profile_id and sent.kind='other'
    left join public.secret_wish_participants donor on donor.campaign_id=p.campaign_id and donor.recipient_id=p.profile_id and p.profile_id<>${actorId}::uuid
    left join public.secret_wish_letters incoming on incoming.campaign_id=p.campaign_id and incoming.profile_id=donor.profile_id and incoming.kind='other'
    left join public.cards owncard on owncard.id=own.player_card_id and own.submitted
    left join public.cards incard on incard.id=incoming.player_card_id and incoming.submitted
    left join public.secret_wish_late_draw_audit organizer
      on organizer.campaign_id=p.campaign_id and organizer.actor_id=p.profile_id
      and p.profile_id=${actorId}::uuid and a.role='admin'
    left join lateral (
      select sent_to_organizer.category,
        coalesce(case
          when own.submitted and own.category='icons' and sent_to_organizer.category='icons'
            then coalesce(owncard.player_id,owncard.id)=coalesce(organizer_card.player_id,organizer_card.id)
          when own.submitted and own.category='collection' and sent_to_organizer.category='collection'
            then own.collection_key=sent_to_organizer.collection_key
          when own.submitted and own.category='miracle' and sent_to_organizer.category='miracle'
            then true
          else false end,false) as potential_conflict
      from public.secret_wish_participants organizer_donor
      join public.secret_wish_letters sent_to_organizer
        on sent_to_organizer.campaign_id=organizer_donor.campaign_id
        and sent_to_organizer.profile_id=organizer_donor.profile_id
        and sent_to_organizer.kind='other' and sent_to_organizer.submitted
      left join public.cards organizer_card on organizer_card.id=sent_to_organizer.player_card_id
      where organizer_donor.campaign_id=organizer.campaign_id and organizer_donor.recipient_id=organizer.actor_id
    ) preview on true
    where p.campaign_id=${WISH_EVENT_ID}
    order by a.nickname,p.profile_id`;
  return {now:campaign.now.toISOString(),campaignEnabled:campaign.enabled,applicationEnabled,rosterLockedAt:campaign.roster_locked_at?.toISOString()??null,submitted:campaign.submitted,expected:campaign.expected,rows:rows.map(row=>projectAuditRow(row,actorId))};
}
/** Load an individual sent body on explicit administrator request only. No draft or sender metadata. */
export async function readSecretWishAuditBody(sql: Query, actorId: string, recipientId: string, slot: WishSlot): Promise<string> {
  if (!mayReadAuditBody(actorId,recipientId,slot)) throw new AppError('FORBIDDEN','Твой входящий сюрприз здесь скрыт.');
  const rows = slot === 'own' ? await sql<{body:string}[]>`
    select l.body from public.secret_wish_participants p
    join public.secret_wish_letters l on l.campaign_id=p.campaign_id and l.profile_id=p.profile_id and l.kind='own' and l.submitted
    where p.campaign_id=${WISH_EVENT_ID} and p.profile_id=${recipientId}::uuid` : await sql<{body:string}[]>`
    select l.body from public.secret_wish_participants p
    join public.secret_wish_participants donor on donor.campaign_id=p.campaign_id and donor.recipient_id=p.profile_id
    join public.secret_wish_letters l on l.campaign_id=p.campaign_id and l.profile_id=donor.profile_id and l.kind='other' and l.submitted
    where p.campaign_id=${WISH_EVENT_ID} and p.profile_id=${recipientId}::uuid and p.profile_id<>${actorId}::uuid`;
  if (!rows[0]) throw new AppError('NOT_FOUND','Отправленное письмо не найдено. Обнови список.');
  return rows[0].body;
}
