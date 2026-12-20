import fs from 'node:fs';
import path from 'node:path';
import { evaluatePerformance, normalizeLineupPlayer } from '../../lib/bonus2/performance/index';
import { B2_CALIBRATED_RULES_V1 } from '../../lib/bonus2/performance/config';
import { B3_1_CANDIDATE_RULES_V2 } from '../../lib/bonus2/performance/config_b3_1_candidate';
import type { PerformancePosition, CardRarity, PerformanceRulesConfig } from '../../lib/bonus2/performance/types';

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'data/bonus2/cache');
const OUT = path.join(ROOT, 'data/bonus2/out/b3_1_calibration_report.json');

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

type Row = { file: string; pos: PerformancePosition; rarity: CardRarity; ev: any; played: boolean; minutes: number | null };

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
      rows.push({ file: path.basename(file), pos, rarity, ev, played: normalized.played === true, minutes: normalized.minutesPlayed });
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
  const bonusEarners = (counts.x1 ?? 0) + (counts.x1_5 ?? 0) + (counts.x2 ?? 0); // earned bonus (x1+)
  const pendingBaseUnknown = pending.filter(x => !x.ev.baseEligibleProven);
  const pendingTopup = pending.filter(x => x.ev.baseEligibleProven);
  const provisional = pendingTopup; // provisional safe award exists, higher level unknown
  return {
    n: r.length,
    notPlayed: notPlayed.length,
    decided: decided.length,
    decidedPct: pct(decided.length, r.length),
    pending: pending.length,
    pendingPct: pct(pending.length, r.length),
    manualReview: manual.length,
    manualReviewPct: pct(manual.length, r.length),
    fullyDetermined: decided.length - notPlayed.length + notPlayed.length, // resolved or not_participated (both determined)
    fullyDeterminedExclNotPlayed: decidedPlayed.length,
    provisionalTopup: provisional.length,
    provisionalTopupPct: pct(provisional.length, r.length),
    baseUnknown: pendingBaseUnknown.length,
    baseUnknownPct: pct(pendingBaseUnknown.length, r.length),
    decidedPlayedDenom: decidedPlayed.length,
    decidedPlayedCounts: counts,
    decidedPlayedDistPct: {
      x0: pct(counts.x0 ?? 0, decidedPlayed.length),
      x1: pct(counts.x1 ?? 0, decidedPlayed.length),
      x1_5: pct(counts.x1_5 ?? 0, decidedPlayed.length),
      x2: pct(counts.x2 ?? 0, decidedPlayed.length),
    },
    bonusEarnersDenom: bonusEarners,
    bonusEarnersDistPct: {
      x1: pct(counts.x1 ?? 0, bonusEarners),
      x1_5: pct(counts.x1_5 ?? 0, bonusEarners),
      x2: pct(counts.x2 ?? 0, bonusEarners),
    },
    avgMultiplierDecidedPlayed: decidedPlayed.length
      ? +(((counts.x1 ?? 0) * 1 + (counts.x1_5 ?? 0) * 1.5 + (counts.x2 ?? 0) * 2) / decidedPlayed.length).toFixed(4)
      : null,
  };
}

function summarize(rows: Row[], label: string) {
  return {
    label,
    totalRows: rows.length,
    byPos: {
      GK: agg(rows, 'GK'),
      DEF: agg(rows, 'DEF'),
      MID: agg(rows, 'MID'),
      FWD: agg(rows, 'FWD'),
    },
  };
}

function main() {
  const files = walk(CACHE_DIR).filter(f => f.includes('GameLineups') && f.endsWith('.json')).sort();
  if (files.length === 0) throw new Error('No lineup cache files found');
  const mid = Math.ceil(files.length / 2);
  const calibFiles = files.slice(0, mid);
  const validFiles = files.slice(mid);

  const variants: Array<{ name: string; rules: PerformanceRulesConfig }> = [
    { name: 'v1_baseline_b2_calibrated', rules: B2_CALIBRATED_RULES_V1 },
    { name: 'v2_candidate_b3_1', rules: B3_1_CANDIDATE_RULES_V2 },
  ];

  const report: any = {
    generatedAt: new Date().toISOString(),
    sample: {
      filesTotal: files.length,
      calibrationFiles: calibFiles.map(f => path.basename(f)),
      validationFiles: validFiles.map(f => path.basename(f)),
      splitMethod: 'deterministic sorted filename split (first half calibration, second half validation)',
      note: 'Only 20 cached lineup files available in isolated copy. No new API calls made. Extended sample requires O-B2-004 clearance and controlled fetch.',
    },
    variants: {},
  };

  for (const v of variants) {
    const all = collectRows(files, v.rules);
    const cal = collectRows(calibFiles, v.rules);
    const val = collectRows(validFiles, v.rules);
    report.variants[v.name] = {
      rulesVersion: v.rules.version,
      status: v.rules.status,
      notes: v.rules.notes,
      full: summarize(all, 'full'),
      calibration: summarize(cal, 'calibration'),
      validation: summarize(val, 'validation'),
    };
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ out: OUT, files: files.length, variants: Object.keys(report.variants) }));

  // Console summary for quick read
  for (const [name, v] of Object.entries<any>(report.variants)) {
    console.log(`\n=== ${name} (${v.rulesVersion}) ===`);
    for (const split of ['full', 'validation']) {
      console.log(`  [${split}]`);
      for (const pos of ['GK', 'DEF', 'MID', 'FWD']) {
        const p = v[split].byPos[pos];
        console.log(`    ${pos} N=${p.n} notPlayed=${p.notPlayed} decidedPlayed=${p.decidedPlayedDenom} pending=${p.pending} baseUnknown=${p.baseUnknown} topup=${p.provisionalTopup} manual=${p.manualReview} | decidedPlayed x0/x1/x1.5/x2 = ${p.decidedPlayedCounts.x0}/${p.decidedPlayedCounts.x1}/${p.decidedPlayedCounts.x1_5}/${p.decidedPlayedCounts.x2} (${p.decidedPlayedDistPct.x0}/${p.decidedPlayedDistPct.x1}/${p.decidedPlayedDistPct.x1_5}/${p.decidedPlayedDistPct.x2}%) | bonusEarners x1/x1.5/x2 = ${p.bonusEarnersDistPct.x1}/${p.bonusEarnersDistPct.x1_5}/${p.bonusEarnersDistPct.x2}% (denom=${p.bonusEarnersDenom})`);
      }
    }
  }
}

main();
