// HOTFIX 047.5: Snowman "Snowball shootout" rework (deterministic, server-authoritative).
// Replaces dodge/lanes mechanic with click/tap targets + interceptable enemy snowballs.
// Original asset/source lineage: source/public/trials/games/snowman.js; source SHA-256: 7221b07730fab473b335b7b0c1ece5ab28483a4e35c428b827939553bfc5e50c

export const SNOWMAN_CONFIG = Object.freeze({
  durationMs: 40000,
  requiredHits: 20,
  maxStrikes: 3,
  targetMaxActive: 4,
  targetLifetimeMs: [3500, 4500],
  enemyWarnMs: [800, 1200],
  enemyFlightMs: [2000, 2500],
  enemyPauseAfterResolveMs: [2500, 3500],
  firstEnemyWarnAtMs: [3500, 5000],
  // layout
  targetXMin: 14, targetXMax: 86,
  targetYMin: 28, targetYMax: 72,
});

const C = SNOWMAN_CONFIG;
const rule = (value, lo, hi, fallback) => Number.isInteger(value) && value >= lo && value <= hi ? value : fallback;
const pick = (rng, lo, hi) => lo + Math.floor(Math.max(0, Math.min(0.999999, rng())) * (hi - lo + 1));
const pickF = (rng, lo, hi) => lo + Math.max(0, Math.min(0.999999, rng())) * (hi - lo);

function overlaps(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy) < 16;
}

function activeCountAt(targets, t) {
  return targets.filter(x => x.spawnAt <= t && t < x.expiresAt).length;
}
function canPlace(targets, spawnAt, expiresAt, maxActive) {
  // check start/end and all boundaries inside interval
  const points = new Set([spawnAt, expiresAt - 1]);
  for (const t of targets) {
    if (t.spawnAt >= spawnAt && t.spawnAt < expiresAt) points.add(t.spawnAt);
    if (t.expiresAt - 1 >= spawnAt && t.expiresAt - 1 < expiresAt) points.add(t.expiresAt - 1);
  }
  for (const p of points) {
    if (activeCountAt(targets, p) >= maxActive) return false;
  }
  return true;
}

function makeTargets(rng, duration) {
  const targets = [];
  let nextSpawn = 600; // small delay after countdown
  let id = 0;
  // Generate enough targets with margin while respecting max active.
  while (nextSpawn < duration - 1200 && id < 60) {
    const lifetime = pick(rng, C.targetLifetimeMs[0], C.targetLifetimeMs[1]);
    const expiresAt = Math.min(duration - 300, nextSpawn + lifetime);
    if (expiresAt - nextSpawn < 1200) { nextSpawn += 250; continue; }
    if (!canPlace(targets, nextSpawn, expiresAt, C.targetMaxActive)) {
      const nextFree = Math.min(...targets.filter(t => t.expiresAt > nextSpawn).map(t => t.expiresAt), nextSpawn + 400);
      nextSpawn = Math.max(nextSpawn + 120, nextFree + 60);
      continue;
    }
    // position with light collision avoidance among currently active
    let x = 50, y = 50, tone = pick(rng, 0, 3);
    for (let tries = 0; tries < 12; tries++) {
      x = Math.round(pickF(rng, C.targetXMin, C.targetXMax));
      y = Math.round(pickF(rng, C.targetYMin, C.targetYMax));
      const candidate = { x, y };
      const activeNow = targets.filter(t => t.spawnAt <= nextSpawn + 200 && t.expiresAt > nextSpawn);
      if (!activeNow.some(t => overlaps(t, candidate))) break;
    }
    targets.push({ id: id++, x, y, spawnAt: nextSpawn, expiresAt, tone });
    // spacing: allow a new one soon but cap by active count naturally
    nextSpawn += pick(rng, 550, 1100);
  }
  // Ensure enough total targets for required hits with generous margin.
  // If generation under-filled (unlikely), add extra non-overlapping targets in gaps.
  let guard = 0;
  while (targets.length < 40 && guard++ < 200) {
    const t0 = pick(rng, 800, duration - 2000);
    const lifetime = pick(rng, C.targetLifetimeMs[0], C.targetLifetimeMs[1]);
    const expiresAt = Math.min(duration - 300, t0 + lifetime);
    if (!canPlace(targets, t0, expiresAt, C.targetMaxActive)) continue;
    let x = 50, y = 50;
    for (let tries = 0; tries < 12; tries++) {
      x = Math.round(pickF(rng, C.targetXMin, C.targetXMax));
      y = Math.round(pickF(rng, C.targetYMin, C.targetYMax));
      const candidate = { x, y };
      const activeNow = targets.filter(t => t.spawnAt <= t0 + 200 && t.expiresAt > t0);
      if (!activeNow.some(t => overlaps(t, candidate))) break;
    }
    targets.push({ id: targets.length, x, y, spawnAt: t0, expiresAt, tone: pick(rng, 0, 3) });
  }
  targets.sort((a, b) => a.spawnAt - b.spawnAt || a.id - b.id);
  // reassign ids deterministically after sort
  targets.forEach((t, i) => { t.id = i; });
  return targets;
}

function makeAttacks(rng, duration) {
  const attacks = [];
  let warnAt = pick(rng, C.firstEnemyWarnAtMs[0], C.firstEnemyWarnAtMs[1]);
  let id = 0;
  while (warnAt < duration - 1200 && id < 20) {
    const warnMs = pick(rng, C.enemyWarnMs[0], C.enemyWarnMs[1]);
    const flightMs = pick(rng, C.enemyFlightMs[0], C.enemyFlightMs[1]);
    const throwAt = warnAt + warnMs;
    const impactAt = throwAt + flightMs;
    if (impactAt > duration - 400) break;
    // x/y is the visual landing/intercept point in arena coordinates (percent-like)
    const x = Math.round(pickF(rng, 28, 72));
    const y = Math.round(pickF(rng, 42, 68));
    attacks.push({ id: id++, warnAt, throwAt, impactAt, x, y });
    const pause = pick(rng, C.enemyPauseAfterResolveMs[0], C.enemyPauseAfterResolveMs[1]);
    warnAt = impactAt + pause;
  }
  return attacks;
}

export function start(rng, cfg) {
  const duration = rule(cfg?.round, 10000, 90000, C.durationMs);
  const required = rule(cfg?.hits, 1, 60, C.requiredHits);
  const maxStrikes = rule(cfg?.strikes, 1, 9, C.maxStrikes);
  const targets = makeTargets(rng, duration);
  const attacks = makeAttacks(rng, duration);
  return {
    phase: 'arena',
    duration,
    required,
    maxStrikes,
    deadline: duration,
    targets,
    attacks,
    hits: 0,
    hitIds: [],
    interceptedIds: [],
    missedAttackIds: [],
    strikes: 0,
    lastTime: 0,
    throwCount: 0,
    interceptCount: 0,
    missCount: 0,
    result: null,
  };
}

function isTargetActive(state, target, t) {
  return target.spawnAt <= t && t < target.expiresAt && !state.hitIds.includes(target.id);
}
function isAttackUnresolved(state, attack) {
  return !state.interceptedIds.includes(attack.id) && !state.missedAttackIds.includes(attack.id);
}
function isAttackInterceptable(state, attack, t) {
  return isAttackUnresolved(state, attack) && t >= attack.throwAt && t < attack.impactAt;
}

const score = (s) => `${s.hits} / ${s.required} попаданий, ${s.strikes} / ${s.maxStrikes} промахов`;

function finish(state, at, trigger) {
  if (state.result) return false;
  const won = trigger === 'time' && state.hits >= state.required;
  let reason;
  if (won) {
    reason = 'Снеговик отступает. Ты успел набрать нужное число попаданий и удержался до конца раунда.';
  } else if (trigger === 'strikes') {
    reason = 'Снеговик попал слишком много раз. В следующий раз сбивай летящий снежок до того, как он долетит.';
  } else {
    reason = `Время вышло. Нужно было попасть ${state.required} раз.`;
  }
  state.result = { won, reason, score: score(state), at };
  state.finishTrigger = trigger;
  state.phase = 'done';
  state.deadline = null;
  return true;
}

function resolveAttacks(state, t) {
  let changed = false;
  for (const attack of state.attacks) {
    if (!isAttackUnresolved(state, attack)) continue;
    if (t >= attack.impactAt) {
      // Missed interception: snowball landed.
      state.missedAttackIds.push(attack.id);
      state.strikes += 1;
      state.missCount = (state.missCount || 0) + 1;
      changed = true;
      if (state.strikes >= state.maxStrikes) {
        finish(state, attack.impactAt, 'strikes');
        return true;
      }
    }
  }
  return changed;
}

export function step(s, a, time) {
  if (s.result) return false;
  const t = Math.max(s.lastTime || 0, Math.min(s.duration, Math.floor(time)));
  let changed = false;

  // Resolve enemy impacts that happened by t.
  if (resolveAttacks(s, t)) changed = true;
  if (s.result) { s.lastTime = t; return true; }

  // Apply action at current server time t.
  if (a?.type === 'hit' && Number.isInteger(a.id)) {
    const target = s.targets.find(x => x.id === a.id);
    if (target && isTargetActive(s, target, t)) {
      s.hitIds.push(target.id);
      s.hits += 1;
      s.throwCount = (s.throwCount || 0) + 1;
      changed = true;
    }
  } else if (a?.type === 'intercept' && Number.isInteger(a.id)) {
    const attack = s.attacks.find(x => x.id === a.id);
    if (attack && isAttackInterceptable(s, attack, t)) {
      s.interceptedIds.push(attack.id);
      s.interceptCount = (s.interceptCount || 0) + 1;
      changed = true;
    }
  }

  // Win/lose by time (after action; action at exact deadline is allowed at t==duration boundary via <= checks above).
  if (!s.result && t >= s.duration) {
    finish(s, s.duration, 'time');
    changed = true;
  }

  if (changed || t !== s.lastTime) s.lastTime = t;
  return changed;
}

export function review(s, context) {
  if (!s || (!s.result && !['win', 'loss', 'timeout'].includes(context?.status))) return null;
  const goal = s.hits >= s.required;
  const survived = s.strikes < s.maxStrikes && s.finishTrigger !== 'strikes';
  const totalThrows = s.throwCount || 0;
  const accuracy = totalThrows ? Math.round((s.hits / totalThrows) * 100) + '%' : '—';
  const stats = [
    { label: 'Попаданий', value: s.hits + ' / ' + s.required },
    { label: 'Промахов по целям', value: Math.max(0, totalThrows - s.hits) },
    { label: 'Точность', value: accuracy },
    { label: 'Сбито снежков', value: s.interceptCount || 0 },
    { label: 'Пропущено атак', value: s.strikes + ' / ' + s.maxStrikes },
  ];
  const rows = [
    { title: 'Цель по попаданиям: ' + s.hits + ' из ' + s.required, status: goal ? 'ok' : 'wrong',
      explanation: goal ? 'Нужное число попаданий набрано.' : 'До победы не хватило попаданий по обычным мишеням.' },
    { title: 'Защита от снежков', status: survived && s.finishTrigger === 'time' ? 'ok' : 'wrong',
      explanation: survived && s.finishTrigger === 'time'
        ? 'Ты удержался до конца раунда.'
        : (s.finishTrigger === 'strikes' ? 'Снеговик попал слишком много раз.' : 'Раунд закончился раньше, чем цель была выполнена.') },
  ];
  return { version: 2, game: 'snowman', kind: 'snowman', summary: s.result?.reason ?? 'Раунд завершён.', stats, rows };
}
