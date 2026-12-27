'use server';

import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { actOnGrinchAttempt, beginGrinchAttempt } from '@/lib/repo/trials/grinch-attempt';
import { actOnMagicCoreAttempt, beginMagicCoreAttempt, readMagicCoreChanceStatus } from '@/lib/repo/trials/magic-attempt';
import type { actOnMagicAttempt, beginMagicAttempt, voidInterruptedMagicDemoAttempt } from '@/lib/repo/trials/magic-attempt';
import { actOnSnowmanAttempt, beginSnowmanAttempt } from '@/lib/repo/trials/snowman-attempt';
import { actOnChimneyAttempt, beginChimneyAttempt } from '@/lib/repo/trials/chimney-santa-attempt';
import { actOnFanAttempt, beginFanAttempt } from '@/lib/repo/trials/fan-attempt';
import { actOnManholeUltraAttempt, beginManholeUltraAttempt } from '@/lib/repo/trials/manhole-ultra-attempt';
import { actOnGiftAttempt, beginGiftAttempt } from '@/lib/repo/trials/gift-attempt';
import { actOnPassengerAttempt, beginPassengerAttempt } from '@/lib/repo/trials/passenger-attempt';
import { discoverWinterTrial } from '@/lib/repo/trials/discovery';
import { readTrialCooldown } from '@/lib/repo/trials/cooldown';
import { WINTER_TRIAL_IDS } from '@/lib/game/winter-trials';
import { readWinterTrialProgress } from '@/lib/repo/winter-trial-progress-read';
import { reconcileWinterTrialProgress } from '@/lib/repo/winter-trial-progress';

const grinchInput = z.object({
  attemptId: z.uuid(),
  answer: z.object({ index: z.number().int().min(0).max(2), value: z.string().min(1).max(80) }).strict().optional(),
}).strict();

async function requireTrialPlayer() {
  const env = serverEnv();
  if (!env.databaseUrl || !env.winterTrialsEnabled) throw new AppError('CHAPTER_NOT_OPEN');
  const viewer = await getViewer();
  if (!viewer) throw new AppError('AUTH_REQUIRED');
  if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
  return viewer.profileId;
}

const trialIdSchema = z.enum(['grinch', 'snowman', 'gift', 'fan', 'passenger', 'magic', 'chimneySanta', 'manholeUltra']);

export async function trialCooldownAction(input: unknown) {
  try {
    const player = await requireTrialPlayer();
    const id = trialIdSchema.parse(input);
    return { ok: true as const, cooldown: await readTrialCooldown(db(), player, id) };
  } catch {
    return { ok: false as const };
  }
}

const discoveryInput = z.object({ trialId: z.enum([...WINTER_TRIAL_IDS]) }).strict();

export async function discoverWinterTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = discoveryInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const data = await db().begin((tx) => discoverWinterTrial(tx, profileId, parsed.data.trialId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] discovery failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function beginGrinchTrialAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin((tx) => beginGrinchAttempt(tx, profileId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function answerGrinchTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = grinchInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { attemptId, answer } = parsed.data;
    const action = answer ? { type: 'answer' as const, ...answer } : undefined;
    const data = await db().begin((tx) => actOnGrinchAttempt(tx, profileId, attemptId, action));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] answer failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

// ART-11: old deployed tabs and cached client bundles may still call these
// Server Actions. Keep their return contract for migration, but never execute
// obsolete gameplay or the old interruption/void path.
type LegacyMagicActionResult<T> = ReturnType<AppError['toJSON']> | { ok: true; data: T };
function obsoleteMagicClient() {
  return new AppError('CONFLICT', 'Испытание обновилось. Перезагрузи страницу — старый прогресс сохранён.').toJSON();
}

export async function beginMagicTrialAction(): Promise<LegacyMagicActionResult<Awaited<ReturnType<typeof beginMagicAttempt>>>> {
  return obsoleteMagicClient();
}

export async function playMagicTrialAction(_input: unknown): Promise<LegacyMagicActionResult<Awaited<ReturnType<typeof actOnMagicAttempt>>>> {
  return obsoleteMagicClient();
}

export async function voidMagicInterruptedDemoAction(_input: unknown): Promise<LegacyMagicActionResult<Awaited<ReturnType<typeof voidInterruptedMagicDemoAttempt>>>> {
  return obsoleteMagicClient();
}

const magicCoreSlot = z.number().int().min(0).max(64);
const magicCoreInput = z.object({
  attemptId: z.uuid(),
  action: z.discriminatedUnion('type', [
    z.object({ slot: magicCoreSlot, type: z.literal('hit'), ring: z.number().int().min(0).max(2) }).strict(),
    z.object({ slot: magicCoreSlot, type: z.literal('parry') }).strict(),
  ]).optional(),
}).strict();

// Per-process admission cap shields the DB pool against burst spam. Persistent
// game correctness still relies on the database lock + per-slot resolution.
const magicCoreInFlight = new Map<string, number>();
async function admittedMagicCoreRequest<T>(profileId: string, operation: () => Promise<T>): Promise<T> {
  const count = magicCoreInFlight.get(profileId) ?? 0;
  if (count >= 8) throw new AppError('CONFLICT_RETRY', 'Слишком много одновременных запросов. Попробуй ещё раз.');
  magicCoreInFlight.set(profileId, count + 1);
  try { return await operation(); }
  finally {
    const remaining = (magicCoreInFlight.get(profileId) ?? 1) - 1;
    if (remaining > 0) magicCoreInFlight.set(profileId, remaining);
    else magicCoreInFlight.delete(profileId);
  }
}

export async function beginMagicCoreTrialAction() {
  const received = performance.now();
  try {
    const profileId = await requireTrialPlayer();
    const data = await admittedMagicCoreRequest(profileId, () => db().begin((tx) => beginMagicCoreAttempt(tx, profileId)));
    return { ok: true as const, data: { ...data, processingMs: Math.max(0, Math.round(performance.now()-received)) } };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin Magic Core failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function playMagicCoreTrialAction(input: unknown) {
  const received = performance.now();
  try {
    const parsed = magicCoreInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const profileId = await requireTrialPlayer();
    const { attemptId, action } = parsed.data;
    const data = await admittedMagicCoreRequest(profileId, () => db().begin((tx) => actOnMagicCoreAttempt(tx, profileId, attemptId, action, received)));
    return { ok: true as const, data: { ...data, processingMs: Math.max(0, Math.round(performance.now()-received)) } };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] Magic Core action failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function getMagicCoreChanceStatusAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await admittedMagicCoreRequest(profileId, () => db().begin((tx) => readMagicCoreChanceStatus(tx, profileId)));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] Magic Core status failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

const trialSequence = z.number().int().min(0).max(10_000);
const snowmanInput = z.object({
  attemptId: z.uuid(),
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('hit'), id: z.number().int().min(0).max(200) }).strict(),
    z.object({ type: z.literal('intercept'), id: z.number().int().min(0).max(200) }).strict(),
  ]).optional(),
}).strict();

export async function beginSnowmanTrialAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin((tx) => beginSnowmanAttempt(tx, profileId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin Snowman failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function playSnowmanTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = snowmanInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { attemptId, action } = parsed.data;
    const data = await db().begin((tx) => actOnSnowmanAttempt(tx, profileId, attemptId, action));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] Snowman action failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

const chimneyPiece = z.number().int().min(0).max(13);
const chimneyInput = z.object({
  attemptId: z.uuid(),
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('move'), piece: chimneyPiece, delta: z.number().int().min(-4).max(4), sequence: trialSequence }).strict(),
    z.object({ type: z.literal('select'), piece: chimneyPiece, sequence: trialSequence }).strict(),
    z.object({ type: z.literal('undo'), sequence: trialSequence }).strict(),
  ]).optional(),
}).strict();

export async function beginChimneyTrialAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin((tx) => beginChimneyAttempt(tx, profileId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin Chimney Santa failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function playChimneyTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = chimneyInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { attemptId, action } = parsed.data;
    const data = await db().begin((tx) => actOnChimneyAttempt(tx, profileId, attemptId, action));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] Chimney Santa action failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

const footballAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pick'), round: z.number().int().min(0).max(20), id: z.string().min(1).max(120) }).strict(),
  z.object({ type: z.literal('order'), round: z.number().int().min(0).max(20), id: z.string().min(1).max(120) }).strict(),
  z.object({ type: z.literal('undo'), round: z.number().int().min(0).max(20) }).strict(),
  z.object({ type: z.literal('pair'), round: z.number().int().min(0).max(20), row: z.number().int().min(0).max(10), id: z.string().min(1).max(120) }).strict(),
  z.object({ type: z.literal('submit'), round: z.number().int().min(0).max(20) }).strict(),
]);

const footballInput = z.object({ attemptId: z.uuid(), action: footballAction.optional() }).strict();

export async function beginFanTrialAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin((tx) => beginFanAttempt(tx, profileId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin Fan failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function playFanTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = footballInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { attemptId, action } = parsed.data;
    const data = await db().begin((tx) => actOnFanAttempt(tx, profileId, attemptId, action as never));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] Fan action failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function beginManholeUltraTrialAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin((tx) => beginManholeUltraAttempt(tx, profileId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin ManholeUltra failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function playManholeUltraTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = footballInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { attemptId, action } = parsed.data;
    const data = await db().begin((tx) => actOnManholeUltraAttempt(tx, profileId, attemptId, action as never));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] ManholeUltra action failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

const giftInput = z.object({
  attemptId: z.uuid(),
  action: z.object({ type: z.literal('claw-drop'), x: z.number().finite().min(-10).max(10), z: z.number().finite().min(-10).max(10) }).strict().optional(),
}).strict();

export async function beginGiftTrialAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin((tx) => beginGiftAttempt(tx, profileId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin Gift failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function playGiftTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = giftInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { attemptId, action } = parsed.data;
    const data = await db().begin((tx) => actOnGiftAttempt(tx, profileId, attemptId, action as never));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] Gift action failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

const passengerInput = z.object({
  attemptId: z.uuid(),
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('place'), item: z.number().int().min(0).max(100000), to: z.union([z.number().int().min(0).max(100000), z.literal('defect'), z.literal('return')]) }).strict(),
    z.object({ type: z.literal('ship'), order: z.number().int().min(0).max(100000) }).strict(),
  ]).optional(),
}).strict();

export async function beginPassengerTrialAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin((tx) => beginPassengerAttempt(tx, profileId));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] begin Passenger failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function playPassengerTrialAction(input: unknown) {
  try {
    const profileId = await requireTrialPlayer();
    const parsed = passengerInput.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { attemptId, action } = parsed.data;
    const data = await db().begin((tx) => actOnPassengerAttempt(tx, profileId, attemptId, action as never));
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] Passenger action failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function getMyWinterTrialProgressAction() {
  try {
    const profileId = await requireTrialPlayer();
    const data = await db().begin(async (tx) => {
      const first = await readWinterTrialProgress(tx, profileId);
      // HOTFIX 047.8: self-heal missed 8/8 Santa reward (047.6 atomic path skipped foundation award).
      if (first.allCompleted && (first.finalReward.santaGift.status === 'pending' || (!first.finalReward.santaGift.grantedAt && first.finalReward.santaGift.earned))) {
        await reconcileWinterTrialProgress(tx, profileId);
        return readWinterTrialProgress(tx, profileId);
      }
      return first;
    });
    return { ok: true as const, data };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-trials] progress read failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}
