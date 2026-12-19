import type { Sql, TransactionSql } from 'postgres';
import { DICE_SIDES, type DiceTier } from '@/lib/game/dice';
import { AppError } from '@/lib/errors';
import { LARGE_SEASON_ROUTE } from '@/lib/game/season-route';
import { PROMOTION_REWARD_RULES } from '@/lib/game/winter-promotion-rules';
import type { PromotionOfferView } from '@/lib/types';
import { assertPromotionReservationForLegacy, lockPromotionRewardReservation } from '@/lib/repo/triumph-chests';

function promotion(chapter: number) {
  const definition = LARGE_SEASON_ROUTE.chapters.find((item) => item.chapter === chapter);
  if (!definition || !definition.contentAvailable || definition.division === 'amateur') return undefined;
  const dice: Partial<Record<DiceTier, number>> = PROMOTION_REWARD_RULES.divisions[definition.division].racerDice;
  return { chapter: definition.chapter, division: definition.division, dice };
}

export async function loadPromotionOffers(sql: Sql, seasonId: string, profileId: string): Promise<PromotionOfferView[]> {
  const entries = await sql<{ chapter: number }[]>`
    select entry.chapter
      from season_chapter_entries entry
      join seasons s on s.id = entry.season_id
      join season_players p on p.season_id = entry.season_id and p.profile_id = entry.profile_id
      left join season_promotion_claims claim
        on claim.season_id = entry.season_id and claim.profile_id = entry.profile_id and claim.chapter = entry.chapter
     where entry.season_id = ${seasonId} and entry.profile_id = ${profileId}
       and p.is_active and s.route_version = ${LARGE_SEASON_ROUTE.version} and s.status = 'active'
       and claim.chapter is null
     order by entry.chapter
  `;
  return entries.flatMap(({ chapter }) => {
    const offer = promotion(chapter);
    return offer ? [{ ...offer, seasonId }] : [];
  });
}

/** The server receives the selected reward, never its contents. */
export async function claimRacerPack(tx: TransactionSql, seasonId: string, profileId: string, chapter: number) {
  const offer = promotion(chapter);
  if (!offer) throw new AppError('CHAPTER_NOT_OPEN');

  const [entry] = await tx<{ chapter: number }[]>`
    select e.chapter
      from season_chapter_entries e
      join seasons s on s.id = e.season_id
      join season_players p on p.season_id = e.season_id and p.profile_id = e.profile_id
     where e.season_id = ${seasonId} and e.profile_id = ${profileId} and e.chapter = ${chapter}
       and s.route_version = ${LARGE_SEASON_ROUTE.version} and s.status = 'active' and p.is_active
     for update of p
  `;
  if (!entry) throw new AppError('NOT_FOUND', 'Событие повышения не найдено.');

  const reservation = await lockPromotionRewardReservation(tx, seasonId, profileId, chapter);
  if (reservation.claimReward) {
    if (reservation.claimReward !== 'racer_pack') throw new AppError('CONFLICT', 'Награда за это повышение уже выбрана.');
    return { alreadyClaimed: true };
  }
  // New Triumph Chest path owns reservation/completion when a chest exists.
  assertPromotionReservationForLegacy(reservation);

  await tx`
    insert into season_promotion_claims (season_id, profile_id, chapter, reward, rules_version)
    values (${seasonId}, ${profileId}, ${chapter}, 'racer_pack', ${PROMOTION_REWARD_RULES.version})
  `;
  const grants = (Object.keys(DICE_SIDES) as DiceTier[]).flatMap((tier) =>
    Array.from({ length: offer.dice[tier] ?? 0 }, () => ({
      season_id: seasonId,
      profile_id: profileId,
      tier,
      sides: DICE_SIDES[tier],
      source: 'event',
    })),
  );
  await tx`insert into dice ${tx(grants)}`;
  await tx`
    insert into activity_log (season_id, profile_id, kind, message)
    values (${seasonId}, ${profileId}, 'reward', 'Получен набор гонщика за повышение дивизиона.')
  `;
  return { alreadyClaimed: false };
}
