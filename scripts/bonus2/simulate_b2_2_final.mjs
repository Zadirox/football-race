import fs from 'fs';
import path from 'path';

const root = 'E:/topprojects/FootballRace-Handoff/final-review/_transfer_04_6_1_06/_work_f431/audit_bonus_2_0';
const outDir = path.join(root, 'data/bonus2/out');
fs.mkdirSync(outDir, { recursive: true });

// === REAL CONSTANTS (code/migrations) ===
const REAL = {
  route: { version: 'large-season-v1', firstCell: 1, lastCell: 160, winterChapter: { first: 81, last: 160 } },
  boardOpenMax: 160,
  lineupSlots: ['GK', 'OF1', 'OF2'], // confirmed by schema 0011_cards_national_mvp.sql
  predictionHitPoints: 10,
  exactScorePoints: 40,
  exactScoreGrantsGoldDice: true,
  diceSides: { wood: 2, bronze: 3, silver: 4, gold: 6 },
  diceAvg: { wood: 1.5, bronze: 2.0, silver: 2.5, gold: 3.5 }, // uniform 1..sides
  winterPassLimitsFirst7Days: [3, 4, 3, 4, 4, 5, 5], // lib/game/winter-pass-calendar.ts
  winterPassApplies: 'only in winter chapter (81-160), large-season-v1, when event active; accumulated dice remain',
  sources: {
    points: 'supabase/migrations/0045_resolve_matchday_computable_only_fix.sql',
    dice: 'lib/game/dice.ts + 0001_schema.sql',
    route: 'lib/game/season-route.ts (LARGE_SEASON_ROUTE last open = 160)',
    lineup: 'supabase/migrations/0011_cards_national_mvp.sql (GK,OF1,OF2)',
    winterPass: 'lib/game/winter-pass-calendar.ts + lib/repo/winter-pass.ts',
  }
};

// Real players provided by owner (2026-12-20)
const REAL_PLAYERS = [
  { id: 'dimasik', name: 'Димасик', points: 7155, cells: 81 },
  { id: 'proxy',   name: 'Прокси',  points: 6075, cells: 83 },
  { id: 'zahar',   name: 'Захар',   points: 5145, cells: 86 },
  { id: 'serhio',  name: 'Серхио',  points: 4895, cells: 61 },
  { id: 'klyk',    name: 'Клык',    points: 4055, cells: 110 }, // within 1..160 route
  { id: 'malber',  name: 'Мальбер', points: 2565, cells: 67 },
  { id: 'malek',   name: 'Малек',   points: 2325, cells: 67 },
  { id: 'skubi',   name: 'Скуби',   points: 1940, cells: 33 },
  { id: 'fuzzian', name: 'Фуззян',  points: 730,  cells: 25 },
];

// Performance distributions (corrected sample, 869 classified rows, 213 null-pos excluded)
// Used for NEW economy card bonus multiplier. Unknown/missing stats are modeled separately.
const PERF_DECIDED = {
  GK:  { x0: 0.0,    x1: 0.7162, x1_5: 0.1486, x2: 0.1351, unknownRate: 0.2525 },
  DEF: { x0: 0.0,    x1: 0.6848, x1_5: 0.2717, x2: 0.0435, unknownRate: 0.3741 },
  MID: { x0: 0.0,    x1: 0.7834, x1_5: 0.1656, x2: 0.0510, unknownRate: 0.3458 },
  FWD: { x0: 0.0,    x1: 0.8766, x1_5: 0.0779, x2: 0.0455, unknownRate: 0.3475 },
};
// Distribution among decided rows only (normalized) is what x1/x1.5/x2 refer to in the sample.
// Unknown means stats missing -> cannot finalize higher level; per B2.2 we must not replace missing with zero.
// For simulation we split: known-decided uses distribution above; unknown -> safe provisional x1 if base condition proven, else pending (modeled as 0 bonus but flagged).

const NEW_COST = { common: 20, rare: 30, epic: 40, legend: 50 };
const OLD_COST = { common: 10, rare: 20, epic: 30, legend: 40 };

const ASSUMPTIONS = {
  label: 'МОДЕЛЬНЫЕ ДОПУЩЕНИЯ (не факты прод-данных)',
  gameDays: [30, 60, 90],
  regularQuestionsPerDay: 5, // Q
  exactQuestionPerDay: 1,
  // 3 slots real: GK, OF1, OF2. OF1/OF2 assumed outfield mix (DEF/MID/FWD) proportional to sample.
  lineupSlots: ['GK', 'OF1', 'OF2'],
  outfieldMix: [ // assumption for OF1/OF2 card positions
    { pos: 'DEF', w: 294 }, { pos: 'MID', w: 240 }, { pos: 'FWD', w: 236 }
  ],
  rarityMix: ['rare', 'epic', 'common'], // assumption for 3 slots; can be varied by player
  // Active day for distance compensation (B2.2): >=80% available predictions for game day.
  availablePredictionsPerDay: 5,
  distanceActiveThreshold: 0.8, // >=80%
  // Winter pass assumption: during modeled 90 days, winter pass is active for first 7 days for players in winter chapter.
  winterPassActiveFirstDays: 7,
  winterPassLimits: [3,4,3,4,4,5,5],
  // Dice accumulation/usage: players keep unused dice; we model bank and auto-use up to daily cap.
  // Kubych limitation: in winter chapter during pass window, rolls/day limited; dice remain.
  // We assume players use available dice when allowed.
  note: [
    '1 игровой день = 1 матчдэй с 5 обычными вопросами и 1 вопросом точного счёта (допущение).',
    'Состав 3 слота: GK, OF1, OF2 (факт схемы). Позиции OF1/OF2 моделируются по долям DEF/MID/FWD из выборки (допущение).',
    'Распределение множителей берётся из пересчитанной выборки 20 матчей (869 строк). Это модельная экстраполяция, не гарантия сезона.',
    'Кубики: среднее ожидаемое значение равномерного d2/d3/d4/d6 (модель). Реальные броски дискретны.',
    'События клеток/модификаторы/ручные награды/сундуки/достижения/магазин не моделируются, кроме правил кубиков/передвижения/Кубыча.',
    'Winter pass (Кубыч): лимиты [3,4,3,4,4,5,5] только в зимней главе 81-160 и только первые 7 игровых дней окна события (допущение окна). Накопленные кубики сохраняются.',
    'Для компенсации дистанции активный день = >=80% доступных прогнозов (т.е. >=4 из 5).',
    'Точки/позиции округляются для отображения; внутренние расчёты используют числа с плавающей точкой. Итоговые начисления очков — half-up до целого.',
  ],
};

const PROFILES = {
  dimasik: { label: 'активный лидер', activity: 0.92, predAcc: 0.60, exactRate: 0.12, lineupRate: 0.95, diceUseRate: 0.95 },
  proxy:   { label: 'активный преследователь', activity: 0.88, predAcc: 0.56, exactRate: 0.10, lineupRate: 0.92, diceUseRate: 0.92 },
  zahar:   { label: 'активный преследователь', activity: 0.84, predAcc: 0.53, exactRate: 0.09, lineupRate: 0.88, diceUseRate: 0.88 },
  serhio:  { label: 'активный середняк', activity: 0.78, predAcc: 0.50, exactRate: 0.08, lineupRate: 0.82, diceUseRate: 0.82 },
  klyk:    { label: 'активный середняк', activity: 0.76, predAcc: 0.50, exactRate: 0.08, lineupRate: 0.80, diceUseRate: 0.80 },
  malber:  { label: 'средняя активность', activity: 0.62, predAcc: 0.48, exactRate: 0.07, lineupRate: 0.68, diceUseRate: 0.68 },
  malek:   { label: 'средняя активность', activity: 0.60, predAcc: 0.47, exactRate: 0.07, lineupRate: 0.65, diceUseRate: 0.65 },
  skubi:   { label: 'низкая активность', activity: 0.35, predAcc: 0.45, exactRate: 0.05, lineupRate: 0.40, diceUseRate: 0.40 },
  fuzzian: { label: 'активный новичок (реальная стартовая точка)', activity: 0.86, predAcc: 0.52, exactRate: 0.08, lineupRate: 0.90, diceUseRate: 0.90 },
};

function makeRng(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let x = Math.imul(t ^ (t >>> 15), 1 | t); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
function roundHalfUp(x) { return Math.floor(x + 0.5 + 1e-9); }
function avgTop3(values) { const s = [...values].sort((a,b)=>b-a).slice(0,3); return s.length ? s.reduce((a,b)=>a+b,0)/s.length : 0; }
function clamp(v,min,max){ return Math.max(min, Math.min(max, v)); }

// B2.2 approved point catch-up bands (upper bounds exclusive)
function pointMult(gapPct) {
  if (gapPct < 15) return 1.0;
  if (gapPct < 30) return 1.10;
  if (gapPct < 45) return 1.25;
  if (gapPct < 60) return 1.50;
  if (gapPct < 80) return 1.75;
  return 2.0;
}
// B2.2 approved distance bands (upper bounds exclusive)
function distanceExtraDice(gapPct) {
  if (gapPct < 15) return 0;
  if (gapPct < 30) return 1; // 1 wooden
  if (gapPct < 50) return 1; // 1 silver? wait - table says 15-30: 1 wooden, 30-50: 1 silver, 50-70: 2 silver, 70+: 3 silver
  if (gapPct < 70) return 2;
  return 3;
}
function distanceExtraDiceSpec(gapPct) {
  // exact spec
  if (gapPct < 15) return { wooden: 0, silver: 0 };
  if (gapPct < 30) return { wooden: 1, silver: 0 };
  if (gapPct < 50) return { wooden: 0, silver: 1 };
  if (gapPct < 70) return { wooden: 0, silver: 2 };
  return { wooden: 0, silver: 3 };
}

function rollTierFromCorrect(correct, qTotal) {
  if (qTotal <= 0) return null;
  if (correct <= 0) return 'wood';
  if (correct * 3 >= qTotal * 2) return 'gold';
  if (correct * 3 >= qTotal) return 'silver';
  return 'bronze';
}
function avgRoll(tier) { return REAL.diceAvg[tier] || 0; }
function drawCorrectCount(n, p, rng) { let c=0; for(let i=0;i<n;i++) if(rng()<p) c++; return c; }
function pickOutfieldPos(rng) {
  const total = ASSUMPTIONS.outfieldMix.reduce((s,x)=>s+x.w,0);
  let r = rng()*total;
  for (const x of ASSUMPTIONS.outfieldMix) { r -= x.w; if (r <= 0) return x.pos; }
  return 'MID';
}
function pickOutfieldPosByDraw(draw) {
  const total = ASSUMPTIONS.outfieldMix.reduce((s,x)=>s+x.w,0);
  let r = draw*total;
  for (const x of ASSUMPTIONS.outfieldMix) { r -= x.w; if (r <= 0) return x.pos; }
  return 'MID';
}
function drawPerfMultiplier(pos, rng, mode) {
  const p = PERF_DECIDED[pos];
  if (mode === 'with_unknown_safe') {
    if (rng() < p.unknownRate) return { mult: 1.0, unknown: true, provisional: true };
  }
  const r = rng();
  if (r < p.x0) return { mult: 0, unknown: false, provisional: false };
  if (r < p.x0 + p.x1) return { mult: 1.0, unknown: false, provisional: false };
  if (r < p.x0 + p.x1 + p.x1_5) return { mult: 1.5, unknown: false, provisional: false };
  return { mult: 2.0, unknown: false, provisional: false };
}
function drawPerfMultiplierByDraw(pos, draw, mode) {
  const p = PERF_DECIDED[pos];
  // We need two draws in original logic? original used rng() for unknown then rng() for perf.
  // For comparability in this fixed version we use one draw: map [0,unknownRate)=unknown provisional x1,
  // remaining space scaled to x0/x1/x1.5/x2 distribution. This is an approximation but deterministic.
  if (mode === 'with_unknown_safe') {
    if (draw < p.unknownRate) return { mult: 1.0, unknown: true, provisional: true };
    // remap remaining
    const r = (draw - p.unknownRate) / (1 - p.unknownRate);
    if (r < p.x0) return { mult: 0, unknown: false, provisional: false };
    if (r < p.x0 + p.x1) return { mult: 1.0, unknown: false, provisional: false };
    if (r < p.x0 + p.x1 + p.x1_5) return { mult: 1.5, unknown: false, provisional: false };
    return { mult: 2.0, unknown: false, provisional: false };
  }
  const r = draw;
  if (r < p.x0) return { mult: 0, unknown: false, provisional: false };
  if (r < p.x0 + p.x1) return { mult: 1.0, unknown: false, provisional: false };
  if (r < p.x0 + p.x1 + p.x1_5) return { mult: 1.5, unknown: false, provisional: false };
  return { mult: 2.0, unknown: false, provisional: false };
}

function makePlayers(includeComparableNewbie=false, includeInactiveNewbie=false) {
  const players = REAL_PLAYERS.map(p => ({
    ...p,
    ...PROFILES[p.id],
    startPoints: p.points,
    startCells: p.cells,
    points: p.points,
    cells: p.cells,
    bankNormal: 0, // normal dice count (all tiers simplified as counts by tier)
    bankComp: 0,   // unused compensation dice (separate)
    compDiceBankedTotal: 0,
    compDiceGrantedTotal: 0,
    compDiceUsedTotal: 0,
    basePointsTotal: 0,
    awardedPointsTotal: 0,
    compPointsTotal: 0,
    predictionBase: 0, predictionAwarded: 0,
    exactBase: 0, exactAwarded: 0,
    cardBase: 0, cardAwarded: 0,
    activeDays: 0,
    distanceActiveDays: 0,
    daysPlayed: 0,
  }));
  if (includeComparableNewbie) {
    players.push({
      id: 'active_newbie_0', name: 'Активный новичок (0/0, активность как лидер)', label: 'активный новичок (модель)',
      points: 0, cells: 0, startPoints: 0, startCells: 0,
      activity: 0.92, predAcc: 0.60, exactRate: 0.12, lineupRate: 0.95, diceUseRate: 0.95,
      bankNormal: 0, bankComp: 0, compDiceBankedTotal:0, compDiceGrantedTotal:0, compDiceUsedTotal:0,
      basePointsTotal:0, awardedPointsTotal:0, compPointsTotal:0,
      predictionBase:0, predictionAwarded:0, exactBase:0, exactAwarded:0, cardBase:0, cardAwarded:0,
      activeDays:0, distanceActiveDays:0, daysPlayed:0,
    });
  }
  if (includeInactiveNewbie) {
    players.push({
      id: 'inactive_newbie_0', name: 'Неактивный новичок (0/0, низкая активность)', label: 'неактивный новичок (модель)',
      points: 0, cells: 0, startPoints: 0, startCells: 0,
      activity: 0.35, predAcc: 0.45, exactRate: 0.05, lineupRate: 0.40, diceUseRate: 0.40,
      bankNormal: 0, bankComp: 0, compDiceBankedTotal:0, compDiceGrantedTotal:0, compDiceUsedTotal:0,
      basePointsTotal:0, awardedPointsTotal:0, compPointsTotal:0,
      predictionBase:0, predictionAwarded:0, exactBase:0, exactAwarded:0, cardBase:0, cardAwarded:0,
      activeDays:0, distanceActiveDays:0, daysPlayed:0,
    });
  }
  return players;
}

function simulate({ scenarioKey, withCatchup, economy, seed, includeComparableNewbie=false, includeInactiveNewbie=false, intentionalLagId=null, intentionalLagDays=0 }) {
  // economy: 'old' | 'new'
  const rng = makeRng(seed);
  const players = makePlayers(includeComparableNewbie, includeInactiveNewbie);
  const history = [];
  const dailyLogs = [];

  for (let day = 1; day <= 90; day++) {
    // pre-generate base random outcomes for each player for THIS day (same for with/without catchup when seed same)
    const baseOutcomes = new Map();
    for (const p of players) {
      // intentional lag: player skips actions on first N days
      const forcedInactive = intentionalLagId && p.id === intentionalLagId && day <= intentionalLagDays;
      const activeRoll = rng();
      const wouldBeActive = activeRoll < p.activity;
      // consume RNG identically regardless of forced inactivity to keep scenarios comparable
      const predAttemptDraw = rng();
      const predCorrectDraws = Array.from({length:5}, ()=>rng());
      const exactDraw = rng();
      const lineupDraws = ASSUMPTIONS.lineupSlots.map(() => ({ posDraw: rng(), usedDraw: rng(), perfDraw: rng() }));
      const qCorrectDraws = Array.from({length:5}, ()=>rng());

      const isActive = !forcedInactive && wouldBeActive;
      const predictionsAttempted = wouldBeActive ? Math.max(0, Math.min(5, Math.round(5 * (0.75 + predAttemptDraw * 0.35)))) : 0;
      let correct = 0;
      for (let i=0;i<predictionsAttempted;i++) if (predCorrectDraws[i] < p.predAcc) correct++;
      const exactHit = wouldBeActive && (exactDraw < p.exactRate);
      const lineup = [];
      for (let i=0;i<ASSUMPTIONS.lineupSlots.length;i++) {
        const slot = ASSUMPTIONS.lineupSlots[i];
        const pos = slot === 'GK' ? 'GK' : pickOutfieldPosByDraw(lineupDraws[i].posDraw);
        const rarity = ASSUMPTIONS.rarityMix[i % ASSUMPTIONS.rarityMix.length];
        const used = wouldBeActive && (lineupDraws[i].usedDraw < p.lineupRate);
        const perf = used ? drawPerfMultiplierByDraw(pos, lineupDraws[i].perfDraw, 'with_unknown_safe') : { mult: 0, unknown: false, provisional: false, notUsed: true };
        lineup.push({ slot, pos, rarity, used, ...perf });
      }
      // dice from matchday (if participated / qTotal>0) - actual rule gives base die to active season player when qTotal>0
      const qTotal = 5;
      let qCorrect = 0;
      for (let i=0;i<qTotal;i++) if (qCorrectDraws[i] < p.predAcc) qCorrect++;
      const baseDieTier = isActive ? rollTierFromCorrect(qCorrect, qTotal) : null; // issued when qTotal>0 and active in model
      const exactDie = (isActive && exactHit) ? 'gold' : null;

      // If forced inactive, outcomes are not applied (but RNG consumed identically)
      const applied = isActive ? { predictionsAttempted, correct, exactHit, lineup, baseDieTier, exactDie } 
                               : { predictionsAttempted:0, correct:0, exactHit:false, lineup: lineup.map(s=>({...s, used:false, mult:0, notUsed:true})), baseDieTier:null, exactDie:null };
      baseOutcomes.set(p.id, { isActive, ...applied });
    }

    // compute leaders (exclude model-only newbies from leader baseline? keep comparable newbies out of baseline to reflect real 9)
    const baselinePlayers = players.filter(p => !p.id.startsWith('active_newbie_0') && !p.id.startsWith('inactive_newbie_0'));
    const leadersAvgPts = avgTop3(baselinePlayers.map(p=>p.points));
    const leadersAvgCells = avgTop3(baselinePlayers.map(p=>p.cells));

    for (const p of players) {
      const o = baseOutcomes.get(p.id);
      if (!o.isActive) continue;
      p.activeDays++;
      p.daysPlayed++;
      const distanceActive = o.predictionsAttempted >= Math.ceil(ASSUMPTIONS.availablePredictionsPerDay * ASSUMPTIONS.distanceActiveThreshold);
      if (distanceActive) p.distanceActiveDays++;

      const gapPctPoints = leadersAvgPts > 0 ? Math.max(0, (leadersAvgPts - p.points) / leadersAvgPts * 100) : 0;
      const gapPctCells = leadersAvgCells > 0 ? Math.max(0, (leadersAvgCells - p.cells) / leadersAvgCells * 100) : 0;
      const mult = (withCatchup && p.id !== 'dimasik_placeholder_never') ? pointMult(gapPctPoints) : 1.0; // Dimasik may also get if behind; function handles
      // But only apply compensation when behind. If leader, gap 0 => mult 1.
      const appliedMult = withCatchup ? pointMult(gapPctPoints) : 1.0;

      // predictions
      const predBase = o.correct * REAL.predictionHitPoints;
      const predAward = roundHalfUp(predBase * appliedMult);
      p.points += predAward;
      p.predictionBase += predBase; p.predictionAwarded += predAward;
      p.basePointsTotal += predBase; p.awardedPointsTotal += predAward; p.compPointsTotal += (predAward - predBase);

      // exact score
      if (o.exactHit) {
        const exBase = REAL.exactScorePoints;
        const exAward = roundHalfUp(exBase * appliedMult);
        p.points += exAward;
        p.exactBase += exBase; p.exactAwarded += exAward;
        p.basePointsTotal += exBase; p.awardedPointsTotal += exAward; p.compPointsTotal += (exAward - exBase);
      }

      // card bonuses
      for (const slot of o.lineup) {
        if (!slot.used) continue;
        const costTable = economy === 'new' ? NEW_COST : OLD_COST;
        const baseCost = costTable[slot.rarity];
        const perfMult = economy === 'new' ? slot.mult : 1.0; // old economy no new multipliers
        const base = baseCost * perfMult;
        const award = roundHalfUp(base * appliedMult); // compensation applies to card bonuses (new system); in old economy no compensation
        const finalAward = withCatchup ? award : roundHalfUp(base); // without catchup, no comp multiplier
        p.points += finalAward;
        p.cardBase += base; p.cardAwarded += finalAward;
        p.basePointsTotal += base; p.awardedPointsTotal += finalAward; p.compPointsTotal += (finalAward - base);
      }

      // dice movement (normal dice always from active day with qTotal>0 per actual rules)
      const diceToAdd = [];
      if (o.baseDieTier) diceToAdd.push(o.baseDieTier);
      if (o.exactDie) diceToAdd.push(o.exactDie);
      // movement: use dice, respecting winter pass limits in winter chapter during first 7 days (assumption)
      let allowedRollsToday = 999;
      const inWinter = p.cells >= REAL.route.winterChapter.first && p.cells <= REAL.route.winterChapter.last;
      if (inWinter && day <= ASSUMPTIONS.winterPassActiveFirstDays) {
        allowedRollsToday = ASSUMPTIONS.winterPassLimits[day-1] ?? 999;
      }
      // accumulate normal dice (kept even if cannot roll now)
      p.bankNormal += diceToAdd.length;
      // spend normal dice
      let rollsUsedToday = 0;
      while (p.bankNormal > 0 && rollsUsedToday < allowedRollsToday && p.cells < REAL.boardOpenMax) {
        // use a tier approximation: mostly base tier
        const tier = o.baseDieTier || 'bronze';
        p.cells = Math.min(REAL.boardOpenMax, p.cells + avgRoll(tier));
        p.bankNormal -= 1;
        rollsUsedToday += 1;
      }

      // distance compensation (independent)
      if (withCatchup && distanceActive && appliedMult !== null) {
        const dist = distanceExtraDiceSpec(gapPctCells);
        const totalComp = dist.wooden + dist.silver;
        // cap: max 3 per day, bank cap 6 unused compensation dice
        const grant = Math.min(3, totalComp, Math.max(0, 6 - p.bankComp));
        if (grant > 0) {
          // store as generic comp dice, but remember tier mix
          // grant by spec: wooden first if any, else silver
          const grantWood = Math.min(grant, dist.wooden);
          const grantSilver = Math.min(grant - grantWood, dist.silver);
          p.bankComp += grant;
          p.compDiceGrantedTotal += grant;
          p.compDiceBankedTotal += grant;
          // use compensation dice as ordinary dice (auto-use when allowed)
          let compRolls = 0;
          let remaining = grant;
          let w = grantWood, s = grantSilver;
          while (remaining > 0 && rollsUsedToday < allowedRollsToday && p.cells < REAL.boardOpenMax) {
            const tier = w > 0 ? 'wood' : 'silver';
            if (w > 0) w--; else s--;
            p.cells = Math.min(REAL.boardOpenMax, p.cells + avgRoll(tier));
            p.bankComp -= 1;
            p.compDiceUsedTotal += 1;
            remaining -= 1;
            rollsUsedToday += 1;
            compRolls += 1;
          }
          // unused remain in bankComp (already accounted)
        }
      }
    }

    if (ASSUMPTIONS.gameDays.includes(day)) {
      const baselinePlayers2 = players.filter(p => !p.id.startsWith('active_newbie_0') && !p.id.startsWith('inactive_newbie_0'));
      const leadersAvgPts = avgTop3(baselinePlayers2.map(p=>p.points));
      const leadersAvgCells = avgTop3(baselinePlayers2.map(p=>p.cells));
      history.push({
        day,
        leadersAvgPts: +leadersAvgPts.toFixed(2),
        leadersAvgCells: +leadersAvgCells.toFixed(2),
        rows: players.map(p => {
          const gapPts = +(leadersAvgPts - p.points).toFixed(2);
          const gapPct = leadersAvgPts > 0 ? +((gapPts / leadersAvgPts) * 100).toFixed(2) : 0;
          const gapCells = +(leadersAvgCells - p.cells).toFixed(2);
          const gapCellsPct = leadersAvgCells > 0 ? +((gapCells / leadersAvgCells) * 100).toFixed(2) : 0;
          return {
            id: p.id, name: p.name, label: p.label,
            startPoints: p.startPoints, startCells: p.startCells,
            points: +p.points.toFixed(2), cells: +p.cells.toFixed(2),
            gapPts, gapPct, gapCells, gapCellsPct,
            activeDays: p.activeDays, distanceActiveDays: p.distanceActiveDays,
            basePointsTotal: +p.basePointsTotal.toFixed(2),
            awardedPointsTotal: +p.awardedPointsTotal.toFixed(2),
            compPointsTotal: +p.compPointsTotal.toFixed(2),
            predictionBase:+p.predictionBase.toFixed(2), predictionAwarded:+p.predictionAwarded.toFixed(2),
            exactBase:+p.exactBase.toFixed(2), exactAwarded:+p.exactAwarded.toFixed(2),
            cardBase:+p.cardBase.toFixed(2), cardAwarded:+p.cardAwarded.toFixed(2),
            compDiceGrantedTotal: p.compDiceGrantedTotal,
            compDiceUsedTotal: p.compDiceUsedTotal,
            compDiceBankUnused: p.bankComp,
            normalDiceBankUnused: p.bankNormal,
          };
        })
      });
    }
  }

  return { scenarioKey, withCatchup, economy, seed, intentionalLagId, intentionalLagDays, history };
}

const scenarios = [];
// Compare old vs new economy, with/without compensation, same seed
for (const economy of ['old', 'new']) {
  for (const withCatchup of [false, true]) {
    scenarios.push(simulate({ scenarioKey: `${economy}_${withCatchup?'with':'no'}_catchup`, withCatchup, economy, seed: 20261220, includeComparableNewbie: true, includeInactiveNewbie: true }));
  }
}
// Intentional lag attempt (same as malek but skips first 30 active days) in new economy with catchup
scenarios.push(simulate({ scenarioKey: 'new_with_catchup_intentional_lag_malek30', withCatchup: true, economy: 'new', seed: 20261220, includeComparableNewbie: false, includeInactiveNewbie: false, intentionalLagId: 'malek', intentionalLagDays: 30 }));
// Active player same start as malek for comparison (malek normal) - already in base; also run explicit no-lag malek with same seed
scenarios.push(simulate({ scenarioKey: 'new_with_catchup_malek_normal', withCatchup: true, economy: 'new', seed: 20261220, includeComparableNewbie: false, includeInactiveNewbie: false, intentionalLagId: null, intentionalLagDays: 0 }));

const out = { generatedAt: new Date().toISOString(), real: REAL, assumptions: ASSUMPTIONS, profiles: PROFILES, players: REAL_PLAYERS, scenarios };
fs.writeFileSync(path.join(outDir, 'b2_2_simulation_final.json'), JSON.stringify(out, null, 2));
console.log('ok', scenarios.length);
