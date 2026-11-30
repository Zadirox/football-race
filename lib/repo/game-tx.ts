/**
 * Транзакционные помощники игры.
 *
 * Живут отдельно от server actions (`lib/actions/game.ts`), потому что из
 * модуля с `'use server'` нельзя экспортировать ничего, кроме действий.
 * Этими же функциями пользуется cron авто-закрытия ожиданий
 * (`lib/repo/pending.ts`), поэтому поведение одно и то же.
 *
 * Правило: никакой логики правил здесь нет — только блокировки строк,
 * запись позиции/эффектов и лог. Математика — в `lib/game/*`.
 */

import type { TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { mechanic } from '@/lib/game/catalog';
import { landingPosition } from '@/lib/game/dice';
import {
  LAST_CELL,
  addEffect,
  moveBy,
  resolveCell,
  type ActiveEffect,
  type CellChoice,
  type EffectCode,
  type PlayerState,
  type SideEffect,
} from '@/lib/game/engine';
import { keptEffects } from '@/lib/game/roll';
import { serverEnv } from '@/lib/env';
import { getActiveNationalPack, grantNationalPack } from '@/lib/repo/cards';
import { recordAchievementProgressSafe, syncReliableAchievementMetricsForProfile } from '@/lib/repo/achievements';
import type { ActivityView } from '@/lib/types';

export { LAST_CELL };

export const EFFECT_CODES: readonly EffectCode[] = ['tribuny', 'gazon', 'shieldki', 'yellow_card', 'tactics'];

export type PlayerContext = {
  seasonId: string;
  profileId: string;
  nickname: string;
  position: number;
  effects: ActiveEffect[];
};

/** Блокирует строку игрока в сезоне и собирает состояние для движка. */
export async function lockPlayer(tx: TransactionSql, seasonId: string, profileId: string): Promise<PlayerContext> {
  const [row] = await tx<{ position: number; nickname: string }[]>`
    select sp.position, p.nickname
      from season_players sp
      join profiles p on p.id = sp.profile_id
     where sp.season_id = ${seasonId}
       and sp.profile_id = ${profileId}
       and sp.is_active
       for update of sp
  `;

  if (!row) throw new AppError('PLAYER_NOT_IN_SEASON');

  const effectRows = await tx<{ code: string; charges: number | string }[]>`
    select code, charges
      from active_effects
     where season_id = ${seasonId}
       and profile_id = ${profileId}
       and charges > 0
       and (expires_at is null or expires_at > now())
  `;

  const effects: ActiveEffect[] = effectRows
    .filter((effect) => EFFECT_CODES.includes(effect.code as EffectCode))
    .map((effect) => ({ code: effect.code as EffectCode, charges: Number(effect.charges) }));

  return {
    seasonId,
    profileId,
    nickname: row.nickname,
    position: Number(row.position),
    effects,
  };
}

/** Участие в сезоне без блокировки позиции — для ответов на вопросы. */
export async function ensureParticipant(tx: TransactionSql, seasonId: string, profileId: string): Promise<void> {
  const [row] = await tx<{ one: number }[]>`
    select 1 as one
      from season_players
     where season_id = ${seasonId}
       and profile_id = ${profileId}
       and is_active
     limit 1
  `;
  if (!row) throw new AppError('PLAYER_NOT_IN_SEASON');
}

/** Позиция + эффекты: единственное место, где состояние уходит в БД. */
export async function persistState(tx: TransactionSql, ctx: PlayerContext, state: PlayerState): Promise<void> {
  await tx`
    update season_players
       set position = ${state.position},
           finished_at = case
             when ${state.position} >= ${LAST_CELL} then coalesce(finished_at, now())
             else finished_at
           end
     where season_id = ${ctx.seasonId}
       and profile_id = ${ctx.profileId}
  `;

  await tx`delete from active_effects where season_id = ${ctx.seasonId} and profile_id = ${ctx.profileId}`;

  for (const effect of keptEffects(state)) {
    await tx`
      insert into active_effects (season_id, profile_id, code, charges)
      values (${ctx.seasonId}, ${ctx.profileId}, ${effect.code}, ${effect.charges})
    `;
  }
}

export function activityKind(code: string | null): ActivityView['kind'] {
  const polarity = mechanic(code)?.polarity;
  if (polarity === 'positive') return 'positive';
  if (polarity === 'negative' || polarity === 'trap') return 'negative';
  if (code) return 'neutral';
  return 'system';
}

export async function logActivity(
  tx: TransactionSql,
  seasonId: string,
  profileId: string | null,
  kind: ActivityView['kind'],
  message: string,
): Promise<void> {
  await tx`
    insert into activity_log (season_id, profile_id, kind, message)
    values (${seasonId}, ${profileId}, ${kind}, ${message})
  `;
}

export type MoveOutcome = {
  state: PlayerState;
  eventId: string | null;
  awaiting: CellChoice | null;
  log: string;
};

/**
 * Двигает игрока, разбирает событие клетки и заводит ожидание выбора.
 * Событие новой клетки после контратаки/отката не запускается: разбор один.
 */
export async function moveAndResolve(
  tx: TransactionSql,
  ctx: PlayerContext,
  state: PlayerState,
  steps: number,
  rollId: string | null,
): Promise<MoveOutcome> {
  const to = landingPosition(state.position, steps);
  const moved: PlayerState = { ...state, position: to, finished: to >= LAST_CELL };

  const [cell] = await tx<{ mechanic_code: string | null }[]>`
    select mechanic_code
      from cells
     where season_id = ${ctx.seasonId}
       and idx = ${to}
  `;
  const code = cell?.mechanic_code ?? null;
  let outcome = resolveCell(moved, code, ctx.nickname);

  if (outcome.awaiting === 'pack_choice' && !serverEnv().cardsEnabled) {
    outcome = {
      ...outcome,
      awaiting: null,
      log: `${ctx.nickname} попал на «Пак на выбор», но карточки отключены.`,
    };
  }

  if (code === '20') {
    const [opp] = await tx<Array<{ ok: boolean }>>`
      select true as ok
        from season_players
       where season_id = ${ctx.seasonId}
         and profile_id <> ${ctx.profileId}
         and is_active = true
         and finished_at is null
       limit 1
    `;
    if (!opp) {
      const baseState = { ...outcome.state, effects: outcome.state.effects.filter((e) => e.code !== 'cursed_boot') };
      const next = moveBy(baseState, 1);
      outcome = {
        ...outcome,
        state: next,
        delta: 1,
        log: `Проклятая бутса: подходящих соперников нет, ${ctx.nickname} получает +1 клетку.`,
      };
    }
  }

  await persistState(tx, ctx, outcome.state);
  await logActivity(tx, ctx.seasonId, ctx.profileId, activityKind(code), outcome.log);

  if (rollId) {
    await tx`
      update rolls
         set to_position = ${outcome.state.position},
             state = 'moved'
       where id = ${rollId}
    `;
  }

  const [event] = await tx<{ id: string }[]>`
    insert into cell_events (
      season_id, profile_id, roll_id, cell_idx, mechanic_code, state, payload, outcome, resolved_at
    ) values (
      ${ctx.seasonId},
      ${ctx.profileId},
      ${rollId},
      ${to},
      ${code},
      ${outcome.awaiting ? 'awaiting_choice' : 'resolved'},
      ${tx.json({ steps })},
      ${tx.json({
        log: outcome.log,
        delta: outcome.delta,
        preventedBy: outcome.preventedBy,
        absorbed: outcome.absorbed,
      })},
      ${outcome.awaiting ? null : new Date()}
    )
    returning id
  `;

  if (outcome.awaiting && event) {
    let pendingPayload: Record<string, unknown> = {};
    if (outcome.awaiting === 'last_minute') pendingPayload = { stage: 1, currentReward: 1 };
    if (outcome.awaiting === 'rematch' || outcome.awaiting === 'simulation' || outcome.awaiting === 'gentleman') {
      pendingPayload = { phase: 'pick_partner', initiatorId: ctx.profileId, waiting: false };
    }
    if (outcome.awaiting === 'training_base') {
      pendingPayload = { round: 1, hits: 0, shots: [], done: false };
    }
    if (outcome.awaiting === 'guess_player') {
      // pick a random riddle server-side; answer kept in payload but stripped by mapper
      const riddles = [
        { id: 'gp1', clues: ['Нападающий', 'Аргентина', 'Барселона', 'Интер Майами'], answer: 'Месси', acceptedAnswers: ['месси', 'lionel messi', 'leo messi'] },
        { id: 'gp2', clues: ['Нападающий', 'Португалия', 'Реал Мадрид', 'Аль-Наср'], answer: 'Роналду', acceptedAnswers: ['роналду', 'cristiano ronaldo', 'cr7'] },
        { id: 'gp3', clues: ['Нападающий', 'Франция', 'ПСЖ', 'Реал Мадрид'], answer: 'Мбаппе', acceptedAnswers: ['мбаппе', 'kylian mbappe', 'mbappe'] },
        { id: 'gp4', clues: ['Полузащитник', 'Бельгия', 'Челси', 'Манчестер Сити'], answer: 'Де Брёйне', acceptedAnswers: ['де брейне', 'де брёйне', 'kevin de bruyne', 'de bruyne'] },
        { id: 'gp5', clues: ['Нападающий', 'Норвегия', 'Боруссия Дортмунд', 'Манчестер Сити'], answer: 'Холанд', acceptedAnswers: ['холанд', 'erling haaland', 'haaland'] },
      ];
      const pick = riddles[Math.floor(Math.random() * riddles.length)]!;
      pendingPayload = { phase: 'clues', riddleId: pick.id, clues: pick.clues, revealed: 1, answer: pick.answer, acceptedAnswers: pick.acceptedAnswers, resolved: false };
    }
    if (outcome.awaiting === 'fan_sector') {
      pendingPayload = { phase: 'task', waiting: false, task: 'Сделай футбольный пост/клич/афишу для сообщества и отправь на проверку администратору.', submitted: false };
    }
    if (outcome.awaiting === 'coach_contract') {
      pendingPayload = { phase: 'sign', waiting: false };
    }
    await tx`
      insert into pending_actions (season_id, profile_id, event_id, kind, payload, required_profile_id)
      values (${ctx.seasonId}, ${ctx.profileId}, ${event.id}, ${outcome.awaiting}, ${tx.json(pendingPayload as any)}, ${ctx.profileId})
    `;
  }

  let finalState = outcome.state;
  let finalLog = outcome.log;
  if (outcome.sideEffects?.length) {
    for (const effect of outcome.sideEffects) {
      if (effect.kind === 'buff_all') {
        const targets = await tx<Array<{ profile_id: string }>>`
          select profile_id from season_players
           where season_id = ${ctx.seasonId}
             and is_active = true
             and profile_id <> ${ctx.profileId}
             and finished_at is null
        `;
        for (const t of targets) {
          await tx`delete from active_effects where season_id = ${ctx.seasonId} and profile_id = ${t.profile_id} and code = ${effect.effectCode}`;
          await tx`insert into active_effects (season_id, profile_id, code, charges) values (${ctx.seasonId}, ${t.profile_id}, ${effect.effectCode}, ${effect.charges})`;
        }
      } else if (effect.kind === 'move_all_others') {
        await tx`
          update season_players
             set position = greatest(${effect.minPosition ?? 1}, least(${LAST_CELL}, position + ${effect.delta})),
                 finished_at = case
                   when greatest(${effect.minPosition ?? 1}, least(${LAST_CELL}, position + ${effect.delta})) >= ${LAST_CELL}
                     and finished_at is null then now()
                   else finished_at
                 end
           where season_id = ${ctx.seasonId}
             and is_active = true
             and profile_id <> ${ctx.profileId}
             and finished_at is null
        `;
      } else if (effect.kind === 'move_nearest_ahead') {
        const [target] = await tx<Array<{ profile_id: string; position: number; nickname: string }>>`
          select sp.profile_id, sp.position, p.nickname
            from season_players sp
            join profiles p on p.id = sp.profile_id
           where sp.season_id = ${ctx.seasonId}
             and sp.is_active = true
             and sp.profile_id <> ${ctx.profileId}
             and sp.finished_at is null
             and sp.position > ${finalState.position}
           order by sp.position asc, sp.joined_at asc
           limit 1
        `;
        if (target) {
          const newPos = Math.max(1, Math.min(LAST_CELL, target.position + effect.delta));
          await tx`
            update season_players
               set position = ${newPos},
                   finished_at = case when ${newPos} >= ${LAST_CELL} and finished_at is null then now() else finished_at end
             where season_id = ${ctx.seasonId}
               and profile_id = ${target.profile_id}
          `;
          await logActivity(tx, ctx.seasonId, target.profile_id, 'negative', `Подножка от ${ctx.nickname}: ${target.nickname} откатывается на ${Math.abs(effect.delta)} клетки.`);
          finalLog = `Подножка: ${target.nickname} впереди откатывается на ${Math.abs(effect.delta)} клетки.`;
        } else {
          const next = moveBy(finalState, effect.fallbackSelfDelta);
          finalState = next;
          await persistState(tx, ctx, next);
          finalLog = `Подножка: впереди никого нет, ${ctx.nickname} получает +${effect.fallbackSelfDelta} клетку.`;
        }
      } else if (effect.kind === 'move_target' && effect.targetProfileId) {
        const [target] = await tx<Array<{ profile_id: string; position: number; nickname: string }>>`
          select sp.profile_id, sp.position, p.nickname
            from season_players sp
            join profiles p on p.id = sp.profile_id
           where sp.season_id = ${ctx.seasonId}
             and sp.profile_id = ${effect.targetProfileId}
             and sp.is_active = true
             and sp.finished_at is null
           limit 1
        `;
        if (target) {
          const newPos = Math.max(1, Math.min(LAST_CELL, target.position + effect.delta));
          await tx`
            update season_players
               set position = ${newPos},
                   finished_at = case when ${newPos} >= ${LAST_CELL} and finished_at is null then now() else finished_at end
             where season_id = ${ctx.seasonId}
               and profile_id = ${target.profile_id}
          `;
          await logActivity(tx, ctx.seasonId, target.profile_id, effect.delta < 0 ? 'negative' : 'positive', `${ctx.nickname} сдвинул ${target.nickname} на ${effect.delta > 0 ? '+' : ''}${effect.delta}.`);
        }
      } else if (effect.kind === 'random_chaos') {
        const candidates = await tx<Array<{ profile_id: string; position: number; nickname: string }>>`
          select sp.profile_id, sp.position, p.nickname
            from season_players sp
            join profiles p on p.id = sp.profile_id
           where sp.season_id = ${ctx.seasonId}
             and sp.is_active = true
             and sp.finished_at is null
        `;
        if (candidates.length >= 2) {
          const shuffled = [...candidates].sort(() => Math.random() - 0.5);
          const victim = shuffled[0]!;
          const lucky = shuffled.find((c) => c.profile_id !== victim.profile_id) ?? shuffled[1]!;
          for (const [t, delta, kind] of [[victim, effect.penalty, 'negative'] as const, [lucky, effect.bonus, 'positive'] as const]) {
            const newPos = Math.max(1, Math.min(LAST_CELL, t.position + delta));
            await tx`
              update season_players
                 set position = ${newPos},
                     finished_at = case when ${newPos} >= ${LAST_CELL} and finished_at is null then now() else finished_at end
               where season_id = ${ctx.seasonId}
                 and profile_id = ${t.profile_id}
            `;
            await logActivity(tx, ctx.seasonId, t.profile_id, kind, `Метеорит: ${t.nickname} ${delta > 0 ? '+' : ''}${delta} клетки.`);
            if (t.profile_id === ctx.profileId) {
              finalState = { ...finalState, position: newPos, finished: newPos >= LAST_CELL };
            }
          }
          finalLog = `Метеорит: ${victim.nickname} ${effect.penalty}, ${lucky.nickname} +${effect.bonus}.`;
        } else if (candidates.length === 1) {
          const t = candidates[0]!;
          const newPos = Math.max(1, Math.min(LAST_CELL, t.position + effect.penalty));
          await tx`
            update season_players set position = ${newPos},
              finished_at = case when ${newPos} >= ${LAST_CELL} and finished_at is null then now() else finished_at end
             where season_id = ${ctx.seasonId} and profile_id = ${t.profile_id}
          `;
          if (t.profile_id === ctx.profileId) finalState = { ...finalState, position: newPos, finished: newPos >= LAST_CELL };
          finalLog = `Метеорит: ${t.nickname} получает ${effect.penalty} клетки.`;
        }
}
    }
    if (event) {
      await tx`
        update cell_events
           set outcome = coalesce(outcome, '{}'::jsonb) || ${tx.json({ log: finalLog, sideEffects: outcome.sideEffects.length })}::jsonb
         where id = ${event.id}
      `;
    }
  }

  if (serverEnv().achievementsEnabled) {
    await recordAchievementProgressSafe(
      { profileId: ctx.profileId, seasonId: ctx.seasonId, metric: 'board_moves', value: 1 },
      tx as unknown as Parameters<typeof recordAchievementProgressSafe>[1],
    );
    if (finalState.position >= LAST_CELL) {
      await recordAchievementProgressSafe(
        { profileId: ctx.profileId, seasonId: ctx.seasonId, metric: 'season_finished', value: 1, absolute: true },
        tx as unknown as Parameters<typeof recordAchievementProgressSafe>[1],
      );
      try {
        await syncReliableAchievementMetricsForProfile(
          ctx.profileId,
          ctx.seasonId,
          tx as unknown as Parameters<typeof syncReliableAchievementMetricsForProfile>[2],
        );
      } catch (error) {
        console.warn('[achievements] season-finish sync failed', error);
      }
    }
    if (mechanic(code)?.polarity === 'trap') {
      await recordAchievementProgressSafe(
        { profileId: ctx.profileId, seasonId: ctx.seasonId, metric: 'risk_cells_landed', value: 1 },
        tx as unknown as Parameters<typeof recordAchievementProgressSafe>[1],
      );
    }
  }

  return { state: finalState, eventId: event?.id ?? null, awaiting: outcome.awaiting, log: finalLog };
}

export type PendingRow = {
  id: string;
  season_id: string;
  profile_id: string;
  event_id: string | null;
  kind: string;
  payload: Record<string, unknown>;
  expires_at: string | Date;
  resolved_at: string | Date | null;
};

type PendingDbRow = {
  id: string;
  season_id: string;
  profile_id: string;
  event_id: string | null;
  kind: string;
  payload: unknown;
  expires_at: string | Date;
  resolved_at: string | Date | null;
};

function toPendingRow(row: PendingDbRow): PendingRow {
  return {
    id: row.id,
    season_id: row.season_id,
    profile_id: row.profile_id,
    event_id: row.event_id,
    kind: row.kind,
    payload: (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Record<string, unknown>,
    expires_at: row.expires_at,
    resolved_at: row.resolved_at,
  };
}

/** Открытое ожидание решения этого игрока, заблокированное на время транзакции. */
export async function lockPending(tx: TransactionSql, pendingId: string, profileId: string): Promise<PendingRow> {
  const [row] = await tx<PendingDbRow[]>`
    select id, season_id, profile_id, event_id, kind, payload, expires_at, resolved_at
      from pending_actions
     where id = ${pendingId}
       and profile_id = ${profileId}
       for update
  `;

  if (!row || row.resolved_at !== null) throw new AppError('EVENT_NOT_CHOOSABLE');
  if (new Date(row.expires_at).getTime() <= Date.now()) throw new AppError('EVENT_NOT_CHOOSABLE');

  return toPendingRow(row);
}

/**
 * Ожидание без проверки владельца и срока — для cron и админских действий,
 * где игрок уже не отвечает сам. Всё равно блокирует строку.
 */
export async function lockAnyPending(tx: TransactionSql, pendingId: string): Promise<PendingRow> {
  const [row] = await tx<PendingDbRow[]>`
    select id, season_id, profile_id, event_id, kind, payload, expires_at, resolved_at
      from pending_actions
     where id = ${pendingId}
       for update
  `;

  if (!row) throw new AppError('EVENT_NOT_CHOOSABLE');

  return toPendingRow(row);
}

/** Закрывает ожидание и связанное событие. */
export async function closePending(
  tx: TransactionSql,
  pending: PendingRow,
  outcome: Record<string, string | number | boolean | null>,
): Promise<void> {
  await tx`
    update pending_actions set resolved_at = now() where id = ${pending.id}
  `;

  if (pending.event_id) {
    await tx`
      update cell_events
         set state = 'resolved',
             resolved_at = now(),
             outcome = coalesce(outcome, '{}'::jsonb) || ${tx.json(outcome)}::jsonb
       where id = ${pending.event_id}
    `;
  }
}

export function requirePendingKind(pending: PendingRow, kind: string): void {
  if (pending.kind !== kind) throw new AppError('EVENT_NOT_CHOOSABLE');
}
