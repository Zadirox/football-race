import type { Sql, TransactionSql } from 'postgres';
import { serverEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { addEffect, hasEffect, moveBy, spendCharge, type PlayerState } from '@/lib/game/engine';
import { applyRollModifiers, rollValue, type DiceTier } from '@/lib/game/dice';
import { WINTER_CHAPTER } from '@/lib/game/season-route';
import { TACTICAL_ITEM_IDS, type TacticalItem } from '@/lib/game/tactical-inventory';
import { applyTacticalPendingDelivery } from '@/lib/repo/triumph-chests';
import { lockPlayer, logActivity, moveAndResolve, persistState, playerState, shiftPlayerPosition, type PlayerContext } from '@/lib/repo/game-tx';

export type TacticalActionKind = 'manual_use' | 'auto_shield' | 'second_chance_keep' | 'second_chance_reroll' | 'second_chance_timeout';

type Tx = TransactionSql;

type SeasonRouteRow = { route_version: string | null; status: string };
type TacticalSettingsRow = { tactical_auto_shield: boolean };

export function tacticalFeatureEnabled(): boolean {
  return serverEnv().winterTacticalsEnabled;
}

export function assertTacticalsEnabled(): void {
  if (!tacticalFeatureEnabled()) throw new AppError('FORBIDDEN', 'Тактические предметы пока недоступны.');
}

export async function getSeasonRoute(tx: Tx, seasonId: string): Promise<SeasonRouteRow> {
  const [s] = await tx<SeasonRouteRow[]>`select to_jsonb(s)->>'route_version' as route_version, status from public.seasons s where s.id=${seasonId} limit 1`;
  if (!s) throw new AppError('NOT_FOUND', 'Сезон не найден.');
  return s;
}

export async function getTacticalSettings(sql: Sql, seasonId: string, profileId: string): Promise<{ autoShieldEnabled: boolean }> {
  const [row] = await sql<TacticalSettingsRow[]>`select coalesce(tactical_auto_shield, true) as tactical_auto_shield from public.season_players where season_id=${seasonId} and profile_id=${profileId} limit 1`;
  return { autoShieldEnabled: row?.tactical_auto_shield ?? true };
}

export async function setAutoShieldEnabled(sql: Sql, args: { seasonId: string; profileId: string; enabled: boolean }): Promise<{ autoShieldEnabled: boolean }> {
  assertTacticalsEnabled();
  const rows = await sql<TacticalSettingsRow[]>`
    update public.season_players
       set tactical_auto_shield = ${args.enabled}
     where season_id=${args.seasonId} and profile_id=${args.profileId}
    returning tactical_auto_shield
  `;
  if (!rows[0]) throw new AppError('PLAYER_NOT_IN_SEASON');
  return { autoShieldEnabled: rows[0].tactical_auto_shield ?? args.enabled };
}

export async function ensureTacticalSettings(tx: Tx, seasonId: string, profileId: string): Promise<{ autoShieldEnabled: boolean }> {
  const [row] = await tx<TacticalSettingsRow[]>`select coalesce(tactical_auto_shield, true) as tactical_auto_shield from public.season_players where season_id=${seasonId} and profile_id=${profileId} for update`;
  if (!row) throw new AppError('PLAYER_NOT_IN_SEASON');
  return { autoShieldEnabled: row.tactical_auto_shield ?? true };
}

async function getManualLimitState(tx: Tx, seasonId: string, profileId: string, now: Date) {
  const rows = await tx<{ created_at: Date }[]>`
    select created_at from public.season_tactical_actions
     where season_id=${seasonId} and profile_id=${profileId} and status='applied'
       and action_kind in ('manual_use','second_chance_reroll')
     order by created_at desc
     limit 10
     for update
  `;
  const last = rows[0]?.created_at ? new Date(rows[0].created_at) : null;
  const windowStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const inWindow = rows.filter((r) => new Date(r.created_at).getTime() >= windowStart.getTime()).length;
  return { lastManualUseAt: last, manualUsesIn24h: inWindow };
}

export async function lastCompletedRollAt(tx: Tx, seasonId: string, profileId: string): Promise<Date | null> {
  const [row] = await tx<{ at: Date }[]>`
    select created_at as at
      from public.rolls
     where season_id=${seasonId} and profile_id=${profileId} and state = 'moved'
     order by created_at desc
     limit 1
  `;
  return row?.at ? new Date(row.at) : null;
}

async function assertNoOpenSecondChance(tx: Tx, seasonId: string, profileId: string, ignorePendingId?: string | null) {
  const [row] = await tx<{ id: string }[]>`
    select id from public.pending_actions
     where season_id=${seasonId} and profile_id=${profileId} and kind='second_chance' and resolved_at is null
       and (${ignorePendingId ?? null}::uuid is null or id <> ${ignorePendingId ?? null}::uuid)
     limit 1 for update
  `;
  if (row) throw new AppError('PENDING_ACTION_BLOCKS_ROLL', 'Заверши текущий бросок: выбери, использовать ли «Второй шанс».');
}

async function assertManualLimits(tx: Tx, args: { seasonId: string; profileId: string; now: Date; lastCompletedRollAt: Date | null; consumeRollInterval: boolean; ignorePendingId?: string | null }) {
  const lim = await getManualLimitState(tx, args.seasonId, args.profileId, args.now);
  if (lim.manualUsesIn24h >= 2) throw new AppError('FORBIDDEN', 'Лимит: не больше двух ручных применений тактики за 24 часа.');
  if (args.consumeRollInterval) {
    // An unresolved second-chance window means the current roll is not completed yet.
    await assertNoOpenSecondChance(tx, args.seasonId, args.profileId, args.ignorePendingId ?? null);
    if (lim.lastManualUseAt && args.lastCompletedRollAt && lim.lastManualUseAt.getTime() >= args.lastCompletedRollAt.getTime()) {
      throw new AppError('FORBIDDEN', 'Между двумя применениями тактики нужно завершить хотя бы один бросок.');
    }
    if (lim.lastManualUseAt && !args.lastCompletedRollAt) {
      throw new AppError('FORBIDDEN', 'Чтобы снова применить тактику, сначала заверши бросок.');
    }
  }
  return lim;
}

async function getInventoryRows(tx: Tx, seasonId: string, profileId: string) {
  return await tx<{ slot: number; item: TacticalItem; copy: number }[]>`
    select slot, item, copy from public.season_tactical_items
     where season_id=${seasonId} and profile_id=${profileId}
     order by slot
     for update
  `;
}

export async function consumeTacticalItem(tx: Tx, args: { seasonId: string; profileId: string; item: TacticalItem; now: Date }) {
  const rows = await getInventoryRows(tx, args.seasonId, args.profileId);
  const row = rows.find((r) => r.item === args.item);
  if (!row) throw new AppError('NOT_FOUND', 'У вас нет этого предмета.');
  await tx`delete from public.season_tactical_items where season_id=${args.seasonId} and profile_id=${args.profileId} and slot=${row.slot}`;
  await applyTacticalPendingDelivery(tx, { seasonId: args.seasonId, profileId: args.profileId, now: args.now, limit: 10 });
  return row;
}

export async function logTacticalAction(tx: Tx, args: {
  seasonId: string; profileId: string; targetProfileId?: string | null; item: TacticalItem;
  actionKind: TacticalActionKind; status: 'applied'|'rejected'|'expired'; sourcePendingId?: string | null;
  rollId?: string | null; idempotencyKey?: string | null; details?: Record<string, unknown>; createdAt?: Date;
}) {
  const createdAt = (args.createdAt ?? new Date()).toISOString();
  const rows = await tx<{ id: string }[]>`
    insert into public.season_tactical_actions
      (season_id, profile_id, target_profile_id, item, action_kind, status, source_pending_id, roll_id, idempotency_key, details, created_at)
    values (${args.seasonId}, ${args.profileId}, ${args.targetProfileId ?? null}, ${args.item}, ${args.actionKind}, ${args.status}, ${args.sourcePendingId ?? null}, ${args.rollId ?? null}, ${args.idempotencyKey ?? null}, ${tx.json((args.details ?? {}) as any)}, ${createdAt}::timestamptz)
    on conflict (season_id, profile_id, idempotency_key) where idempotency_key is not null do nothing
    returning id
  `;
  const actionId = rows[0]?.id ?? null;
  // Stage 04.5 / A3: holiday_week task "tactics_2" counts only successful spends.
  // Atomic in same tx: no silent loss after successful action (env/config guard is inside recordTaskEvent).
  if (actionId && args.status === 'applied' && ['manual_use', 'auto_shield', 'second_chance_reroll'].includes(args.actionKind)) {
    const { recordTaskEvent } = await import('@/lib/repo/new-year-2027');
    await recordTaskEvent(tx, {
      profileId: args.profileId,
      taskKey: 'tactics_2',
      eventKey: `tactical_action:${actionId}`,
      occurredAt: new Date(createdAt),
      payload: { item: args.item, actionKind: args.actionKind, seasonId: args.seasonId },
    });
  }
  return actionId;
}

export async function notifyTactical(tx: Tx, args: { seasonId: string; profileId: string; actorProfileId?: string | null; item: TacticalItem; kind: string; message: string; payload?: Record<string, unknown> }) {
  await tx`
    insert into public.season_tactical_notifications (season_id, profile_id, actor_profile_id, item, kind, message, payload)
    values (${args.seasonId}, ${args.profileId}, ${args.actorProfileId ?? null}, ${args.item}, ${args.kind}, ${args.message}, ${tx.json((args.payload ?? {}) as any)})
  `;
}

function assertItem(item: string): TacticalItem {
  if ((TACTICAL_ITEM_IDS as string[]).includes(item)) return item as TacticalItem;
  throw new AppError('INVALID_INPUT', 'Неизвестный предмет.');
}

function isFrozen(state: PlayerState): boolean {
  return hasEffect(state, 'freeze');
}

async function assertActiveSeason(tx: Tx, seasonId: string) {
  const season = await getSeasonRoute(tx, seasonId);
  if (season.status !== 'active') throw new AppError('FORBIDDEN', 'Сезон не активен.');
  return season;
}

async function assertActorPlayable(ctx: PlayerContext) {
  if (ctx.largeSeason && ctx.position >= WINTER_CHAPTER.lastCell) throw new AppError('CHAPTER_NOT_OPEN');
  if (!ctx.largeSeason && ctx.position >= 80) throw new AppError('PLAYER_FINISHED');
}

export async function applyCleanse(tx: Tx, args: { seasonId: string; profileId: string; effectCode: string; now: Date; idempotencyKey: string }) {
  assertTacticalsEnabled();
  const item: TacticalItem = 'cleanse';
  await assertActiveSeason(tx, args.seasonId);
  const ctx = await lockPlayer(tx, args.seasonId, args.profileId);
  const state = playerState(ctx);
  const frozen = isFrozen(state);
  if (!frozen) await assertActorPlayable(ctx);
  const lastRollAt = await lastCompletedRollAt(tx, args.seasonId, args.profileId);
  await assertManualLimits(tx, { seasonId: args.seasonId, profileId: args.profileId, now: args.now, lastCompletedRollAt: lastRollAt, consumeRollInterval: true });
  const removable = new Set(['gazon','yellow_card','press_trap','dirty_time','broken_boot','tribune_panic','cursed_boot','trip_penalty','freeze']);
  if (!removable.has(args.effectCode)) throw new AppError('INVALID_INPUT', 'Этот эффект нельзя снять Очищением.');
  if (!hasEffect(state, args.effectCode as any)) throw new AppError('INVALID_INPUT', 'У вас нет этого эффекта.');
  if (frozen && args.effectCode !== 'freeze') throw new AppError('FORBIDDEN', 'Во время Заморозки можно снять только саму Заморозку.');

  const existing = await tx<{ id: string; details: any }[]>`select id, details from public.season_tactical_actions where season_id=${args.seasonId} and profile_id=${args.profileId} and idempotency_key=${args.idempotencyKey} limit 1`;
  if (existing[0]) return { ok: true as const, reused: true, actionId: existing[0].id, removed: String(existing[0].details?.effectCode ?? args.effectCode) };

  await consumeTacticalItem(tx, { seasonId: args.seasonId, profileId: args.profileId, item, now: args.now });
  let removedOne = false;
  const cleanedEffects = [] as typeof state.effects;
  for (const e of state.effects) {
    if (!removedOne && e.code === args.effectCode) { removedOne = true; continue; }
    cleanedEffects.push(e);
  }
  const cleaned = { ...state, effects: cleanedEffects };
  await persistState(tx, ctx, cleaned);
  const actionId = await logTacticalAction(tx, { seasonId: args.seasonId, profileId: args.profileId, item, actionKind: 'manual_use', status: 'applied', idempotencyKey: args.idempotencyKey, details: { effectCode: args.effectCode }, createdAt: args.now });
  await logActivity(tx, args.seasonId, args.profileId, 'positive', `${ctx.nickname} применил «Очищение» и снял негативный эффект.`);
  await notifyTactical(tx, { seasonId: args.seasonId, profileId: args.profileId, actorProfileId: args.profileId, item, kind: 'cleanse_self', message: 'Очищение применено: выбранный негативный эффект снят.', payload: { effectCode: args.effectCode } });
  return { ok: true as const, reused: false, actionId, removed: args.effectCode };
}

export async function applyTrip(tx: Tx, args: { seasonId: string; profileId: string; targetProfileId: string; now: Date; idempotencyKey: string }) {
  assertTacticalsEnabled();
  const item: TacticalItem = 'trip';
  await assertActiveSeason(tx, args.seasonId);
  if (args.targetProfileId === args.profileId) throw new AppError('INVALID_INPUT', 'Нельзя применить Подножку на себя.');
  const ctx = await lockPlayer(tx, args.seasonId, args.profileId);
  const state = playerState(ctx);
  if (isFrozen(state)) throw new AppError('FORBIDDEN', 'Вы заморожены. Сейчас доступно только Очищение Заморозки.');
  await assertActorPlayable(ctx);
  const lastRollAt = await lastCompletedRollAt(tx, args.seasonId, args.profileId);
  await assertManualLimits(tx, { seasonId: args.seasonId, profileId: args.profileId, now: args.now, lastCompletedRollAt: lastRollAt, consumeRollInterval: true });

  const existing = await tx<{ id: string; details: any }[]>`select id, details from public.season_tactical_actions where season_id=${args.seasonId} and profile_id=${args.profileId} and idempotency_key=${args.idempotencyKey} limit 1`;
  if (existing[0]) return { ok: true as const, reused: true, actionId: existing[0].id };

  const lockedTarget = await lockPlayer(tx, args.seasonId, args.targetProfileId);
  const targetState = playerState(lockedTarget);
  if (hasEffect(targetState, 'trip_penalty')) throw new AppError('INVALID_INPUT', 'На цель уже действует Подножка.');
  const [imm] = await tx<{ immune_until: Date }[]>`select immune_until from public.season_tactical_immunities where season_id=${args.seasonId} and profile_id=${args.targetProfileId} limit 1`;
  if (imm && new Date(imm.immune_until).getTime() > args.now.getTime()) {
    throw new AppError('FORBIDDEN', 'У цели сейчас иммунитет к Подножке.');
  }

  await consumeTacticalItem(tx, { seasonId: args.seasonId, profileId: args.profileId, item, now: args.now });
  const nextTarget = addEffect(targetState, 'trip_penalty', 1);
  await persistState(tx, lockedTarget, nextTarget);
  const actionId = await logTacticalAction(tx, { seasonId: args.seasonId, profileId: args.profileId, targetProfileId: args.targetProfileId, item, actionKind: 'manual_use', status: 'applied', idempotencyKey: args.idempotencyKey, details: { targetProfileId: args.targetProfileId }, createdAt: args.now });
  const immuneUntil = new Date(args.now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  await tx`
    insert into public.season_tactical_immunities (season_id, profile_id, immune_until, source_action_id, updated_at)
    values (${args.seasonId}, ${args.targetProfileId}, ${immuneUntil}::timestamptz, ${actionId}, now())
    on conflict (season_id, profile_id) do update
      set immune_until = excluded.immune_until, source_action_id = excluded.source_action_id, updated_at = now()
  `;
  await logActivity(tx, args.seasonId, args.profileId, 'neutral', `${ctx.nickname} применил «Подножку» против ${lockedTarget.nickname}.`);
  await notifyTactical(tx, { seasonId: args.seasonId, profileId: args.profileId, actorProfileId: args.profileId, item, kind: 'trip_used', message: `Вы применили «Подножку» к игроку ${lockedTarget.nickname}.`, payload: { targetProfileId: args.targetProfileId } });
  await notifyTactical(tx, { seasonId: args.seasonId, profileId: args.targetProfileId, actorProfileId: args.profileId, item, kind: 'trip_hit', message: `${ctx.nickname} применил к вам «Подножку»: следующий бросок будет на 1 меньше.`, payload: { actorProfileId: args.profileId } });
  return { ok: true as const, reused: false, actionId, targetProfileId: args.targetProfileId, immuneUntil };
}



export type SecondChancePayload = {
  rollId: string;
  tier: DiceTier;
  base: number;
  value: number;
  from: number;
  cursedBoot: boolean;
  mods: { tribuny:boolean; gazon:boolean; secondBreath:boolean; pressTrap:boolean; brokenBoot:boolean; tribunePanic:boolean; dirtyTime:boolean; cursedBoot:boolean; tripPenalty:boolean };
  stateAfterMods: { position: number; effects: { code: string; charges: number }[]; finished: boolean; largeSeason?: true; retainedSteps?: number };
  offeredAt: string;
  deadlineAt: string;
};

export async function createSecondChancePending(tx: Tx, args: {
  seasonId: string; profileId: string; rollId: string; tier: DiceTier; base: number; value: number; from: number; now: Date; stateAfterMods: PlayerState; mods: any; cursedBoot: boolean;
}) {
  const deadline = new Date(args.now.getTime() + 10_000);
  const payload: SecondChancePayload = {
    rollId: args.rollId,
    tier: args.tier,
    base: args.base,
    value: args.value,
    from: args.from,
    cursedBoot: args.cursedBoot,
    mods: args.mods,
    stateAfterMods: args.stateAfterMods as any,
    offeredAt: args.now.toISOString(),
    deadlineAt: deadline.toISOString(),
  };
  const rows = await tx<{ id: string }[]>`
    insert into public.pending_actions (season_id, profile_id, kind, payload, expires_at)
    values (${args.seasonId}, ${args.profileId}, 'second_chance', ${tx.json(payload as any)}, ${deadline.toISOString()}::timestamptz)
    returning id
  `;
  return { id: rows[0]?.id ?? null, deadlineAt: deadline.toISOString(), payload };
}

async function loadRollForPending(tx: Tx, rollId: string) {
  const [roll] = await tx<{ id: string; value: number | string; state: string }[]>`select id, value, state from rolls where id=${rollId} for update`;
  return roll ?? null;
}

function normalizeMods(mods: any) {
  return {
    tribuny: !!mods?.tribuny,
    gazon: !!mods?.gazon,
    secondBreath: !!mods?.secondBreath,
    pressTrap: !!mods?.pressTrap,
    brokenBoot: !!mods?.brokenBoot,
    tribunePanic: !!mods?.tribunePanic,
    dirtyTime: !!mods?.dirtyTime,
    cursedBoot: !!mods?.cursedBoot,
    tripPenalty: !!mods?.tripPenalty,
  };
}

function normalizeState(raw: any): PlayerState {
  return {
    position: Number(raw?.position ?? 1),
    effects: Array.isArray(raw?.effects) ? raw.effects.map((e: any) => ({ code: e.code, charges: Number(e.charges ?? 1) })) : [],
    finished: !!raw?.finished,
    ...(raw?.largeSeason ? { largeSeason: true as const } : {}),
    ...(raw?.retainedSteps != null ? { retainedSteps: Number(raw.retainedSteps) } : {}),
  } as PlayerState;
}

export async function resolveSecondChance(tx: Tx, args: {
  pending: { id: string; season_id: string; profile_id: string; payload: Record<string, unknown>; event_id: string | null; expires_at: string | Date; resolved_at: string | Date | null };
  ctx: PlayerContext;
  choice: 'keep' | 'reroll';
  now: Date;
  source: 'manual' | 'timeout';
}) {
  // Allow resolving an already-created pending even if flag was turned off later,
  // to avoid stranding players/rolls. New applications remain gated elsewhere.
  const payload = args.pending.payload as any;
  if (args.pending.resolved_at) {
    return { stale: true as const, ok: true as const, finalBase: payload.finalBase ?? payload.base, finalValue: payload.finalValue ?? payload.value, usedReroll: payload.choice === 'reroll' };
  }

  const expiresAt = new Date(args.pending.expires_at).getTime();
  const expired = expiresAt <= args.now.getTime();
  const choice = (expired || args.source === 'timeout') ? 'keep' : args.choice;

  const stateAfterMods = payload.stateAfterMods as { position: number; finished: boolean; retainedSteps: number; effects: any[] } | undefined;
  if (!stateAfterMods) throw new AppError('INVALID_INPUT', 'Не удалось восстановить состояние предыдущего броска.');

  const st: PlayerState = {
    position: Number(stateAfterMods.position ?? payload.from ?? args.ctx.position),
    finished: Boolean(stateAfterMods.finished),
    // Use the authoritative season route, including for previously stored pending rolls.
    ...(args.ctx.largeSeason ? { largeSeason: true as const } : {}),
    retainedSteps: Number(stateAfterMods.retainedSteps ?? 0),
    effects: Array.isArray(stateAfterMods.effects) ? (stateAfterMods.effects as any) : [],
  };

  let finalBase = Number(payload.base);
  let finalValue = Number(payload.value);

  if (choice === 'reroll') {
    const rows = await getInventoryRows(tx, args.pending.season_id, args.pending.profile_id);
    const has = rows.find((r) => r.item === 'second-chance');
    if (!has) throw new AppError('NOT_FOUND', 'В инвентаре нет предмета «Второй шанс».');
    // Manual reroll counts as manual tactical use (interval + 24h cap).
    const lastRollAt = await lastCompletedRollAt(tx, args.pending.season_id, args.pending.profile_id);
    await assertManualLimits(tx, { seasonId: args.pending.season_id, profileId: args.pending.profile_id, now: args.now, lastCompletedRollAt: lastRollAt, consumeRollInterval: true, ignorePendingId: args.pending.id });
    // Consume item only on actual reroll.
    await tx`delete from public.season_tactical_items where season_id=${args.pending.season_id} and profile_id=${args.pending.profile_id} and slot=${has.slot}`;
    await applyTacticalPendingDelivery(tx, { seasonId: args.pending.season_id, profileId: args.pending.profile_id, now: args.now, limit: 10 });

    // Fresh server result, same tier. Modifiers were already applied once and charges consumed in stateAfterMods.
    // Re-apply modifier values once to the new base (no second charge consumption).
    const newBase = rollValue(String(payload.tier) as DiceTier, Math.random);
    const mods = (payload.mods && typeof payload.mods === 'object' ? payload.mods : {}) as Record<string, unknown>;
    let v = newBase;
    if (mods.tribuny) v += 1;
    if (mods.secondBreath) v += 2;
    if (mods.gazon) v -= 1;
    if (mods.brokenBoot) v -= 1;
    if (mods.tribunePanic) v -= 1;
    if (mods.tripPenalty) v -= 1;
    if (mods.pressTrap) v -= 2;
    if (mods.dirtyTime && v >= 4) v = 3;
    finalBase = newBase;
    finalValue = Math.max(1, v);

    const ctx2: PlayerContext = { ...args.ctx, position: st.position, effects: st.effects };
    const resolved = await moveAndResolve(tx, ctx2, st, finalValue, String(payload.rollId));
    await tx`update public.rolls set base_value=${finalBase}, value=${finalValue}, to_position=${resolved.state.position}, state='moved' where id=${String(payload.rollId)}`;
    await tx`
      update public.pending_actions
         set resolved_at=${args.now.toISOString()}::timestamptz,
             payload = payload || ${tx.json({ choice: 'reroll', finalBase, finalValue, resolvedAt: args.now.toISOString(), usedReroll: true, source: args.source } as any)}::jsonb
       where id=${args.pending.id}
    `;
    const actionId = await logTacticalAction(tx, { seasonId: args.pending.season_id, profileId: args.pending.profile_id, item: 'second-chance', actionKind: 'second_chance_reroll', status: 'applied', sourcePendingId: args.pending.id, rollId: String(payload.rollId), idempotencyKey: `second_chance:${args.pending.id}:reroll`, details: { fromBase: payload.base, fromValue: payload.value, toBase: finalBase, toValue: finalValue }, createdAt: args.now });
    await logActivity(tx, args.pending.season_id, args.pending.profile_id, 'positive', `${args.ctx.nickname} использует «Второй шанс»: ${payload.value} → ${finalValue}.`);
    await notifyTactical(tx, { seasonId: args.pending.season_id, profileId: args.pending.profile_id, actorProfileId: args.pending.profile_id, item: 'second-chance', kind: 'second_chance_reroll', message: `«Второй шанс»: бросок повторён (${payload.value} → ${finalValue}).`, payload: { pendingId: args.pending.id, from: payload.value, to: finalValue } });
    return { stale: false as const, ok: true as const, actionId, finalBase, finalValue, finalTo: resolved.state.position, eventText: resolved.log, usedReroll: true };
  }

  // keep / timeout: apply original result, do not consume item
  const ctx2: PlayerContext = { ...args.ctx, position: st.position, effects: st.effects };
  const resolved = await moveAndResolve(tx, ctx2, st, finalValue, String(payload.rollId));
  await tx`update public.rolls set to_position=${resolved.state.position}, state='moved' where id=${String(payload.rollId)}`;
  await tx`
    update public.pending_actions
       set resolved_at=${args.now.toISOString()}::timestamptz,
           payload = payload || ${tx.json({ choice: 'keep', finalBase, finalValue, resolvedAt: args.now.toISOString(), usedReroll: false, source: args.source, timedOut: expired || args.source === 'timeout' } as any)}::jsonb
     where id=${args.pending.id}
  `;
  const actionKind = args.source === 'timeout' ? 'second_chance_timeout' : 'second_chance_keep';
  const actionId = await logTacticalAction(tx, { seasonId: args.pending.season_id, profileId: args.pending.profile_id, item: 'second-chance', actionKind, status: 'applied', sourcePendingId: args.pending.id, rollId: String(payload.rollId), idempotencyKey: `second_chance:${args.pending.id}:${actionKind}`, details: { base: finalBase, value: finalValue, timedOut: expired || args.source === 'timeout' }, createdAt: args.now });
  await logActivity(tx, args.pending.season_id, args.pending.profile_id, 'neutral', args.source === 'timeout' ? `${args.ctx.nickname}: время на выбор истекло, сохранён исходный результат ${finalValue}.` : `${args.ctx.nickname} сохраняет результат ${finalValue}.`);
  return { stale: false as const, ok: true as const, actionId, finalBase, finalValue, finalTo: resolved.state.position, eventText: resolved.log, usedReroll: false };
}

export async function getTacticalStatus(sql: Sql, args: { seasonId: string; profileId: string; now: Date }) {
  const settings = await getTacticalSettings(sql, args.seasonId, args.profileId);
  const lastRoll = await sql<{ at: Date }[]>`
    select created_at as at from public.rolls
     where season_id=${args.seasonId} and profile_id=${args.profileId} and state = 'moved'
     order by created_at desc limit 1`;
  const lastRollAt = lastRoll[0]?.at ? new Date(lastRoll[0].at) : null;
  const uses = await sql<{ created_at: Date; action_kind: string }[]>`
    select created_at, action_kind from public.season_tactical_actions
     where season_id=${args.seasonId} and profile_id=${args.profileId} and status='applied'
       and action_kind in ('manual_use','second_chance_reroll')
     order by created_at desc limit 20`;
  const windowStart = new Date(args.now.getTime() - 24*60*60*1000);
  const usedIn24h = uses.filter((u) => new Date(u.created_at).getTime() >= windowStart.getTime()).length;
  const lastManual = uses[0]?.created_at ? new Date(uses[0].created_at) : null;
  const rollIntervalBlocked = !!(lastManual && (lastRollAt ? lastManual.getTime() >= lastRollAt.getTime() : true));
  return {
    autoShieldEnabled: settings.autoShieldEnabled,
    manualUsesIn24h: usedIn24h,
    manualLimitRemaining: Math.max(0, 2 - usedIn24h),
    lastManualUseAt: lastManual?.toISOString() ?? null,
    lastCompletedRollAt: lastRollAt?.toISOString() ?? null,
    rollIntervalBlocked,
    canUseManualNow: usedIn24h < 2 && !rollIntervalBlocked,
  };
}

export async function getTacticalStateForSnapshot(sql: Sql, args: { seasonId: string; profileId: string; now: Date }) {
  const status = await getTacticalStatus(sql, args);
  const notifications = await sql<Array<{ id: string; item: string; kind: string; message: string; created_at: Date; seen_at: Date | null }>>`
    select id, item, kind, message, created_at, seen_at
      from public.season_tactical_notifications
     where season_id=${args.seasonId} and profile_id=${args.profileId}
     order by created_at desc limit 20`;
  const history = await sql<Array<{ id: string; profile_id: string; item: string; action_kind: string; status: string; created_at: Date; target_profile_id: string | null; details: unknown }>>`
    select id, profile_id, item, action_kind, status, created_at, target_profile_id, details
      from public.season_tactical_actions
     where season_id=${args.seasonId} and (profile_id=${args.profileId} or target_profile_id=${args.profileId})
     order by created_at desc limit 30`;
  const statsRows = await sql<Array<{ item: string; count: number | string }>>`
    select item, count(*)::int as count
      from public.season_tactical_actions
     where season_id=${args.seasonId} and profile_id=${args.profileId} and status='applied'
       and (action_kind in ('manual_use','auto_shield','second_chance_reroll'))
     group by item`;
  const appliedCounts: Record<string, number> = {};
  for (const r of statsRows) appliedCounts[String(r.item)] = Number(r.count);
  return {
    ...status,
    notifications: notifications.map((n) => ({ id: n.id, item: String(n.item), kind: String(n.kind), message: n.message, createdAt: new Date(n.created_at).toISOString(), seenAt: n.seen_at ? new Date(n.seen_at).toISOString() : null })),
    history: history.map((h) => ({ id: h.id, profileId: h.profile_id, item: String(h.item), actionKind: String(h.action_kind), status: String(h.status), createdAt: new Date(h.created_at).toISOString(), targetProfileId: h.target_profile_id, details: (h.details && typeof h.details === 'object' ? h.details : {}) as Record<string, unknown> })),
    appliedCounts,
  };
}
