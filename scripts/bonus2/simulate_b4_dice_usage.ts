import fs from 'node:fs';
import path from 'node:path';
import { evaluatePerformance, normalizeLineupPlayer } from '../../lib/bonus2/performance/index';
import { B4_PERFORMANCE_RULES_V3 } from '../../lib/bonus2/performance/config_v3';
import type { PerformanceRulesConfig, PerformancePosition } from '../../lib/bonus2/performance/types';
import { computeTop3PointsAnchor, computePointsMultiplier, computeCompensatedPoints, selectActiveParticipants, type ActiveParticipant } from '../../lib/bonus2/catchup/points';
import { computeTop3DistanceAnchor, computeDistanceCatchupAward } from '../../lib/bonus2/catchup/distance';
import { DICE_SIDES, rollValue, landingPosition } from '../../lib/game/dice';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'data/bonus2/out/b4_dice_usage_paired_simulation.json');
const CACHE_DIR = path.join(ROOT, 'data/bonus2/cache');
const SEED_BASE = 20260406;
const ROUTE_CAP = 160; // текущий контентный предел (гл.1-2 доступны), как в B4 модели

type Profile = { name: string; points: number; position: number; kind: 'real'|'model_newcomer'; activity: 'active'|'inactive'|'late'; skill: number };
const REAL: Profile[] = [
  { name: 'Саша', points: 4215, position: 111, kind:'real', activity:'active', skill:0.62 },
  { name: 'Малек', points: 4155, position: 108, kind:'real', activity:'active', skill:0.58 },
  { name: 'Макс', points: 3910, position: 109, kind:'real', activity:'active', skill:0.55 },
  { name: 'Марик', points: 3805, position: 108, kind:'real', activity:'active', skill:0.52 },
  { name: 'Ян', points: 3790, position: 106, kind:'real', activity:'active', skill:0.50 },
  { name: 'Андрей', points: 3405, position: 99, kind:'real', activity:'active', skill:0.48 },
  { name: 'Никита', points: 1715, position: 73, kind:'real', activity:'active', skill:0.45 },
  { name: 'Миша', points: 1585, position: 61, kind:'real', activity:'active', skill:0.43 },
  { name: 'Клык', points: 600, position: 110, kind:'real', activity:'inactive', skill:0.40 },
];
const NEWCOMERS: Profile[] = [
  { name: 'Новичок_активный', points: 0, position: 1, kind:'model_newcomer', activity:'active', skill:0.50 },
  { name: 'Новичок_сильный', points: 0, position: 1, kind:'model_newcomer', activity:'active', skill:0.65 },
  { name: 'Новичок_поздний', points: 0, position: 1, kind:'model_newcomer', activity:'late', skill:0.50 },
];

function mulberry32(seed: number) { return function() { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function pick<T>(rnd: () => number, arr: T[]): T { return arr[Math.floor(rnd() * arr.length)]!; }

const POS_MAP: Record<string, PerformancePosition> = {
  Goalkeeper: 'GK', Defender: 'DEF', 'Centre back': 'DEF', Fullback: 'DEF', Wingback: 'DEF',
  Midfielder: 'MID', 'Defensive midfielder': 'MID', 'Central midfielder': 'MID', 'Attacking midfielder': 'MID',
  Forward: 'FWD', Striker: 'FWD', Winger: 'FWD', 'Centre forward': 'FWD',
};

function loadRows() {
  const files = fs.existsSync(CACHE_DIR) ? fs.readdirSync(CACHE_DIR).flatMap(name => {
    const full = path.join(CACHE_DIR, name);
    return fs.statSync(full).isDirectory() ? fs.readdirSync(full).map(f=>path.join(full,f)) : [full];
  }) : [];
  const lineups = files.filter(f => f.includes('lineup') || f.includes('GameLineups')).sort();
  const rows: any[] = [];
  for (const file of lineups) {
    const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
    const players: any[] = [];
    const walkObj = (o:any) => { if(!o) return; if(Array.isArray(o)){for(const v of o) walkObj(v); return;} if(typeof o==='object'){ if('playerId' in o && 'statistics' in o && 'playerName' in o){players.push(o); return;} for(const v of Object.values(o)) walkObj(v);} };
    walkObj(payload?.data ?? payload);
    for (const p of players) {
      const pos = POS_MAP[p.position] ?? null; if (!pos) continue;
      const normalized = normalizeLineupPlayer(p, { provider:'sstats_ls', providerMatchId:path.basename(file), rawRef:path.basename(file) });
      rows.push({ pos, normalized });
    }
  }
  return rows;
}
const ROWS = loadRows();
const byPos = { GK: ROWS.filter(r=>r.pos==='GK'), DEF: ROWS.filter(r=>r.pos==='DEF'), MID: ROWS.filter(r=>r.pos==='MID'), FWD: ROWS.filter(r=>r.pos==='FWD') } as const;

function perfMul(rnd:()=>number, rules: PerformanceRulesConfig|null, rarity:'common'|'rare'|'epic'|'legend') {
  if (!rules) return { mul: 1, level: 'x1_legacy' as const };
  const pos = pick(rnd, ['GK','DEF','MID','FWD'] as const);
  const sample = pick(rnd, byPos[pos] as any[]);
  const ev = evaluatePerformance({ stats: sample.normalized, position: pos, rarity, rules });
  const mul = ev.maxProvenLevel === 'x2' ? 2 : ev.maxProvenLevel === 'x1_5' ? 1.5 : ev.maxProvenLevel === 'x1' ? 1 : 0;
  return { mul, level: ev.maxProvenLevel };
}

type Cube = { tier: 'wood'|'silver'; grantedOnDay: number };
type SimConfig = { days:number; useCompensationDice:boolean; distanceCompensationEnabled:boolean; rollBudgetMode:'unlimited'|'kubycha_winter_pass'; label:string };

const WINTER_PASS_LIMITS = [3,4,3,4,4,5,5] as const; // реальные лимиты Кубыча (дни 1-7), день 8+ без лимита
function dailyRollBudget(position:number, day:number, mode:SimConfig['rollBudgetMode']): number {
  if (mode === 'unlimited') return 999;
  // Кубыч: лимит только в зимней главе (81..160) и только в окне пропуска (дни 1-7). День 8+ = без лимита.
  const inWinterChapter = position >= 81 && position <= 160;
  if (!inWinterChapter) return 999;
  if (day >= 1 && day <= 7) return WINTER_PASS_LIMITS[day-1] ?? 999;
  return 999;
}

function runSim(cfg: SimConfig) {
  const rnd = mulberry32(SEED_BASE + cfg.days); // same seed base per horizon (base events)
  const rndNormal = mulberry32(SEED_BASE + cfg.days + 55555); // отдельный поток обычных бросков для сопоставимости
  const rndComp = mulberry32(SEED_BASE + cfg.days + 99991); // separate deterministic stream for compensation-dice rolls only
  const rules: PerformanceRulesConfig = B4_PERFORMANCE_RULES_V3;
  const profiles = [...REAL, ...NEWCOMERS].map(p => ({
    ...p,
    bank: [] as Cube[],
    bankTotalEarned: 0,
    bankTotalUsed: 0,
    basePointsEarned: 0,
    compensationPointsEarned: 0,
    totalPointsEarned: 0,
    predBase: 0, predComp: 0,
    exactBase: 0, exactComp: 0,
    cardBase: 0, cardComp: 0,
    normalDiceRolls: 0,
    normalSteps: 0,
    normalDiceRollValues: [] as number[],
    normalRollsBlockedByBudget: 0,
    compDiceRolls: 0,
    compSteps: 0,
    compDiceRollValues: [] as number[],
    compRollsBlockedByBudget: 0,
    routeCapHits: 0,
    reachedCapDay: null as number | null,
  }));
  const dayLog: any[] = [];

  for (let day=1; day<=cfg.days; day++) {
    const gameDate = `2026-04-${String(Math.min(day,30)).padStart(2,'0')}`;
    const participants: ActiveParticipant[] = profiles.map(p => {
      const active = p.activity === 'active' ? true : p.activity === 'late' ? day > 30 : false;
      return { profileId: p.name, points: p.points, position: p.position, lastActivityGameDate: active ? gameDate : (p.activity==='inactive' && day===1 ? '2026-03-01' : null) };
    });
    const active = selectActiveParticipants(participants, gameDate, 14);
    const pointsAnchor = computeTop3PointsAnchor(active);
    const distAnchor = computeTop3DistanceAnchor(active);

    for (const p of profiles) {
      const isActive = p.activity === 'active' ? true : p.activity === 'late' ? day > 30 : false;
      if (!isActive) continue;

      // predictions
      const qTotal = 10;
      const answered = qTotal;
      let correct = 0;
      for (let i=0;i<qTotal;i++) if (rnd() < p.skill) correct++;
      const exactHit = rnd() < (p.skill * 0.15);
      const basePred = correct * 10;
      const baseExact = exactHit ? 40 : 0;
      let baseCard = 0;
      if (rnd() < 0.33) {
        const rarity = pick(rnd, ['common','rare','epic','legend'] as const);
        const base = ({common:20,rare:30,epic:40,legend:50} as const)[rarity];
        const perf = perfMul(rnd, rules, rarity);
        baseCard = Math.round(base * perf.mul);
        p.cardBase += base;
      }
      p.predBase += basePred;
      p.exactBase += baseExact;
      p.basePointsEarned += basePred + baseExact + baseCard;

      const mult = computePointsMultiplier(p.points, pointsAnchor).multiplier;
      const compPred = computeCompensatedPoints({ sourceKind:'prediction_hit', basePoints: basePred, multiplier: mult }).compensationPoints;
      const compExact = baseExact > 0 ? computeCompensatedPoints({ sourceKind:'exact_score', basePoints: baseExact, multiplier: mult }).compensationPoints : 0;
      const compCard = baseCard > 0 ? computeCompensatedPoints({ sourceKind:'card_bonus', basePoints: baseCard, multiplier: mult }).compensationPoints : 0;
      const dayComp = compPred + compExact + compCard;
      p.predComp += compPred; p.exactComp += compExact; p.cardComp += compCard;
      p.compensationPointsEarned += dayComp;
      p.totalPointsEarned += basePred + baseExact + baseCard + dayComp;
      p.points += basePred + baseExact + baseCard + dayComp;

      // normal dice from prediction day (simplified model)
      const normalWants = rndNormal() < 0.8 ? 1 : 0; // rough (same stream across scenarios)
      const normalTier = pick(rndNormal, ['wood','bronze','silver','gold'] as const);
      // compensation award (only if distance compensation enabled)
      let grant: Cube[] = [];
      if (cfg.distanceCompensationEnabled) {
        const dist = computeDistanceCatchupAward({
          gameDate, playerPosition: p.position, anchor: distAnchor,
          availablePredictions: qTotal, answeredPredictions: answered,
          unusedCompensationCubesBefore: p.bank.length, hasAnyAvailablePredictions: true,
        });
        for (let i=0;i<dist.reward.silver;i++) grant.push({ tier:'silver', grantedOnDay: day });
        for (let i=0;i<dist.reward.wood;i++) grant.push({ tier:'wood', grantedOnDay: day });
        for (const c of grant) { if (p.bank.length < 6) { p.bank.push(c); p.bankTotalEarned++; } }
      }

      // shared daily roll budget (Kubycha / winter pass) — competition normal vs compensation
      const budget = dailyRollBudget(p.position, day, cfg.rollBudgetMode);
      let budgetLeft = budget;

      // normal rolls (priority 1: base game)
      for (let r=0; r<normalWants; r++) {
        if (p.position >= ROUTE_CAP) { p.routeCapHits++; break; }
        if (budgetLeft <= 0) { p.normalRollsBlockedByBudget++; continue; }
        budgetLeft--;
        const val = rollValue(normalTier, rndNormal);
        p.normalDiceRolls++;
        p.normalSteps += val;
        p.normalDiceRollValues.push(val);
        p.position = landingPosition(p.position, val, ROUTE_CAP);
      }

      // compensation dice (priority 2: uses remaining budget)
      if (cfg.useCompensationDice) {
        while (p.bank.length > 0) {
          if (p.position >= ROUTE_CAP) { p.routeCapHits++; break; }
          if (budgetLeft <= 0) { p.compRollsBlockedByBudget += p.bank.length; break; }
          budgetLeft--;
          const cube = p.bank.shift()!; // FIFO
          const val = rollValue(cube.tier, rndComp);
          p.bankTotalUsed++;
          p.compDiceRolls++;
          p.compSteps += val;
          p.compDiceRollValues.push(val);
          p.position = landingPosition(p.position, val, ROUTE_CAP);
          if (p.position >= ROUTE_CAP && p.reachedCapDay == null) p.reachedCapDay = day;
        }
      } else {
        // no-use scenario: keep cubes in bank (do not roll). This preserves "not rolled" state.
        // To keep RNG stream comparable, do NOT consume rndComp for rolling here.
      }

      if (p.position >= ROUTE_CAP && p.reachedCapDay == null) p.reachedCapDay = day;
    }
  }

  const final = profiles.map(p => ({
    name: p.name, kind: p.kind, activity: p.activity,
    startPoints: (REAL.find(r=>r.name===p.name) ?? NEWCOMERS.find(r=>r.name===p.name)!).points,
    startPosition: (REAL.find(r=>r.name===p.name) ?? NEWCOMERS.find(r=>r.name===p.name)!).position,
    finalPoints: p.points,
    basePointsEarned: p.basePointsEarned,
    compensationPointsEarned: p.compensationPointsEarned,
    totalPointsEarned: p.totalPointsEarned,
    finalPosition: p.position,
    distanceCompCubesEarned: p.bankTotalEarned,
    distanceCompCubesUsed: p.bankTotalUsed,
    bankUnusedEnd: p.bank.length,
    compDiceRolls: p.compDiceRolls,
    compStepsTotal: p.compSteps,
    normalDiceRolls: p.normalDiceRolls,
    normalStepsTotal: p.normalSteps,
    normalDiceRollValues: p.normalDiceRollValues,
    avgNormalRoll: p.normalDiceRollValues.length ? +(p.normalDiceRollValues.reduce((a,b)=>a+b,0)/p.normalDiceRollValues.length).toFixed(3) : null,
    normalRollsBlockedByBudget: p.normalRollsBlockedByBudget,
    compRollsBlockedByBudget: p.compRollsBlockedByBudget,
    avgCompRoll: p.compDiceRollValues.length ? +(p.compDiceRollValues.reduce((a,b)=>a+b,0)/p.compDiceRollValues.length).toFixed(3) : null,
    reachedCapDay: p.reachedCapDay,
    routeCapHits: p.routeCapHits,
  }));
  return { label: cfg.label, days: cfg.days, useCompensationDice: cfg.useCompensationDice, distanceCompensationEnabled: cfg.distanceCompensationEnabled, rollBudgetMode: cfg.rollBudgetMode, rules: B4_PERFORMANCE_RULES_V3.version, routeCap: ROUTE_CAP, players: final };
}


function summarizeControlVsUse(control: ReturnType<typeof runSim>, used: ReturnType<typeof runSim>) {
  const byName = new Map(used.players.map(p => [p.name, p]));
  return control.players.map(p => {
    const u = byName.get(p.name)!;
    return {
      name: p.name,
      startPosition: p.startPosition,
      finalPositionControlNoDistanceComp: p.finalPosition,
      finalPositionWithDistanceCompUsed: u.finalPosition,
      positionDelta: u.finalPosition - p.finalPosition,
      cubesEarned: u.distanceCompCubesEarned,
      cubesUsed: u.distanceCompCubesUsed,
      cubesBlockedByBudget: u.compRollsBlockedByBudget,
      normalRollsControl: p.normalDiceRolls,
      normalRollsUsed: u.normalDiceRolls,
      normalStepsControl: p.normalStepsTotal,
      normalStepsUsed: u.normalStepsTotal,
      avgNormalRollControl: p.avgNormalRoll,
      avgNormalRollUsed: u.avgNormalRoll,
      normalRollsBlockedByBudgetControl: p.normalRollsBlockedByBudget,
      normalRollsBlockedByBudgetUsed: u.normalRollsBlockedByBudget,
      compSteps: u.compStepsTotal,
      avgCompRoll: u.avgCompRoll,
      reachedCapDayControl: p.reachedCapDay,
      reachedCapDayUsed: u.reachedCapDay,
      finalPointsControl: p.finalPoints,
      finalPointsUsed: u.finalPoints,
    };
  });
}

function comparabilityCheck(control: ReturnType<typeof runSim>, used: ReturnType<typeof runSim>) {
  const byName = new Map(used.players.map(p => [p.name, p]));
  return control.players.map(p => {
    const u = byName.get(p.name)!;
    const normalRollsEqual = p.normalDiceRolls === u.normalDiceRolls;
    const normalValuesEqual = JSON.stringify(p.normalDiceRollValues ?? []) === JSON.stringify(u.normalDiceRollValues ?? []);
    return {
      name: p.name,
      normalRollsControl: p.normalDiceRolls,
      normalRollsUsed: u.normalDiceRolls,
      normalRollsEqual,
      normalValuesEqual,
      avgNormalRollControl: p.avgNormalRoll,
      avgNormalRollUsed: u.avgNormalRoll,
      normalStepsControl: p.normalStepsTotal,
      normalStepsUsed: u.normalStepsTotal,
      note: normalRollsEqual && normalValuesEqual
        ? 'обычные броски идентичны (тот же поток RNG и тот же бюджет)'
        : 'есть различие: проверить бюджет/конкуренцию (см. blockedByBudget)',
    };
  });
}

function main() {
  const horizons = [30,60,90] as const;
  const scenarios = horizons.map(days => {
    const controlNoDistanceComp = runSim({ days, useCompensationDice:false, distanceCompensationEnabled:false, rollBudgetMode:'kubycha_winter_pass', label:`v3_${days}d_control_no_distance_comp` });
    const distanceAwardedNoUse = runSim({ days, useCompensationDice:false, distanceCompensationEnabled:true,  rollBudgetMode:'kubycha_winter_pass', label:`v3_${days}d_distance_awarded_not_used` });
    const distanceAwardedUsed  = runSim({ days, useCompensationDice:true,  distanceCompensationEnabled:true,  rollBudgetMode:'kubycha_winter_pass', label:`v3_${days}d_distance_awarded_used` });
    return {
      days,
      controlNoDistanceComp,
      distanceAwardedNoUse,
      distanceAwardedUsed,
      summaryControlVsUsed: summarizeControlVsUse(controlNoDistanceComp, distanceAwardedUsed),
      normalRollComparability: comparabilityCheck(controlNoDistanceComp, distanceAwardedUsed),
    };
  });
  const out = {
    generatedAt: new Date().toISOString(),
    seedBase: SEED_BASE,
    routeCap: ROUTE_CAP,
    winterPassLimitsDays1to7: WINTER_PASS_LIMITS,
    rulesVersion: B4_PERFORMANCE_RULES_V3.version,
    realDiceFaces: DICE_SIDES,
    assumptions: [
      'Контрольный сценарий: distanceCompensationEnabled=false (полное отсутствие дистанционной компенсации: награды не начисляются, банк пуст).',
      'Сравнение: одинаковый seed и одинаковая базовая последовательность событий по горизонту; обычные броски идут в отдельном детерминированном потоке rndNormal.',
      'Реальные ограничения Кубыча: зимняя глава 81..160, окно пропуска дни 1-7 с лимитами [3,4,3,4,4,5,5] бросков/день; день 8+ и вне зимней главы лимит не применяется (999).',
      'Общий лимит бросков общий для обычных и компенсационных кубиков: бюджет дня распределяется по приоритету normal first, затем compensation dice (FIFO из банка). Это моделирует конкуренцию за доступные броски.',
      'Лимиты начисления дистанционной компенсации не менялись: award max 3/день, банк max 6, нет награды без доступных прогнозов, покрытие >=80% (в модели активный игрок отвечает на 10/10).',
      'Кубики не сгорают: при отсутствии использования остаются в банке; при использовании расходуются только фактическим броском.',
      'Потолок маршрута: 160 (текущий доступный контент). При достижении cap движение не применяется.',
      'Проверка сопоставимости обычных бросков: для каждой пары control vs used фиксируются normalRolls/normalValues/avgRoll; различие допускается только если бюджет/конкуренция заблокировали обычный бросок (явно отражено).',
      'Это модельная проверка влияния дистанционной компенсации, не продуктовый серверный расчёт.'
    ],
    scenarios,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log('Wrote', OUT);
  for (const sc of scenarios) {
    console.log(`\n=== ${sc.days} days ===`);
    console.log('name | start | control(no dist comp) | used(dist comp) | delta | cubes earned/used/blocked | normal rolls ctrl/used | avg normal ctrl/used | compSteps');
    for (const r of sc.summaryControlVsUsed) {
      console.log(`${r.name} | ${r.startPosition} | ${r.finalPositionControlNoDistanceComp} | ${r.finalPositionWithDistanceCompUsed} | ${r.positionDelta} | ${r.cubesEarned}/${r.cubesUsed}/${r.cubesBlockedByBudget} | ${r.normalRollsControl}/${r.normalRollsUsed} | ${r.avgNormalRollControl}/${r.avgNormalRollUsed} | ${r.compSteps}`);
    }
  }
}
main();
