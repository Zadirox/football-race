import fs from 'node:fs';
import path from 'node:path';
import { evaluatePerformance, normalizeLineupPlayer } from '../../lib/bonus2/performance/index';
import { B2_CALIBRATED_RULES_V1 } from '../../lib/bonus2/performance/config';
import { B3_1_CANDIDATE_RULES_V2 } from '../../lib/bonus2/performance/config_b3_1_candidate';
import { B4_PERFORMANCE_RULES_V3 } from '../../lib/bonus2/performance/config_v3';
import type { PerformanceRulesConfig, PerformancePosition } from '../../lib/bonus2/performance/types';
import { computeTop3PointsAnchor, computePointsMultiplier, computeCompensatedPoints, selectActiveParticipants, type ActiveParticipant } from '../../lib/bonus2/catchup/points';
import { computeTop3DistanceAnchor, computeDistanceCatchupAward } from '../../lib/bonus2/catchup/distance';

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'data/bonus2/cache');
const OUT = path.join(ROOT, 'data/bonus2/out/b4_simulation_final.json');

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
const byPos = {
  GK: ROWS.filter(r=>r.pos==='GK'),
  DEF: ROWS.filter(r=>r.pos==='DEF'),
  MID: ROWS.filter(r=>r.pos==='MID'),
  FWD: ROWS.filter(r=>r.pos==='FWD'),
} as const;

function perfMul(rnd:()=>number, rules: PerformanceRulesConfig|null, rarity:'common'|'rare'|'epic'|'legend') {
  if (!rules) { // old economy: no performance multiplier, base cost by rarity still applies? old economy used 10/20/30/40
    return { mul: 1, level: 'x1_legacy' as const };
  }
  const pos = pick(rnd, ['GK','DEF','MID','FWD'] as const);
  const sample = pick(rnd, byPos[pos] as any[]);
  const ev = evaluatePerformance({ stats: sample.normalized, position: pos, rarity, rules });
  const mul = ev.maxProvenLevel === 'x2' ? 2 : ev.maxProvenLevel === 'x1_5' ? 1.5 : ev.maxProvenLevel === 'x1' ? 1 : 0;
  return { mul, level: ev.maxProvenLevel };
}

type SimConfig = { days:number; rules: PerformanceRulesConfig|null; catchup:boolean; oldEconomy:boolean; label:string };

function runSim(cfg: SimConfig) {
  const rnd = mulberry32(20260406 + cfg.days); // same seed base per horizon so base events comparable
  const profiles = [...REAL, ...NEWCOMERS].map(p => ({ ...p, bankUnused:0, bankTotalEarned:0, basePointsEarned:0, compensationPointsEarned:0, totalPointsEarned:0, cardBase:0, cardComp:0, predBase:0, predComp:0, exactBase:0, exactComp:0, diceNormal:0, diceComp:0, activeDays:0, finished:false, routeCapHits:0 }));
  const dayLog: any[] = [];

  for (let day=1; day<=cfg.days; day++) {
    const gameDate = `2026-04-${String(Math.min(day,30)).padStart(2,'0')}`; // model calendar label; not real
    // determine active participants (14-day window modeled as "active in current period" for active/late)
    const participants: ActiveParticipant[] = profiles.map(p => {
      const active = p.activity === 'active' ? true : p.activity === 'late' ? day > 30 : false;
      if (active) p.activeDays++;
      return { profileId: p.name, points: p.points, position: p.position, lastActivityGameDate: active ? gameDate : (p.activity==='inactive' && day===1 ? '2026-03-01' : null) };
    });
    const active = selectActiveParticipants(participants, gameDate, 14);
    const pointsAnchor = computeTop3PointsAnchor(active);
    const distAnchor = computeTop3DistanceAnchor(active);

    for (const p of profiles) {
      const isActive = p.activity === 'active' ? true : p.activity === 'late' ? day > 30 : false;
      if (!isActive) continue;
      // predictions: 10 questions/day, skill affects hit rate
      const qTotal = 10;
      const answered = qTotal; // active players answer all in this model
      let correct = 0;
      for (let i=0;i<qTotal;i++) if (rnd() < p.skill) correct++;
      const exactHit = rnd() < (p.skill * 0.15);

      const basePred = correct * 10;
      const baseExact = exactHit ? 40 : 0;
      // one card bonus event per 3 days on average
      let baseCard = 0;
      let perfLevels: string[] = [];
      if (rnd() < 0.33) {
        const rarity = pick(rnd, ['common','rare','epic','legend'] as const);
        const base = cfg.oldEconomy ? ({common:10,rare:20,epic:30,legend:40} as const)[rarity] : ({common:20,rare:30,epic:40,legend:50} as const)[rarity];
        const perf = perfMul(rnd, cfg.rules, rarity);
        baseCard = Math.round(base * perf.mul);
        perfLevels.push(String(perf.level));
        p.cardBase += base; // base before performance multiplier
      } else {
        p.cardBase += 0;
      }

      p.predBase += basePred;
      p.exactBase += baseExact;
      p.basePointsEarned += basePred + baseExact + baseCard;

      let compPred = 0, compExact = 0, compCard = 0;
      if (cfg.catchup) {
        const mult = computePointsMultiplier(p.points, pointsAnchor).multiplier;
        compPred = computeCompensatedPoints({ sourceKind:'prediction_hit', basePoints: basePred, multiplier: mult }).compensationPoints;
        compExact = baseExact > 0 ? computeCompensatedPoints({ sourceKind:'exact_score', basePoints: baseExact, multiplier: mult }).compensationPoints : 0;
        compCard = baseCard > 0 ? computeCompensatedPoints({ sourceKind:'card_bonus', basePoints: baseCard, multiplier: mult }).compensationPoints : 0;
      }
      const dayComp = compPred + compExact + compCard;
      p.predComp += compPred; p.exactComp += compExact; p.cardComp += compCard;
      p.compensationPointsEarned += dayComp;
      p.totalPointsEarned += basePred + baseExact + baseCard + dayComp;
      p.points += basePred + baseExact + baseCard + dayComp;

      // distance: normal dice from prediction day (simplified)
      const normalSteps = rnd() < 0.8 ? (1 + Math.floor(rnd()*4)) : 0; // rough
      // draw comp-use RNG unconditionally to keep event stream identical across scenarios
      const compUseRoll = rnd();
      const compUseStepsRoll = rnd();
      let compCubes = 0;
      if (cfg.catchup) {
        const dist = computeDistanceCatchupAward({
          gameDate, playerPosition: p.position, anchor: distAnchor,
          availablePredictions: qTotal, answeredPredictions: answered,
          unusedCompensationCubesBefore: p.bankUnused, hasAnyAvailablePredictions: true,
        });
        compCubes = dist.reward.total;
        p.bankUnused = dist.bankUnusedAfter;
        p.bankTotalEarned += compCubes;
        // model usage: use one compensation cube occasionally
        if (p.bankUnused > 0 && compUseRoll < 0.35) { p.bankUnused -= 1; p.diceComp += 1 + Math.floor(compUseStepsRoll*4); }
      }
      p.diceNormal += normalSteps;
      const totalSteps = normalSteps; // compensation cubes banked, not auto-rolled (model limitation)
      const newPos = Math.min(160, p.position + totalSteps);
      if (p.position >= 160) p.routeCapHits++;
      p.position = newPos;
      if (p.position >= 160) p.finished = true;
    }
  }

  const final = profiles.map(p => ({
    name: p.name, kind: p.kind, activity: p.activity,
    startPoints: (REAL.find(r=>r.name===p.name) ?? NEWCOMERS.find(r=>r.name===p.name)!).points,
    finalPoints: p.points,
    basePointsEarned: p.basePointsEarned,
    compensationPointsEarned: p.compensationPointsEarned,
    totalPointsEarned: p.totalPointsEarned,
    earnedPredBase: p.predBase, earnedPredComp: p.predComp,
    earnedExactBase: p.exactBase, earnedExactComp: p.exactComp,
    earnedCardComp: p.cardComp,
    finalPosition: p.position,
    distanceCompCubesEarned: p.bankTotalEarned,
    bankUnusedEnd: p.bankUnused,
    routeCapHits: p.routeCapHits,
  }));
  const sum = (k: keyof typeof final[number]) => final.reduce((s,r)=>s+Number(r[k]||0),0);
  return {
    label: cfg.label, days: cfg.days, oldEconomy: cfg.oldEconomy, catchup: cfg.catchup, rules: cfg.rules?.version ?? null,
    totals: { basePointsEarned: sum('basePointsEarned'), compensationPointsEarned: sum('compensationPointsEarned'), totalPointsEarned: sum('totalPointsEarned') },
    players: final,
    note: 'Model simulation. Same seed base per horizon. Compensation cubes are banked (not auto-rolled). Route cap 160 modeled; players at cap marked by routeCapHits.'
  };
}

function main() {
  const horizons = [30,60,90] as const;
  const scenarios: SimConfig[] = [];
  for (const days of horizons) {
    scenarios.push({ days, rules:null, catchup:false, oldEconomy:true, label:`old_economy_${days}d_no_catchup` });
    scenarios.push({ days, rules:B2_CALIBRATED_RULES_V1, catchup:false, oldEconomy:false, label:`v1_${days}d_no_catchup` });
    scenarios.push({ days, rules:B3_1_CANDIDATE_RULES_V2, catchup:false, oldEconomy:false, label:`v2_${days}d_no_catchup` });
    scenarios.push({ days, rules:B4_PERFORMANCE_RULES_V3, catchup:false, oldEconomy:false, label:`v3_${days}d_no_catchup` });
    scenarios.push({ days, rules:B4_PERFORMANCE_RULES_V3, catchup:true, oldEconomy:false, label:`v3_${days}d_with_catchup` });
  }
  const results = scenarios.map(runSim);
  const out = {
    generatedAt: new Date().toISOString(),
    modelLimitations: [
      'Упрощённая модель: не моделирует реальные события клеток/Кубыч/зимний пропуск полностью, только базовые очки и компенсацию.',
      'Одинаковая база случайных событий обеспечивается одинаковым seed на горизонт; сравнение сценариев внутри горизонта корректно для относительного анализа.',
      'Компенсационные кубики начисляются в банк, но не авто-бросаются (ограничение модели).',
      'Реальные 9 участников взяты из входных данных B2.2; модельные новички добавлены для оценки догоняющего эффекта.',
      'Маршрут ограничен 160; при достижении потолка прирост дистанции ограничен (routeCapHits фиксируется).',
    ],
    realParticipants: REAL.map(p=>({name:p.name, points:p.points, position:p.position})),
    scenarios: results,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log('Wrote', OUT);
  for (const r of results.filter(r=>r.days===90)) {
    console.log(r.label, r.totals);
  }
}
main();
