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
import { DICE_SIDES, DICE_TIER_LABEL, landingPosition, type DiceTier } from '@/lib/game/dice';
import { LARGE_SEASON_ROUTE, planSeasonAdvance, WINTER_CHAPTER } from '@/lib/game/season-route';
import { persistLargeSeasonPosition } from '@/lib/repo/season-progression';
import { winterBoard } from '@/lib/repo/winter-board';
import { leaderHuntSteps, luxuryTaxDiceTier, WINTER_EVENT_RULES } from '@/lib/game/winter-event-rules';
import {
  LAST_CELL,
  makePlayer,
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

export const EFFECT_CODES: readonly EffectCode[] = ['tribuny', 'gazon', 'shieldki', 'yellow_card', 'tactics', 'trip_penalty', 'freeze'];

const LARGE_SEASON_EFFECT_CODES = new Set([
  'press_trap', 'dirty_time', 'broken_boot', 'tribune_panic', 'second_breath', 'cursed_boot', 'trip_penalty', 'freeze',
]);

export type PlayerContext = {
  seasonId: string;
  profileId: string;
  nickname: string;
  position: number;
  effects: ActiveEffect[];
  largeSeason: boolean;
};

export function playerState(ctx: PlayerContext, effects = ctx.effects): PlayerState {
  return makePlayer(ctx.position, effects, ctx.largeSeason);
}

/** Блокирует строку игрока в сезоне и собирает состояние для движка. */
export async function lockPlayer(tx: TransactionSql, seasonId: string, profileId: string): Promise<PlayerContext> {
  const [row] = await tx<{ position: number; nickname: string; route_version: string | null }[]>`
    select sp.position, p.nickname, to_jsonb(s)->>'route_version' as route_version
      from season_players sp
      join profiles p on p.id = sp.profile_id
      join seasons s on s.id = sp.season_id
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
    .filter((effect) => EFFECT_CODES.includes(effect.code as EffectCode) ||
      (row.route_version === LARGE_SEASON_ROUTE.version && LARGE_SEASON_EFFECT_CODES.has(effect.code)))
    .map((effect) => ({ code: effect.code as EffectCode, charges: Number(effect.charges) }));

  return {
    seasonId,
    profileId,
    nickname: row.nickname,
    position: Number(row.position),
    effects,
    largeSeason: row.route_version === LARGE_SEASON_ROUTE.version,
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
  if (ctx.largeSeason) {
    const move = planSeasonAdvance(ctx.position, Math.max(0, state.position - ctx.position));
    await persistLargeSeasonPosition(tx, ctx, { ...move, position: state.position, unusedSteps: state.retainedSteps ?? 0 });
  } else await tx`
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

/** Applies an event's displacement to an affected player without replacing their effects. */
async function maybeAutoShieldBackward(tx: TransactionSql, seasonId: string, profileId: string, actualDelta: number, now = new Date()): Promise<boolean> {
  if (!serverEnv().winterTacticalsEnabled) return false;
  if (actualDelta >= 0) return false;
  const [settings] = await tx<{ tactical_auto_shield: boolean }[]>`select coalesce(tactical_auto_shield,true) as tactical_auto_shield from public.season_players where season_id=${seasonId} and profile_id=${profileId} for update`;
  if (settings?.tactical_auto_shield === false) return false;
  const shield = await tx<{ slot: number }[]>`select slot from public.season_tactical_items where season_id=${seasonId} and profile_id=${profileId} and item='shield' order by slot limit 1 for update`;
  if (!shield[0]) return false;
  await tx`delete from public.season_tactical_items where season_id=${seasonId} and profile_id=${profileId} and slot=${shield[0].slot}`;
  const { applyTacticalPendingDelivery } = await import('@/lib/repo/triumph-chests');
  await applyTacticalPendingDelivery(tx, { seasonId, profileId, now, limit: 10 });
  await tx`insert into public.season_tactical_actions (season_id, profile_id, item, action_kind, status, details, created_at) values (${seasonId}, ${profileId}, 'shield', 'auto_shield', 'applied', ${tx.json({ reason: 'forced_backward_move', delta: actualDelta } as any)}, ${now.toISOString()}::timestamptz)`;
  await tx`insert into public.season_tactical_notifications (season_id, profile_id, actor_profile_id, item, kind, message, payload, created_at) values (${seasonId}, ${profileId}, ${profileId}, 'shield', 'auto_shield', 'Щит остановил вынужденный ход назад.', ${tx.json({ delta: actualDelta } as any)}, ${now.toISOString()}::timestamptz)`;
  await logActivity(tx, seasonId, profileId, 'positive', `Щит сработал: ход назад отменён.`);
  return true;
}

export async function shiftPlayerPosition(
  tx: TransactionSql,
  ctx: PlayerContext,
  target: { profile_id: string; position: number },
  delta: number,
  minimum = 1,
): Promise<number> {
  if (ctx.largeSeason) {
    const [row] = await tx<{ position: number }[]>`
      select position from season_players
       where season_id = ${ctx.seasonId} and profile_id = ${target.profile_id} and is_active
       for update
    `;
    if (!row) throw new AppError('PLAYER_NOT_IN_SEASON');
    const beforeState = makePlayer(row.position, [], true);
    const afterState = moveBy(beforeState, Math.max(minimum - row.position, delta));
    const actualDelta = afterState.position - row.position;
    if (delta < 0 && actualDelta < 0) {
      const blocked = await maybeAutoShieldBackward(tx, ctx.seasonId, target.profile_id, actualDelta);
      if (blocked) return row.position;
    }
    const move = planSeasonAdvance(row.position, Math.max(0, afterState.position - row.position));
    await persistLargeSeasonPosition(tx, { seasonId: ctx.seasonId, profileId: target.profile_id }, {
      ...move,
      position: afterState.position,
      unusedSteps: afterState.retainedSteps ?? 0,
    });
    return afterState.position;
  }

  const before = target.position;
  const position = Math.max(minimum, Math.min(LAST_CELL, target.position + delta));
  const actualDelta = position - before;
  if (delta < 0 && actualDelta < 0) {
    const blocked = await maybeAutoShieldBackward(tx, ctx.seasonId, target.profile_id, actualDelta);
    if (blocked) return before;
  }
  await tx`
    update season_players
       set position = ${position},
           finished_at = case when ${position} >= ${LAST_CELL} then coalesce(finished_at, now()) else finished_at end
     where season_id = ${ctx.seasonId} and profile_id = ${target.profile_id}
  `;
  return position;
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
  const toLegacy = ctx.largeSeason ? null : landingPosition(state.position, steps);
  const moved = toLegacy === null
    ? moveBy(state, steps)
    : { ...state, position: toLegacy, finished: toLegacy >= LAST_CELL };
  const to = moved.position;

  // NY2027 steps_20: count only confirmed own-roll forward movement (actual cells), not nominal dice.
  // Atomic in same tx (A3: no silent loss after successful action). Function itself returns early when flag/window off.
  if (rollId) {
    const forwardSteps = Math.max(0, moved.position - state.position);
    if (forwardSteps > 0) {
      const { recordNewYearStepsProgress } = await import('@/lib/repo/new-year-2027');
      await recordNewYearStepsProgress(tx as any, {
        profileId: ctx.profileId,
        eventKey: `roll:${rollId}`,
        stepsForward: forwardSteps,
        occurredAt: new Date(),
        payload: { rollId, from: state.position, to: moved.position, requestedSteps: steps },
      });
    }
  }

  const winterCell = ctx.largeSeason && to >= WINTER_CHAPTER.firstCell
    ? winterBoard.cells[to - WINTER_CHAPTER.firstCell]
    : undefined;
  const [cell] = winterCell ? [] : await tx<{ mechanic_code: string | null }[]>`
    select mechanic_code
      from cells
     where season_id = ${ctx.seasonId}
       and idx = ${to}
  `;
  const winterCode = winterCell?.secret ? null : winterCell?.mechanicCode;
  const leaderHunt = winterCode === WINTER_EVENT_RULES.leaderHunt.code;
  const luxuryTax = winterCode === WINTER_EVENT_RULES.luxuryTax.code;
  const customWinterEvent = leaderHunt || luxuryTax;
  const code = winterCode && (Number(winterCode) <= 37 || customWinterEvent) ? winterCode : cell?.mechanic_code ?? null;
  let outcome = resolveCell(moved, customWinterEvent ? null : code, ctx.nickname);

  // Stage 04.4: tactical auto-shield cancels one actually-started forced backward movement (inventory item).
  if (serverEnv().winterTacticalsEnabled && outcome.delta < 0) {
    const [settings] = await tx<{ tactical_auto_shield: boolean }[]>`select coalesce(tactical_auto_shield,true) as tactical_auto_shield from public.season_players where season_id=${ctx.seasonId} and profile_id=${ctx.profileId} for update`;
    if (settings?.tactical_auto_shield !== false) {
      const shield = await tx<{ slot: number }[]>`select slot from public.season_tactical_items where season_id=${ctx.seasonId} and profile_id=${ctx.profileId} and item='shield' order by slot limit 1 for update`;
      if (shield[0]) {
        await tx`delete from public.season_tactical_items where season_id=${ctx.seasonId} and profile_id=${ctx.profileId} and slot=${shield[0].slot}`;
        const { applyTacticalPendingDelivery } = await import('@/lib/repo/triumph-chests');
        await applyTacticalPendingDelivery(tx, { seasonId: ctx.seasonId, profileId: ctx.profileId, now: new Date(), limit: 10 });
        const before = moved.position;
        const restoredFinished = ctx.largeSeason ? planSeasonAdvance(before, 0).finished : before >= LAST_CELL;
        outcome = { ...outcome, state: { ...outcome.state, position: before, finished: restoredFinished }, delta: 0, log: outcome.log + ' Щит остановил вынужденный ход назад.' };
        await tx`insert into public.season_tactical_actions (season_id, profile_id, item, action_kind, status, details, created_at) values (${ctx.seasonId}, ${ctx.profileId}, 'shield', 'auto_shield', 'applied', ${tx.json({ reason: 'backward_move', code, from: before } as any)}, now())`;
        await tx`insert into public.season_tactical_notifications (season_id, profile_id, actor_profile_id, item, kind, message, payload, created_at) values (${ctx.seasonId}, ${ctx.profileId}, ${ctx.profileId}, 'shield', 'auto_shield', 'Щит остановил вынужденный ход назад.', ${tx.json({ code, from: before } as any)}, now())`;
        await logActivity(tx, ctx.seasonId, ctx.profileId, 'positive', `Щит игрока ${ctx.nickname} отменил ход назад.`);
      }
    }
  }
  let winterActivity: ActivityView['kind'] | undefined;
  if (leaderHunt) {
    const [standings] = await tx<{ leader: number | null }[]>`
      select max(position) as leader from season_players
       where season_id = ${ctx.seasonId} and is_active
    `;
    const next = moveBy(moved, leaderHuntSteps((standings?.leader ?? to) - to));
    const delta = next.position - to;
    outcome = { ...outcome, code, state: next, delta, log: `Охота за лидером: ${ctx.nickname} проходит ещё ${delta} кл.` };
    winterActivity = 'positive';
  } else if (luxuryTax) {
    const [die] = await tx<{ id: string; tier: DiceTier }[]>`
      select id, tier from dice
       where season_id = ${ctx.seasonId} and profile_id = ${ctx.profileId}
         and consumed_at is null and tier <> 'wood'
       order by tier desc, granted_at, id
       limit 1 for update
    `;
    const lowerTier = die && luxuryTaxDiceTier(die.tier);
    if (lowerTier) {
      await tx`
        update dice set tier = ${lowerTier}, sides = ${DICE_SIDES[lowerTier]}
         where id = ${die.id}
      `;
      outcome = { ...outcome, code, log: `Налог на роскошь: игрок ${ctx.nickname} теряет уровень кубика (${DICE_TIER_LABEL[die.tier]} → ${DICE_TIER_LABEL[lowerTier]}).` };
      winterActivity = 'negative';
    } else {
      outcome = { ...outcome, code, log: `Налог на роскошь: у игрока ${ctx.nickname} нет кубика, уровень которого можно понизить.` };
      winterActivity = 'neutral';
    }
  } else if (winterCell?.kind === 'event' && !code) {
    outcome = { ...outcome, log: `${ctx.nickname} приземляется на зимнюю клетку ${to}.` };
  }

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
  await logActivity(tx, ctx.seasonId, ctx.profileId, winterActivity ?? activityKind(code), outcome.log);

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
        if (ctx.largeSeason) {
          const targets = await tx<Array<{ profile_id: string; position: number }>>`
            select profile_id, position from season_players
             where season_id = ${ctx.seasonId} and profile_id <> ${ctx.profileId}
               and is_active and finished_at is null
             order by profile_id
          `;
          for (const target of targets) await shiftPlayerPosition(tx, ctx, target, effect.delta, effect.minPosition);
          continue;
        }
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
          await shiftPlayerPosition(tx, ctx, target, effect.delta);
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
          await shiftPlayerPosition(tx, ctx, target, effect.delta);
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
            const newPos = await shiftPlayerPosition(tx, ctx, t, delta);
            await logActivity(tx, ctx.seasonId, t.profile_id, kind, `Метеорит: ${t.nickname} ${delta > 0 ? '+' : ''}${delta} клетки.`);
            if (t.profile_id === ctx.profileId) {
              finalState = { ...finalState, position: newPos, finished: !ctx.largeSeason && newPos >= LAST_CELL };
            }
          }
          finalLog = `Метеорит: ${victim.nickname} ${effect.penalty}, ${lucky.nickname} +${effect.bonus}.`;
        } else if (candidates.length === 1) {
          const t = candidates[0]!;
          const newPos = await shiftPlayerPosition(tx, ctx, t, effect.penalty);
          if (t.profile_id === ctx.profileId) finalState = { ...finalState, position: newPos, finished: !ctx.largeSeason && newPos >= LAST_CELL };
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

  if (rollId && finalState.position !== outcome.state.position) {
    await tx`update rolls set to_position = ${finalState.position} where id = ${rollId}`;
  }
  if (serverEnv().achievementsEnabled) {
    await recordAchievementProgressSafe(
      { profileId: ctx.profileId, seasonId: ctx.seasonId, metric: 'board_moves', value: 1 },
      tx as unknown as Parameters<typeof recordAchievementProgressSafe>[1],
    );
    if (finalState.finished) {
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
