// @ts-nocheck -- operational script; isolated contour only.
import fs from 'node:fs';
import path from 'node:path';
import { closeDb, db } from '../../lib/db';
import { applyBonus2Package, assertLocalTestDatabase, type ApplyPackage } from '../../lib/bonus2/apply/accrual-apply';
import { CATCHUP_POINTS_RULES_VERSION } from '../../lib/bonus2/catchup/points';
import { CATCHUP_DISTANCE_RULES_VERSION } from '../../lib/bonus2/catchup/distance';

type Args = { mode: string; confirm: boolean; packageJson?: string; demo: boolean; databaseUrl?: string };

function parseArgs(argv: string[]): Args {
  const out: Args = { mode: '', confirm: false, demo: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--mode') { out.mode = v ?? ''; i++; }
    else if (a === '--confirm-apply') { out.confirm = true; }
    else if (a === '--package-json') { out.packageJson = v; i++; }
    else if (a === '--database-url') { out.databaseUrl = v; i++; }
    else if (a === '--demo') { out.demo = true; }
    else if (a === '--help' || a === '-h') {
      console.log(`Usage: tsx scripts/bonus2/run_b7_apply.ts --mode apply|shadow --confirm-apply [--package-json <path> | --demo] [--database-url <url>]
Safety: local test DB only (footballrace_regression* / b7_2_* / b4_acceptance_* on localhost). No production.`);
      process.exit(0);
    }
  }
  return out;
}

function die(msg: string): never { console.error(`ERROR: ${msg}`); process.exit(2); }

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const mode = args.mode === 'apply' ? 'enabled' : args.mode;
  if (mode !== 'enabled' && mode !== 'shadow') die('mode must be apply|enabled|shadow');
  if (!args.confirm) die('explicit confirmation required (--confirm-apply)');
  if (process.env.B7_APPLY_ENABLED === 'false') die('B7_APPLY_ENABLED=false');
  if (!!args.packageJson === args.demo) die('provide exactly one: --package-json <path> OR --demo');

  const databaseUrl = args.databaseUrl || process.env.DATABASE_URL || '';
  if (!databaseUrl) die('DATABASE_URL is required');
  // Hard guard before any DB work.
  const dbInfo = assertLocalTestDatabase(databaseUrl);
  if (args.databaseUrl) process.env.DATABASE_URL = args.databaseUrl;

  const sql = db();
  try {
    let pkg: ApplyPackage;
    if (args.packageJson) {
      pkg = JSON.parse(fs.readFileSync(path.resolve(args.packageJson), 'utf8')) as ApplyPackage;
    } else {
      // Controlled demo package. Creates isolated ids; caller should seed season/profile first or use existing demo.
      pkg = JSON.parse(fs.readFileSync(path.resolve('data/bonus2/out/b7_apply_demo_package.json'), 'utf8')) as ApplyPackage;
    }

    // Print before balances
    const targets = [...new Set(pkg.pointsCompensations.map((p) => `${p.seasonId}|${p.profileId}`))];
    for (const t of targets) {
      const [seasonId, profileId] = t.split('|');
      const [b] = await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
      console.log(`BEFORE season=${seasonId} profile=${profileId} balance=${b?.balance ?? 0}`);
    }

    const result = await applyBonus2Package(sql, pkg, { mode: mode as any, databaseUrl, actor: 'b7_apply_cli' });
    console.log(JSON.stringify(result, null, 2));

    for (const t of targets) {
      const [seasonId, profileId] = t.split('|');
      const rows = await sql<any[]>`select kind, points, ref_table, ref_id::text as ref_id from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid order by created_at, kind`;
      console.log(`AFTER_EVENTS season=${seasonId} profile=${profileId} count=${rows.length}`);
      for (const r of rows) console.log(`  - ${r.kind} points=${r.points} ref=${r.ref_table}:${r.ref_id}`);
      const [b] = await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
      console.log(`AFTER_BALANCE season=${seasonId} profile=${profileId} balance=${b?.balance ?? 0}`);
    }
  } finally {
    await closeDb();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
