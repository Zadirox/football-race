import 'server-only';

import type { TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { ensurePromotionChestAvailable } from '@/lib/repo/triumph-chests';

type NoticeKey = { seasonId: string; profileId: string; chapter: number; leaseToken: string };

/** Lock order is the existing promotion right, then the presentation row. */
export async function reservePromotionNotice(tx: TransactionSql, key: NoticeKey) {
  // Register (or retrieve) the normal unspent right so that "Позже" really
  // leaves an available chest in Collection, also for older chapter entries.
  const chest = await ensurePromotionChestAvailable(tx, key);
  if (chest.opened_at || chest.status !== 'available') return 'seen' as const;
  const [reservation] = await tx<{ lease_token: string }[]>`
    insert into public.season_promotion_notices (season_id, profile_id, chapter, lease_token, lease_until)
    values (${key.seasonId}, ${key.profileId}, ${key.chapter}, ${key.leaseToken}, statement_timestamp() + interval '12 seconds')
    on conflict (season_id, profile_id, chapter) do update
      set lease_token = excluded.lease_token, lease_until = excluded.lease_until
      where season_promotion_notices.shown_at is null
        and (season_promotion_notices.lease_until <= statement_timestamp()
          or season_promotion_notices.lease_token = excluded.lease_token)
    returning lease_token
  `;
  if (reservation) return 'show' as const;
  const [notice] = await tx<{ shown_at: Date | null }[]>`
    select shown_at from public.season_promotion_notices
     where season_id = ${key.seasonId} and profile_id = ${key.profileId} and chapter = ${key.chapter}
  `;
  return notice?.shown_at ? 'seen' as const : 'wait' as const;
}

export async function markPromotionNoticeShown(tx: TransactionSql, key: NoticeKey) {
  const [row] = await tx<{ shown_at: Date }[]>`
    update public.season_promotion_notices
      set shown_at = coalesce(shown_at, statement_timestamp())
    where season_id = ${key.seasonId} and profile_id = ${key.profileId} and chapter = ${key.chapter}
      and lease_token = ${key.leaseToken}
    returning shown_at
  `;
  if (!row) throw new AppError('CONFLICT', 'Показ этого приглашения уже перехватила другая вкладка.');
}
