/**
 * ART-11 — «Магическое ядро».
 * Единый детерминированный движок для сервера и бесплатной тренировки.
 * elapsedMs в боевой попытке поступает только от серверных часов БД.
 */
export const MAGIC_CORE_RULES_VERSION = 'magic-core/1.0.0';
export const MAGIC_CORE_MAX_PLAY_MS = 100_000;
export const MAGIC_CORE_MAX_ERRORS = 3;
export const MAGIC_CORE_ARM_WINDOW_MS = 650;

export type MagicCoreStage = 1 | 2 | 3 | 4;
export type MagicCoreEvent = 'ready' | 'hit' | 'perfect' | 'parry' | 'miss' | 'fake' | 'wrong' | 'overdrive' | 'phase';
export type MagicCoreAction = { slot: number; type: 'hit'; ring: number } | { slot: number; type: 'parry' };
export type MagicCoreRing = {
  index: number;
  degreesPerSecond: number;
  targetAngle: number;
  fakeAngle: number | null;
  startAngle: number;
  valid: boolean;
};
export type MagicCoreResult = { at: number; won: boolean; reason: string; score: string; perfect: boolean };
type Slot = {
  kind: 'hit' | 'parry';
  duration: number;
  hitOffset: number;
  toleranceMs: number;
  perfectMs: number;
  rings: MagicCoreRing[];
  targetRing: number;
};
export type MagicCoreState = {
  version: typeof MAGIC_CORE_RULES_VERSION;
  seed: string;
  stage: MagicCoreStage;
  slot: number;
  slotStart: number;
  slotResolved: boolean;
  beat: Slot;
  hits: number;
  errors: number;
  perfectStreak: number;
  overdriveRemaining: number;
  totalHits: number;
  totalPerfect: number;
  lastEvent: MagicCoreEvent;
  result: MagicCoreResult | null;
};
export type MagicCoreActiveView = {
  phase: 'core';
  playAt: number;
  deadlineAt: number;
  stage: MagicCoreStage;
  slot: number;
  slotStartAt: number;
  slotEndAt: number;
  hitAt: number;
  toleranceMs: number;
  perfectMs: number;
  kind: 'hit' | 'parry';
  rings: MagicCoreRing[];
  targetRing: number;
  hits: number;
  goal: number;
  errors: number;
  perfectStreak: number;
  overdrive: boolean;
  totalHits: number;
  totalPerfect: number;
  lastEvent: MagicCoreEvent;
  slotResolved: boolean;
};
export type MagicCoreView =
  | { phase: 'countdown'; playAt: number }
  | MagicCoreActiveView
  | { phase: 'done'; result: MagicCoreResult };

const config = {
  1: { goal: 5, rings: 1, duration: 3400, tolerance: 235, perfect: 72, speed: 102 },
  2: { goal: 5, rings: 2, duration: 3550, tolerance: 195, perfect: 62, speed: 145 },
  3: { goal: 5, rings: 3, duration: 3800, tolerance: 180, perfect: 60, speed: 184 },
  4: { goal: 3, rings: 3, duration: 3000, tolerance: 165, perfect: 54, speed: 226 },
} as const;

const mod360 = (value: number) => ((value % 360) + 360) % 360;

/** Положительный угол — по часовой стрелке, 0° — верх кольца. */
export function magicCoreRingAngle(ring: MagicCoreRing, millisecondsFromSlotStart: number) {
  return mod360(ring.startAngle + ring.degreesPerSecond * millisecondsFromSlotStart / 1000);
}

// Вариативность касается направления/поворота, но не сокращает допустимое окно.
function rng(seed: string) {
  let x = 2166136261;
  for (const c of seed) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSlot(state: Omit<MagicCoreState, 'beat'>): Slot {
  const { stage, hits, slot, seed, overdriveRemaining } = state;
  const cfg = config[stage];
  const random = rng(seed + ':' + stage + ':' + slot);
  // Парирование всегда встречается минимум дважды в фазе III — после первого и третьего попадания.
  const kind = stage === 3 && (hits === 1 || hits === 3) ? 'parry' : 'hit';
  const hitOffset = Math.round(cfg.duration * (0.62 + 0.045 * random()));
  const targetRing = Math.floor(random() * cfg.rings);
  const isOverdrive = overdriveRemaining > 0;
  const toleranceMs = cfg.tolerance + (isOverdrive ? 45 : 0) + (kind === 'parry' ? 45 : 0);
  const perfectMs = cfg.perfect + (isOverdrive ? 10 : 0);
  const direction = stage === 1 || slot % 2 === 0 ? 1 : -1;
  const rings = Array.from({ length: cfg.rings }, (_, index): MagicCoreRing => {
    const valid = targetRing === index;
    const sign = index % 2 ? -direction : direction;
    const degreesPerSecond = sign * Math.round((cfg.speed + hits * (stage === 1 ? 7 : 4) + index * 6) * (isOverdrive ? 0.72 : 1));
    const targetAngle = Math.round(random() * 359);
    return {
      index, valid, degreesPerSecond, targetAngle,
      startAngle: mod360(targetAngle - degreesPerSecond * hitOffset / 1000),
      // Ложная руна проходит указатель за 430–500 мс до истинной.
      // Она видна в активном окне, но никогда не совпадает с допустимым попаданием.
      fakeAngle: stage === 1 ? null : mod360(targetAngle - degreesPerSecond * (430 + Math.round(random() * 70)) / 1000),
    };
  });
  return { kind, duration: cfg.duration, hitOffset, toleranceMs, perfectMs, rings, targetRing };
}

export function createMagicCoreState(seed: string): MagicCoreState {
  const base: Omit<MagicCoreState, 'beat'> = {
    version: MAGIC_CORE_RULES_VERSION, seed, stage: 1, slot: 0, slotStart: 0,
    slotResolved: false, hits: 0, errors: 0, perfectStreak: 0, overdriveRemaining: 0,
    totalHits: 0, totalPerfect: 0, lastEvent: 'ready', result: null,
  };
  return { ...base, beat: makeSlot(base) };
}

function finish(state: MagicCoreState, at: number, won: boolean, reason: string) {
  state.result = {
    at, won, reason,
    score: `${state.totalHits} попаданий · ${state.totalPerfect} идеальных · ${state.errors} ошибок`,
    perfect: won && state.errors === 0,
  };
}

function mistake(state: MagicCoreState, at: number, event: 'miss' | 'fake' | 'wrong') {
  state.slotResolved = true;
  state.lastEvent = event;
  state.errors += 1;
  state.perfectStreak = 0;
  state.overdriveRemaining = 0;
  if (state.stage === 4) state.hits = 0;
  if (state.errors > MAGIC_CORE_MAX_ERRORS) finish(state, at, false, 'Ядро не выдержало четвёртой ошибки.');
}

function nextSlot(state: MagicCoreState) {
  state.slotStart += state.beat.duration;
  state.slot++;
  state.slotResolved = false;
  if (state.overdriveRemaining > 0) state.overdriveRemaining--;
  if (state.hits >= config[state.stage].goal && state.stage < 4) {
    state.stage = (state.stage + 1) as MagicCoreStage;
    state.hits = 0;
    state.lastEvent = 'phase';
  }
  state.beat = makeSlot(state);
}

// Сервер продвигает пропущенные интервалы по реальному времени. Клиент не может
// выбрать следующий слот, подменить время или повторно оплатить действие одного слота.
export function advanceMagicCoreState(state: MagicCoreState, elapsedMs: number, action?: MagicCoreAction): boolean {
  if (state.version !== MAGIC_CORE_RULES_VERSION || state.result || !Number.isFinite(elapsedMs) || elapsedMs < state.slotStart) return false;
  let changed = false;
  const now = Math.min(elapsedMs, MAGIC_CORE_MAX_PLAY_MS);
  for (let guard = 0; guard < 40 && !state.result; guard++) {
    // Не штрафуем пропуск, пока серверное окно ещё может принять действие.
    const expiry = state.slotStart + state.beat.hitOffset + state.beat.toleranceMs;
    if (!state.slotResolved && now > expiry) {
      mistake(state, expiry, 'miss');
      changed = true;
    }
    if (state.result || now < state.slotStart + state.beat.duration) break;
    nextSlot(state);
    changed = true;
  }
  if (state.result) return changed;
  if (now >= MAGIC_CORE_MAX_PLAY_MS) {
    finish(state, MAGIC_CORE_MAX_PLAY_MS, false, 'Время стабилизации ядра истекло.');
    return true;
  }
  if (!action || state.slotResolved || action.slot !== state.slot) return changed;
  // Не засчитываем подмену вида действия; это детерминированная игровая ошибка.
  const delta = Math.abs(now - state.slotStart - state.beat.hitOffset);
  if (action.type !== state.beat.kind) {
    mistake(state, now, 'wrong');
    return true;
  }
  if (action.type === 'hit' && action.ring !== state.beat.targetRing) {
    mistake(state, now, 'fake');
    return true;
  }
  if (delta > state.beat.toleranceMs) {
    const ring = state.beat.rings[state.beat.targetRing];
    const angle = ring && magicCoreRingAngle(ring, now - state.slotStart);
    const fakeDistance = ring && angle !== undefined && ring.fakeAngle !== null
      ? Math.abs(((angle - ring.fakeAngle + 540) % 360) - 180) : Infinity;
    const fake = action.type === 'hit' && ring && fakeDistance <= Math.abs(ring.degreesPerSecond) * 0.07;
    mistake(state, now, fake ? 'fake' : 'miss');
    return true;
  }
  const perfect = delta <= state.beat.perfectMs;
  state.slotResolved = true;
  state.hits++;
  state.totalHits++;
  if (perfect) {
    state.totalPerfect++;
    state.perfectStreak++;
  } else {
    state.perfectStreak = 0;
  }
  state.lastEvent = action.type === 'parry' ? 'parry' : perfect ? 'perfect' : 'hit';
  if (state.perfectStreak >= 3 && state.overdriveRemaining === 0) {
    // Три идеальных подряд заряжают два последующих интервала, не нынешний кадр.
    state.overdriveRemaining = 3;
    state.perfectStreak = 0;
    state.lastEvent = 'overdrive';
  }
  if (state.stage === 4 && state.hits === config[4].goal) finish(state, now, true, 'Магическое ядро стабилизировано.');
  return true;
}

export function viewMagicCoreState(state: MagicCoreState, playAt: number, now: number): MagicCoreView {
  if (state.result) return { phase: 'done', result: state.result };
  if (now < playAt) return { phase: 'countdown', playAt };
  return {
    phase: 'core', playAt, deadlineAt: playAt + MAGIC_CORE_MAX_PLAY_MS,
    stage: state.stage, slot: state.slot, slotStartAt: playAt + state.slotStart,
    slotEndAt: playAt + state.slotStart + state.beat.duration,
    hitAt: playAt + state.slotStart + state.beat.hitOffset,
    toleranceMs: state.beat.toleranceMs, perfectMs: state.beat.perfectMs,
    kind: state.beat.kind, rings: state.beat.rings, targetRing: state.beat.targetRing,
    hits: state.hits, goal: config[state.stage].goal, errors: state.errors,
    perfectStreak: state.perfectStreak,
    overdrive: state.overdriveRemaining > 0 && state.overdriveRemaining < 3,
    totalHits: state.totalHits, totalPerfect: state.totalPerfect,
    lastEvent: state.lastEvent, slotResolved: state.slotResolved,
  };
}
