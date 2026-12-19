import type { TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { LARGE_SEASON_ROUTE, planSeasonAdvance, type SeasonAdvance } from '@/lib/game/season-route';

type MoveOwner = { seasonId: string; profileId: string };

/**
 * Persists the movement part of a server-created roll on the large-season route.
 * The caller resolves the landing cell in the same transaction. The function is
 * private to the server and is not exposed as a Server Action.
 */
export async function settleLargeSeasonRoll(
  tx: TransactionSql,
  { seasonId, profileId }: MoveOwner,
  rollId: string,
) {
  const [player] = await tx<{ position: number }[]>`
    select sp.position
      from season_players sp
      join seasons s on s.id = sp.season_id
     where sp.season_id = ${seasonId}
       and sp.profile_id = ${profileId}
       and sp.is_active
       and s.route_version = ${LARGE_SEASON_ROUTE.version}
     for update of sp
  `;
  if (!player) throw new AppError('PLAYER_NOT_IN_SEASON');

  const [roll] = await tx<{ from_position: number; value: number | null; state: 'pending_move' | 'moved' }[]>`
    select from_position, value, state
      from rolls
     where id = ${rollId}
       and season_id = ${seasonId}
       and profile_id = ${profileId}
     for update
  `;
  if (!roll) throw new AppError('NOT_FOUND');
  if (roll.state === 'moved') return null;
  if (roll.from_position !== player.position || roll.value === null || roll.value < 1) {
    throw new AppError('CONFLICT');
  }

  const here = planSeasonAdvance(player.position, 0);
  if (here.waitingForChapter !== null) {
    throw new AppError('CHAPTER_NOT_OPEN');
  }
  if (here.finished) throw new AppError('PLAYER_FINISHED');

  const [hold] = await tx<{ retained_steps: number }[]>`
    select retained_steps from season_route_holds
     where season_id = ${seasonId} and profile_id = ${profileId}
  `;
  const move = planSeasonAdvance(player.position, roll.value + (hold?.retained_steps ?? 0));

  await persistLargeSeasonPosition(tx, { seasonId, profileId }, move);
  if (hold && move.waitingForChapter === null) {
    await tx`delete from season_route_holds where season_id = ${seasonId} and profile_id = ${profileId}`;
  }

  await tx`
    update rolls set to_position = ${move.position}, state = 'moved'
     where id = ${rollId}
  `;
  return move;
}

/** Writes a calculated move while the caller owns the player lock. */
export async function persistLargeSeasonPosition(tx: TransactionSql, { seasonId, profileId }: MoveOwner, move: SeasonAdvance): Promise<void> {
  await tx`
    update season_players
       set position = ${move.position},
           finished_at = case when ${move.finished} then coalesce(finished_at, now()) else finished_at end
     where season_id = ${seasonId} and profile_id = ${profileId}
  `;

  if (move.waitingForChapter !== null && move.unusedSteps > 0) {
    await tx`
      insert into season_route_holds (season_id, profile_id, next_chapter, retained_steps)
      values (${seasonId}, ${profileId}, ${move.waitingForChapter}, ${move.unusedSteps})
      on conflict (season_id, profile_id) do update
        set next_chapter = excluded.next_chapter, retained_steps = excluded.retained_steps
    `;
  }

  for (const chapter of move.enteredChapters) {
    await tx`
      insert into season_chapter_entries (season_id, profile_id, chapter)
      values (${seasonId}, ${profileId}, ${chapter})
      on conflict (season_id, profile_id, chapter) do nothing
    `;
  }
}
