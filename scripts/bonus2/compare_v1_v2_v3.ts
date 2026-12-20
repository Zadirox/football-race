import fs from 'node:fs';
import path from 'node:path';
import { evaluatePerformance, normalizeLineupPlayer } from '../../lib/bonus2/performance/index';
import { B2_CALIBRATED_RULES_V1 } from '../../lib/bonus2/performance/config';
import { B3_1_CANDIDATE_RULES_V2 } from '../../lib/bonus2/performance/config_b3_1_candidate';
import { B4_PERFORMANCE_RULES_V3 } from '../../lib/bonus2/performance/config_v3';
import type { PerformancePosition, CardRarity, PerformanceRulesConfig } from '../../lib/bonus2/performance/types';

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'data/bonus2/cache');
const OUT = path.join(ROOT, 'data/bonus2/out/b4_v1_v2_v3_compare.json');

function walk(d: string): string[] {
  if (!fs.existsSync(d)) return [];
  let out: string[] = [];
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name);
    if (e.isDirectory()) out = out.concat(walk(full)); else out.push(full);
  }
  return out;
}
function readJson(p: string): any { return JSON.parse(fs.readFileSync(p, 'utf8')); }

const POS_MAP: Record<string, PerformancePosition> = {
  Goalkeeper: 'GK', Defender: 'DEF', 'Centre back': 'DEF', Fullback: 'DEF', Wingback: 'DEF',
  Midfielder: 'MID', 'Defensive midfielder': 'MID', 'Central midfielder': 'MID', 'Attacking midfielder': 'MID',
  Forward: 'FWD', Striker: 'FWD', Winger: 'FWD', 'Centre forward': 'FWD',
};

type Row = { file: string; pos: PerformancePosition; rarity: CardRarity; ev: any };

function collectRows(files: string[], rules: PerformanceRulesConfig): Row[] {
  const rows: Row[] = [];
  for (const file of files) {
    const payload = readJson(file);
    const players: any[] = [];
    const walkObj = (o: any) => {
      if (!o) return;
      if (Array.isArray(o)) { for (const v of o) walkObj(v); return; }
      if (typeof o === 'object') {
        if ('playerId' in o && 'statistics' in o && 'playerName' in o) { players.push(o); return; }
        for (const v of Object.values(o)) walkObj(v);
      }
    };
    walkObj(payload?.data ?? payload);
    for (const p of players) {
      const pos = POS_MAP[p.position] ?? null;
      if (!pos) continue;
      const normalized = normalizeLineupPlayer(p, { provider: 'sstats_ls', providerMatchId: path.basename(file), rawRef: path.basename(file) });
      const rarity: CardRarity = 'rare';
      const ev = evaluatePerformance({ stats: normalized, position: pos, rarity, rules });
      rows.push({ file: path.basename(file), pos, rarity, ev });
    }
  }
  return rows;
}

function pct(a: number, b: number) { return b ? +(a / b * 100).toFixed(2) : 0; }

function agg(rows: Row[], pos: PerformancePosition) {
  const r = rows.filter(x => x.pos === pos);
  const notPlayed = r.filter(x => x.ev.status === 'not_participated');
  const decided = r.filter(x => x.ev.status === 'resolved' || x.ev.status === 'not_participated');
  const pending = r.filter(x => x.ev.status === 'pending_unknown');
  const manual = r.filter(x => x.ev.status === 'manual_review');
  const decidedPlayed = r.filter(x => x.ev.status === 'resolved');
  const counts = { x0: 0, x1: 0, x1_5: 0, x2: 0 } as Record<string, number>;
  for (const x of decidedPlayed) counts[x.ev.maxProvenLevel] = (counts[x.ev.maxProvenLevel] ?? 0) + 1;
  const bonusEarners = (counts.x1 ?? 0) + (counts.x1_5 ?? 0) + (counts.x2 ?? 0);
  const pendingBaseUnknown = pending.filter(x => !x.ev.baseEligibleProven);
  const pendingTopup = pending.filter(x => x.ev.baseEligibleProven);
  const avgMultiplierDecidedPlayed = decidedPlayed.length
    ? +(((counts.x1 ?? 0) * 1 + (counts.x1_5 ?? 0) * 1.5 + (counts.x2 ?? 0) * 2) / decidedPlayed.length).toFixed(4)
    : null;
  const avgMultiplierBonusEarners = bonusEarners
    ? +(((counts.x1 ?? 0) * 1 + (counts.x1_5 ?? 0) * 1.5 + (counts.x2 ?? 0) * 2) / bonusEarners).toFixed(4)
    : null;
  return {
    n: r.length,
    notPlayed: notPlayed.length,
    decidedPlayedDenom: decidedPlayed.length,
    pending: pending.length,
    pendingPct: pct(pending.length, r.length),
    manualReview: manual.length,
    baseUnknown: pendingBaseUnknown.length,
    provisionalTopup: pendingTopup.length,
    decidedPlayedCounts: counts,
    bonusEarnersDenom: bonusEarners,
    bonusEarnersDistPct: {
      x1: pct(counts.x1 ?? 0, bonusEarners),
      x1_5: pct(counts.x1_5 ?? 0, bonusEarners),
      x2: pct(counts.x2 ?? 0, bonusEarners),
    },
    decidedPlayedDistPct: {
      x0: pct(counts.x0 ?? 0, decidedPlayed.length),
      x1: pct(counts.x1 ?? 0, decidedPlayed.length),
      x1_5: pct(counts.x1_5 ?? 0, decidedPlayed.length),
      x2: pct(counts.x2 ?? 0, decidedPlayed.length),
    },
    avgMultiplierDecidedPlayed,
    avgMultiplierBonusEarners,
  };
}

function summarize(rows: Row[], label: string, version: string) {
  const byPos = {
    GK: agg(rows, 'GK'),
    DEF: agg(rows, 'DEF'),
    MID: agg(rows, 'MID'),
    FWD: agg(rows, 'FWD'),
  } as const;
  const all = (['GK', 'DEF', 'MID', 'FWD'] as const).flatMap((p) => rows.filter((r) => r.pos === p));
  const totalDecidedPlayed = all.filter(x => x.ev.status === 'resolved').length;
  const totalBonusEarners = all.filter(x => x.ev.status === 'resolved' && x.ev.maxProvenLevel !== 'x0').length;
  const sumMul = all.filter(x => x.ev.status === 'resolved').reduce((s, x) => s + ({ x0: 0, x1: 1, x1_5: 1.5, x2: 2 } as any)[x.ev.maxProvenLevel], 0);
  const economy = {
    avgMultiplierDecidedPlayed: totalDecidedPlayed ? +(sumMul / totalDecidedPlayed).toFixed(4) : null,
    avgPointsPerDecidedPlayedByRarity: {
      common: totalDecidedPlayed ? +((sumMul * 20) / totalDecidedPlayed).toFixed(4) : null,
      rare: totalDecidedPlayed ? +((sumMul * 30) / totalDecidedPlayed).toFixed(4) : null,
      epic: totalDecidedPlayed ? +((sumMul * 40) / totalDecidedPlayed).toFixed(4) : null,
      legend: totalDecidedPlayed ? +((sumMul * 50) / totalDecidedPlayed).toFixed(4) : null,
    },
    avgPointsPerBonusEarnerByRarity: {
      common: totalBonusEarners ? +((sumMul * 20) / totalBonusEarners).toFixed(4) : null,
      rare: totalBonusEarners ? +((sumMul * 30) / totalBonusEarners).toFixed(4) : null,
      epic: totalBonusEarners ? +((sumMul * 40) / totalBonusEarners).toFixed(4) : null,
      legend: totalBonusEarners ? +((sumMul * 50) / totalBonusEarners).toFixed(4) : null,
    },
  };
  return { label, version, totalRows: rows.length, byPos, economy };
}

function main() {
  const files = walk(CACHE_DIR).filter(f => f.includes('lineup') || f.includes('GameLineups')).sort();
  if (!files.length) {
    console.error('No cached lineup files found in', CACHE_DIR);
    process.exit(1);
  }
  const variants = [
    { label: 'v1_baseline_b2_calibrated', version: B2_CALIBRATED_RULES_V1.version, rules: B2_CALIBRATED_RULES_V1 },
    { label: 'v2_candidate_b3_1', version: B3_1_CANDIDATE_RULES_V2.version, rules: B3_1_CANDIDATE_RULES_V2 },
    { label: 'v3_owner_approved_b4', version: B4_PERFORMANCE_RULES_V3.version, rules: B4_PERFORMANCE_RULES_V3 },
  ];

  const report: any = {
    generatedAt: new Date().toISOString(),
    note: 'Dry-run comparison on the same cached lineup sample. No new SSTATS requests. No production accrual.',
    cacheFiles: files.map(f => path.basename(f)),
    variants: {},
  };
  for (const v of variants) {
    const rows = collectRows(files, v.rules);
    report.variants[v.label] = summarize(rows, v.label, v.version);
  }

  // delta v3 vs v2
  const d: any = {};
  for (const pos of ['GK', 'DEF', 'MID', 'FWD'] as const) {
    const a = report.variants.v2_candidate_b3_1.byPos[pos];
    const b = report.variants.v3_owner_approved_b4.byPos[pos];
    d[pos] = {
      x1: +(b.bonusEarnersDistPct.x1 - a.bonusEarnersDistPct.x1).toFixed(2),
      x1_5: +(b.bonusEarnersDistPct.x1_5 - a.bonusEarnersDistPct.x1_5).toFixed(2),
      x2: +(b.bonusEarnersDistPct.x2 - a.bonusEarnersDistPct.x2).toFixed(2),
      avgMultiplierDecidedPlayedDelta: +(Number(b.avgMultiplierDecidedPlayed ?? 0) - Number(a.avgMultiplierDecidedPlayed ?? 0)).toFixed(4),
    };
  }
  report.delta_v3_minus_v2_bonusEarnersPct = d;
  report.economyDelta_v3_minus_v2 = {
    avgMultiplierDecidedPlayedDelta: +(Number(report.variants.v3_owner_approved_b4.economy.avgMultiplierDecidedPlayed ?? 0) - Number(report.variants.v2_candidate_b3_1.economy.avgMultiplierDecidedPlayed ?? 0)).toFixed(4),
    avgPointsPerDecidedPlayedByRarityDelta: Object.fromEntries(['common', 'rare', 'epic', 'legend'].map(r => [r, +((report.variants.v3_owner_approved_b4.economy.avgPointsPerDecidedPlayedByRarity as any)[r] - (report.variants.v2_candidate_b3_1.economy.avgPointsPerDecidedPlayedByRarity as any)[r]).toFixed(4)])),
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log('Wrote', OUT);
  console.log(JSON.stringify({ files: files.length, totalRows: report.variants.v3_owner_approved_b4.totalRows, economyDelta: report.economyDelta_v3_minus_v2 }, null, 2));
}

main();
