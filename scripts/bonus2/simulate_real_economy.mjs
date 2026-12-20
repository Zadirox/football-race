import fs from 'fs';
import path from 'path';

const root = 'E:/topprojects/FootballRace-Handoff/final-review/_transfer_04_6_1_06/_work_f431/audit_bonus_2_0';
const outDir = path.join(root, 'data/bonus2/out');
fs.mkdirSync(outDir, { recursive: true });

// REAL economy constants (from code/migrations, confirmed)
const REAL = {
  predictionHitPoints: 10, // supabase/migrations/0045_resolve_matchday_computable_only_fix.sql: prediction_hit = 10
  exactScorePoints: 40,    // same: exact_score = 40
  exactScoreGrantsGoldDice: true, // same: inserts gold d6 with source exact_score
  diceSides: { wood: 2, bronze: 3, silver: 4, gold: 6 }, // lib/game/dice.ts DICE_SIDES
  diceTierRule: 'qTotal<=0 => no base die; else correct<=0 => wood; correct*3>=qTotal*2 => gold; correct*3>=qTotal => silver; else bronze',
  participationRule: 'base die issued to every active season player when qTotal>0 (even 0 correct => wood). See 0045 + lib/game/dice.ts participationOk().',
  configSeedDiscrepancy: '0003_resolve.sql seeds app_config.dice.participation_percent=80, but actual resolve/dice code awards base die when qTotal>0 regardless of participation percent.',
  boardCells: 80,
  movementRule: 'landingPosition = min(80, max(1, from + steps)); rollValue uniform 1..sides',
  diceSourcesSchema: ['matchday', 'exact_score', 'catchup', 'event', 'admin'],
  diceSourcesObservedInCode: ['matchday (resolve)', 'exact_score (resolve)', 'admin (admin-tools grant)', 'event (promotion-rewards, triumph-chests, winter-cosmetics mandatory bonus)'],
  catchupGrantsTableExists: true,
  catchupDiceSourceEnumIncludesCatchup: true,
  catchupTsGrantCodeFound: false,
  achievementPoints: 'score_events kind achievement_reward; amount from lib/achievements/catalog.ts reward.amount (examples: predictor gold 25, sniper gold 30, exact_score gold 40, perfect_day 50, traveler gold 20, rare_find gold 25, tactician gold 30, etc.). Badge/cosmetic/pack rewards also exist.',
  cellEventScoreConfigSeed: 5, // app_config seed in 0003; no score_events insert kind=cell_event found in TS/resolve
};

// Owner-provided real starting indicators (2026-12-20)
const REAL_PLAYERS = [
  { id: 'dimasik', name: 'Димасик', points: 7155, cells: 81 },
  { id: 'proxy', name: 'Прокси', points: 6075, cells: 83 },
  { id: 'zahar', name: 'Захар', points: 5145, cells: 86 },
  { id: 'serhio', name: 'Серхио', points: 4895, cells: 61 },
  { id: 'klyk', name: 'Клык', points: 4055, cells: 110 }, // anomaly: >80 board cells; used as given
  { id: 'malber', name: 'Мальбер', points: 2565, cells: 67 },
  { id: 'malek', name: 'Малек', points: 2325, cells: 67 },
  { id: 'skubi', name: 'Скуби', points: 1940, cells: 33 },
  { id: 'fuzzian', name: 'Фуззян', points: 730, cells: 25 },
];

// Assumptions for activity profiles (MUST be labeled as assumptions)
const ASSUMPTIONS = {
  note: 'Модельный прогноз, НЕ гарантия. Реальные константы очков/кубиков взяты из кода/миграций. Поведение игроков, частота матчей, точность прогнозов, составы, события клеток, награды достижений и ручные операции — допущения.',
  gameDays: [30, 60, 90],
  // Matchday model assumption: 1 matchday per game day, Q=5 regular questions, 1 exact-score question available.
  matchdaysPerGameDay: 1,
  regularQuestionsPerMatchday: 5,
  exactQuestionPerMatchday: 1,
  // lineup model: 4 slots; composition assumption for active players (mixed)
  lineupSlots: 4,
  lineupComposition: ['rare', 'epic', 'common', 'rare'], // assumption
  lineupPositionMix: ['GK', 'DEF', 'MID', 'FWD'], // assumption one per position
  // performance multiplier distribution from corrected 20-match LS sample (decided rows)
  perfByPos: {
    GK:  { x0: 0.0, x1: 0.7162, x1_5: 0.1486, x2: 0.1351 },
    DEF: { x0: 0.0, x1: 0.6848, x1_5: 0.2717, x2: 0.0435 },
    MID: { x0: 0.0, x1: 0.7834, x1_5: 0.1656, x2: 0.0510 },
    FWD: { x0: 0.0, x1: 0.8766, x1_5: 0.0779, x2: 0.0455 },
  },
  newCardCosts: { common: 20, rare: 30, epic: 40, legend: 50 }, // owner-approved B2.1
  oldCardCosts: { common: 10, rare: 20, epic: 30, legend: 40 }, // current
  // dice movement approximation: average roll per tier (uniform)
  avgDice: { wood: 1.5, bronze: 2.0, silver: 2.5, gold: 3.5 },
  // activity/accuracy assumptions per real player (transparent)
  profiles: {
    dimasik: { label: 'активный лидер', activity: 0.90, predictionAcc: 0.58, exactRate: 0.12, lineupRate: 0.95, diceUseRate: 0.95 },
    proxy:   { label: 'активный преследователь', activity: 0.85, predictionAcc: 0.55, exactRate: 0.10, lineupRate: 0.90, diceUseRate: 0.90 },
    zahar:   { label: 'активный преследователь', activity: 0.80, predictionAcc: 0.52, exactRate: 0.09, lineupRate: 0.85, diceUseRate: 0.85 },
    serhio:  { label: 'активный средний', activity: 0.75, predictionAcc: 0.50, exactRate: 0.08, lineupRate: 0.80, diceUseRate: 0.80 },
    klyk:    { label: 'активный средний', activity: 0.75, predictionAcc: 0.50, exactRate: 0.08, lineupRate: 0.80, diceUseRate: 0.80 },
    malber:  { label: 'средний', activity: 0.60, predictionAcc: 0.48, exactRate: 0.07, lineupRate: 0.65, diceUseRate: 0.65 },
    malek:   { label: 'средний', activity: 0.60, predictionAcc: 0.48, exactRate: 0.07, lineupRate: 0.65, diceUseRate: 0.65 },
    skubi:   { label: 'низкая активность', activity: 0.35, predictionAcc: 0.45, exactRate: 0.05, lineupRate: 0.40, diceUseRate: 0.40 },
    fuzzian: { label: 'активный новичок (модель сравнения)', activity: 0.85, predictionAcc: 0.52, exactRate: 0.08, lineupRate: 0.90, diceUseRate: 0.90 },
  },
  // for the explicit "active newbie with comparable activity" comparison
  activeNewbieComparable: { name: 'Активный новичок (0/0, активность как у лидера)', points: 0, cells: 0, activity: 0.90, predictionAcc: 0.58, exactRate: 0.12, lineupRate: 0.95, diceUseRate: 0.95 },
};

const SCENARIOS = {
  A: {
    name: 'A — консервативный',
    catchupPoints: [{ maxGap: 15, mult: 1.0 }, { maxGap: 30, mult: 1.10 }, { maxGap: 45, mult: 1.25 }, { maxGap: 60, mult: 1.50 }, { maxGap: 80, mult: 1.75 }, { maxGap: Infinity, mult: 2.0 }],
    distanceBands: [{ maxGap: 15, extra: 0 }, { maxGap: 30, extra: 1 }, { maxGap: 50, extra: 2 }, { maxGap: Infinity, extra: 3 }],
    diceBankCap: 6, // recommendation
    // daily prediction opportunities (active day) - conservative
    predictionsPerActiveDay: 3,
    qTotal: 5,
  },
  B: {
    name: 'B — сбалансированный (рекомендация)',
    catchupPoints: [{ maxGap: 15, mult: 1.0 }, { maxGap: 30, mult: 1.10 }, { maxGap: 45, mult: 1.25 }, { maxGap: 60, mult: 1.50 }, { maxGap: 80, mult: 1.75 }, { maxGap: Infinity, mult: 2.0 }],
    distanceBands: [{ maxGap: 15, extra: 0 }, { maxGap: 30, extra: 1 }, { maxGap: 50, extra: 2 }, { maxGap: Infinity, extra: 3 }],
    diceBankCap: 6,
    predictionsPerActiveDay: 4,
    qTotal: 5,
  },
  C: {
    name: 'C — ускоренное сокращение (в пределах max)',
    catchupPoints: [{ maxGap: 10, mult: 1.0 }, { maxGap: 25, mult: 1.15 }, { maxGap: 40, mult: 1.35 }, { maxGap: 55, mult: 1.60 }, { maxGap: 75, mult: 1.80 }, { maxGap: Infinity, mult: 2.0 }],
    distanceBands: [{ maxGap: 10, extra: 0 }, { maxGap: 20, extra: 1 }, { maxGap: 35, extra: 2 }, { maxGap: Infinity, extra: 3 }],
    diceBankCap: 6,
    predictionsPerActiveDay: 5,
    qTotal: 5,
  },
};

function makeRng(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let x = Math.imul(t ^ t >>> 15, 1 | t); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
function avgTop3(arr) { const s = [...arr].sort((a, b) => b - a).slice(0, 3); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0; }
function catchupMult(gapPct, sc) { for (const b of sc.catchupPoints) if (gapPct <= b.maxGap) return b.mult; return 2.0; }
function extraDice(gapCells, sc) { for (const b of sc.distanceBands) if (gapCells <= b.maxGap) return b.extra; return 3; }
function rollTier(correct, qTotal) { if (qTotal <= 0) return null; if (correct <= 0) return 'wood'; if (correct * 3 >= qTotal * 2) return 'gold'; if (correct * 3 >= qTotal) return 'silver'; return 'bronze'; }
function avgRoll(tier) { return ({ wood: 1.5, bronze: 2.0, silver: 2.5, gold: 3.5 })[tier] || 0; }
function drawPerf(pos, rng) { const p = ASSUMPTIONS.perfByPos[pos]; const r = rng(); if (r < p.x0) return 0; if (r < p.x0 + p.x1) return 1; if (r < p.x0 + p.x1 + p.x1_5) return 1.5; return 2; }
function drawCorrectCount(qTotal, acc, rng) { let c = 0; for (let i = 0; i < qTotal; i++) if (rng() < acc) c++; return c; }
function roundHalfUp(x) { return Math.floor(x + 0.5); }

function simulateScenario(scKey, withCatchup, opts = {}) {
  const sc = SCENARIOS[scKey];
  const rng = makeRng(20261220 + scKey.charCodeAt(0) * 100 + (withCatchup ? 1 : 0) + (opts.seedOffset || 0));
  const players = REAL_PLAYERS.map(p => ({
    ...p,
    ...ASSUMPTIONS.profiles[p.id],
    startPoints: p.points,
    startCells: p.cells,
    points: p.points,
    cells: p.cells,
    bank: 0,
    totalBasePoints: 0,
    totalAwardedPoints: 0,
    totalPredictionPoints: 0,
    totalCardPoints: 0,
    totalExactPoints: 0,
    totalDiceMoves: 0,
    totalCompDice: 0,
    activeDays: 0,
  }));
  // optional: add comparable active newbie (0/0)
  if (opts.includeComparableNewbie) {
    const n = ASSUMPTIONS.activeNewbieComparable;
    players.push({ id: 'active_newbie_0', name: n.name, startPoints: n.points, startCells: n.cells, points: n.points, cells: n.cells, bank: 0, totalBasePoints: 0, totalAwardedPoints: 0, totalPredictionPoints: 0, totalCardPoints: 0, totalExactPoints: 0, totalDiceMoves: 0, totalCompDice: 0, activeDays: 0, ...n, label: 'активный новичок (сравнение)' });
  }

  const history = [];
  for (let day = 1; day <= 90; day++) {
    const leadersAvgPts = avgTop3(players.filter(p => p.id !== 'active_newbie_0').map(p => p.points));
    const leadersAvgCells = avgTop3(players.filter(p => p.id !== 'active_newbie_0').map(p => p.cells));

    for (const p of players) {
      const active = rng() < p.activity;
      if (!active) continue;
      p.activeDays++;

      const gapPct = leadersAvgPts > 0 ? Math.max(0, (leadersAvgPts - p.points) / leadersAvgPts * 100) : 0;
      const gapCells = Math.max(0, leadersAvgCells - p.cells);
      const mult = withCatchup ? catchupMult(gapPct, sc) : 1.0;

      // predictions
      const preds = Math.max(0, Math.min(sc.predictionsPerActiveDay, Math.round(sc.predictionsPerActiveDay * (0.8 + rng() * 0.4))));
      const correct = Math.min(preds, drawCorrectCount(preds, p.predictionAcc, rng));
      const predBase = correct * REAL.predictionHitPoints;
      const predAward = roundHalfUp(predBase * mult);
      p.points += predAward;
      p.totalPredictionPoints += predAward;
      p.totalBasePoints += predBase;
      p.totalAwardedPoints += predAward;

      // exact score
      if (rng() < p.exactRate) {
        const exBase = REAL.exactScorePoints;
        const exAward = roundHalfUp(exBase * mult);
        p.points += exAward;
        p.totalExactPoints += exAward;
        p.totalBasePoints += exBase;
        p.totalAwardedPoints += exAward;
      }

      // lineup / card bonuses
      const slotsUsed = Math.max(0, Math.min(ASSUMPTIONS.lineupSlots, Math.round(ASSUMPTIONS.lineupSlots * p.lineupRate * (0.85 + rng() * 0.3))));
      for (let i = 0; i < slotsUsed; i++) {
        const pos = ASSUMPTIONS.lineupPositionMix[i % ASSUMPTIONS.lineupPositionMix.length];
        const rarity = ASSUMPTIONS.lineupComposition[i % ASSUMPTIONS.lineupComposition.length];
        const perf = drawPerf(pos, rng);
        const base = ASSUMPTIONS.newCardCosts[rarity] * perf; // using new costs
        const award = roundHalfUp(base * mult);
        p.points += award;
        p.totalCardPoints += award;
        p.totalBasePoints += base;
        p.totalAwardedPoints += award;
      }

      // dice (movement): base dice from matchday + possible exact-score gold
      const qTotal = sc.qTotal;
      const qCorrect = Math.min(qTotal, drawCorrectCount(qTotal, p.predictionAcc, rng));
      const tier = rollTier(qCorrect, qTotal);
      let diceMoves = 0;
      if (tier) { p.bank += 1; } // simplified: 1 base die banked/available
      if (rng() < p.exactRate) { p.bank += 1; } // gold exact-score die (approx)

      // spend dice from bank (useRate)
      const diceToUse = Math.floor(p.bank * p.diceUseRate);
      for (let d = 0; d < diceToUse; d++) {
        // approximate tier mix by using qCorrect tier for base; gold for exact
        const useTier = (d === 0 && tier) ? tier : 'bronze';
        diceMoves += avgRoll(useTier);
      }
      p.bank -= diceToUse;
      p.totalDiceMoves += diceMoves;
      p.cells = Math.min(REAL.boardCells, p.cells + diceMoves);

      // distance compensation
      if (withCatchup) {
        const ex = extraDice(gapCells, sc);
        if (ex > 0) {
          // compensation dice are awarded but bank cap applies
          const canAdd = Math.max(0, sc.diceBankCap - p.bank);
          const add = Math.min(ex, canAdd);
          p.bank += add;
          p.totalCompDice += add;
          // auto-use compensation dice as ordinary dice (approx bronze/wood average not specified; use bronze=2.0)
          let compMoves = 0;
          const compUse = Math.floor(add * p.diceUseRate);
          for (let d = 0; d < compUse; d++) compMoves += avgRoll('bronze');
          p.bank -= compUse;
          p.totalDiceMoves += compMoves;
          p.cells = Math.min(REAL.boardCells, p.cells + compMoves);
        }
      }
    }

    if ([30, 60, 90].includes(day)) {
      const leadersAvgPts = avgTop3(players.filter(p => p.id !== 'active_newbie_0').map(p => p.points));
      const leadersAvgCells = avgTop3(players.filter(p => p.id !== 'active_newbie_0').map(p => p.cells));
      history.push({
        day,
        leadersAvgPts: +leadersAvgPts.toFixed(2),
        leadersAvgCells: +leadersAvgCells.toFixed(2),
        rows: players.map(p => {
          const gapPts = +(leadersAvgPts - p.points).toFixed(2);
          const gapPct = leadersAvgPts > 0 ? +((gapPts / leadersAvgPts) * 100).toFixed(2) : 0;
          const gapCells = +(leadersAvgCells - p.cells).toFixed(2);
          return {
            id: p.id, name: p.name, label: p.label || '',
            startPoints: p.startPoints, startCells: p.startCells,
            points: +p.points.toFixed(2), cells: +p.cells.toFixed(2),
            gapPts, gapPct, gapCells,
            activeDays: p.activeDays,
            totalBasePoints: +p.totalBasePoints.toFixed(2),
            totalAwardedPoints: +p.totalAwardedPoints.toFixed(2),
            totalPredictionPoints: +p.totalPredictionPoints.toFixed(2),
            totalExactPoints: +p.totalExactPoints.toFixed(2),
            totalCardPoints: +p.totalCardPoints.toFixed(2),
            totalCompDice: p.totalCompDice,
            bank: p.bank,
          };
        })
      });
    }
  }
  return { scenario: scKey, withCatchup, history };
}

const results = [];
for (const scKey of ['A', 'B', 'C']) {
  for (const withCatchup of [false, true]) {
    results.push(simulateScenario(scKey, withCatchup, { includeComparableNewbie: true }));
  }
}

const out = { generatedAt: new Date().toISOString(), real: REAL, assumptions: ASSUMPTIONS, scenarios: SCENARIOS, realPlayers: REAL_PLAYERS, results };
fs.writeFileSync(path.join(outDir, 'economy_simulation_real.json'), JSON.stringify(out, null, 2));
console.log('ok');
for (const r of results.filter(x => x.withCatchup && x.scenario === 'B')) {
  for (const h of r.history) {
    console.log('B withCatchup day', h.day, 'leadersAvgPts', h.leadersAvgPts);
    for (const row of h.rows) console.log(' ', row.name, 'pts=', row.points, 'gap%=', row.gapPct, 'cells=', row.cells, 'gapCells=', row.gapCells, 'activeDays=', row.activeDays, 'compDice=', row.totalCompDice);
  }
}
