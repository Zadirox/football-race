import fs from 'node:fs';
import path from 'node:path';
import { evaluatePerformance, B2_CALIBRATED_RULES_V1, normalizeLineupPlayer } from '../../lib/bonus2/performance/index';
import type { PerformancePosition, CardRarity } from '../../lib/bonus2/performance/types';

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'data/bonus2/cache');
const OUT = path.join(ROOT, 'data/bonus2/out/b3_engine_eval_compare.json');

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

const RARITIES: CardRarity[] = ['common','rare','epic','legend'];

function main() {
  const files = walk(CACHE_DIR).filter(f => f.includes('GameLineups') && f.endsWith('.json'));
  const rows: any[] = [];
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
      if (!pos) continue; // same as old eval: skip unknown position
      const normalized = normalizeLineupPlayer(p, { provider: 'sstats_ls', providerMatchId: path.basename(file), rawRef: path.basename(file) });
      // old eval considered rows with stats object present (including some without rating) as part of sample.
      // Keep same inclusion: include all rows where position is known.
      const rarity: CardRarity = 'rare'; // level distribution is rarity-independent
      const ev = evaluatePerformance({ stats: normalized, position: pos, rarity, rules: B2_CALIBRATED_RULES_V1 });
      rows.push({ pos, status: ev.status, maxProvenLevel: ev.maxProvenLevel, provisional: ev.provisionalLevel, baseEligibleProven: ev.baseEligibleProven, topup: ev.calculatedReward?.topupPossible ?? false, finalizable: ev.finalizableNow, blocked: ev.blockedLevels, unknownReasons: ev.unknownReasons, played: normalized.played, minutes: normalized.minutesPlayed });
    }
  }

  function agg(pos: PerformancePosition) {
    const r = rows.filter(x => x.pos === pos);
    const decided = r.filter(x => x.status === 'resolved' || x.status === 'not_participated');
    const pending = r.filter(x => x.status === 'pending_unknown');
    const played = r.filter(x => x.status !== 'not_participated');
    const decidedPlayed = r.filter(x => x.status === 'resolved');
    const counts = { x0:0,x1:0,x1_5:0,x2:0 } as any;
    for (const x of decidedPlayed) counts[x.maxProvenLevel]++;
    const pendingBaseUnknown = pending.filter(x => !x.baseEligibleProven);
    const pendingTopup = pending.filter(x => x.baseEligibleProven);
    const n = r.length; const dp = decidedPlayed.length;
    const pct = (a:number,b:number)=> b? +(a/b*100).toFixed(2):0;
    return {
      n,
      decided: decided.length,
      decidedPct: pct(decided.length,n),
      pending: pending.length,
      pendingPct: pct(pending.length,n),
      pendingBaseUnknown: pendingBaseUnknown.length,
      pendingTopup: pendingTopup.length,
      avgMultiplierDecidedPlayed: dp? +(((counts.x1*1)+(counts.x1_5*1.5)+(counts.x2*2))/dp).toFixed(4):null,
      decidedPlayedDistPct: { x0:pct(counts.x0,dp), x1:pct(counts.x1,dp), x1_5:pct(counts.x1_5,dp), x2:pct(counts.x2,dp) },
      decidedPlayedCounts: counts,
      notPlayed: r.filter(x=>x.status==='not_participated').length,
    };
  }

  const byPos = { GK: agg('GK'), DEF: agg('DEF'), MID: agg('MID'), FWD: agg('FWD') };
  const total = rows.length;
  const summary = { generatedAt: new Date().toISOString(), files: files.length, totalRows: total, byPos,
    note: 'Same 20 cached lineups as B2 eval; uses B3 evaluator with max-proven-level semantics (fixes unknown inflation from old eval).' };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
}
main();
