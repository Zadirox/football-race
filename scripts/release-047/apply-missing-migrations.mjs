#!/usr/bin/env node
/**
 * RELEASE 04.7 вЂ” РІРѕСЃРїСЂРѕРёР·РІРѕРґРёРјРѕРµ РїСЂРёРјРµРЅРµРЅРёРµ РЅРµРґРѕСЃС‚Р°СЋС‰РёС… РјРёРіСЂР°С†РёР№ F4.3.1 РЅР° production-Р‘Р”.
 *
 * РљРѕРЅС„Р»РёРєС‚ 0020:
 * - Р’ production СѓР¶Рµ РїСЂРёРјРµРЅС‘РЅ original: 0020_resolve_only_computable_questions.sql (СЌС„С„РµРєС‚ РµСЃС‚СЊ РІ Р‘Р”).
 * - Р’ F4.3.1 РЅРѕРјРµСЂ 0020 Р·Р°РЅСЏС‚ С„Р°Р№Р»РѕРј 0020_season_routes.sql (РґСЂСѓРіРѕР№ С€Р°Рі).
 * Р­С‚РѕС‚ СЃРєСЂРёРїС‚ РќР• РїСЂРёРјРµРЅСЏРµС‚ original 0020 РїРѕРІС‚РѕСЂРЅРѕ. РћРЅ РїСЂРёРјРµРЅСЏРµС‚ F4.3.1 0020_season_routes + 0021..0044 + 0045.
 *
 * Р‘РµР·РѕРїР°СЃРЅРѕСЃС‚СЊ:
 * - РџРµСЂРµРґ Р·Р°РїСѓСЃРєРѕРј РћР‘РЇР—РђРўР•Р›Р¬РќРћ Р·Р°Р±Р»РѕРєРёСЂРѕРІР°С‚СЊ Р±РѕРµРІС‹Рµ cron/С„РѕРЅРѕРІС‹Рµ Р·Р°РґР°С‡Рё Рё РёРіСЂРѕРІС‹Рµ Р·Р°РїРёСЃРё (СЃРј. RELEASE_RUNBOOK_047.md).
 * - РњРёРіСЂР°С†РёРё 0038..0044 Рё 0045 РґРѕР»Р¶РЅС‹ РїСЂРёРјРµРЅСЏС‚СЊСЃСЏ РѕРґРЅРёРј РЅРµРїСЂРµСЂС‹РІРЅС‹Рј РїСЂРѕРіРѕРЅРѕРј (0045 РёСЃРїСЂР°РІР»СЏРµС‚ СЂРµРіСЂРµСЃСЃ rpc_resolve_matchday РёР· 0038).
 * - РЎРєСЂРёРїС‚ РёРґРµРјРїРѕС‚РµРЅС‚РµРЅ РїРѕ РїСЂРѕРІРµСЂСЏРµРјС‹Рј РѕР±СЉРµРєС‚Р°Рј; РїСЂРё РѕС€РёР±РєРµ РѕСЃС‚Р°РЅР°РІР»РёРІР°РµС‚СЃСЏ Рё РїРµС‡Р°С‚Р°РµС‚ СЃР»РµРґСѓСЋС‰РёР№ С€Р°Рі.
 *
 * РСЃРїРѕР»СЊР·РѕРІР°РЅРёРµ:
 *   node scripts/release-047/apply-missing-migrations.mjs --db "$DATABASE_URL" [--dry-run]
 *   node scripts/release-047/apply-missing-migrations.mjs --db "$DATABASE_URL" --psql "E:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe"
 *
 * РќРёС‡РµРіРѕ РЅРµ РїРµС‡Р°С‚Р°РµС‚ СЃРµРєСЂРµС‚С‹ (URL РјР°СЃРєРёСЂСѓРµС‚СЃСЏ).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
function arg(name, def = null) {
  const i = args.indexOf(name);
  if (i === -1) return def;
  return args[i + 1] ?? def;
}
const dryRun = args.includes('--dry-run');
const reconcileSecurity = args.includes('--reconcile-security');
const SECURITY_RECONCILE_IDS = new Set(['0026_local_frontend_guards','0043_recalculate_matchday_refresh_answers','0045_resolve_matchday_computable_only_fix']);
const dbUrl = arg('--db') || process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
const psql = arg('--psql') || process.env.PSQL_BIN || 'psql';
const migrationsDir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../supabase/migrations');

if (!dbUrl) {
  console.error('ERROR: РЅСѓР¶РµРЅ --db <DATABASE_URL> РёР»Рё env SUPABASE_DB_URL/DATABASE_URL');
  process.exit(2);
}

function mask(url) {
  try { const u = new URL(url); if (u.password) u.password = '***'; return u.toString(); } catch { return '<db>'; }
}

function psqlRun(sql, opts = {}) {
  const r = spawnSync(psql, [dbUrl, '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], { encoding: 'utf8', ...opts });
  return r;
}
function psqlFile(file) {
  const r = spawnSync(psql, [dbUrl, '-v', 'ON_ERROR_STOP=1', '-f', file], { encoding: 'utf8' });
  return r;
}

function q1(sql) {
  const r = psqlRun(sql);
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || '').trim().slice(-400));
  return (r.stdout || '').trim();
}

const MIGRATIONS = [
  { file: '0020_season_routes.sql', id: '0020_season_routes',
    check: "select count(*) from information_schema.columns where table_schema='public' and table_name='seasons' and column_name='route_version';",
    expect: '1', reason: 'seasons.route_version' },
  { file: '0021_winter_trial_progress.sql', id: '0021_winter_trial_progress',
    check: "select to_regclass('public.winter_trial_attempts') is not null;", expect: 't', reason: 'winter_trial_attempts' },
  { file: '0022_winter_trial_discoveries.sql', id: '0022_winter_trial_discoveries',
    check: "select to_regclass('public.winter_trial_discoveries') is not null;", expect: 't', reason: 'winter_trial_discoveries' },
  { file: '0023_season_promotion_claims.sql', id: '0023_season_promotion_claims',
    check: "select to_regclass('public.season_promotion_claims') is not null;", expect: 't', reason: 'season_promotion_claims' },
  { file: '0024_season_tactical_items.sql', id: '0024_season_tactical_items',
    check: "select to_regclass('public.season_tactical_items') is not null;", expect: 't', reason: 'season_tactical_items' },
  { file: '0025_winter_aura_equipment.sql', id: '0025_winter_aura_equipment',
    check: "select to_regclass('public.winter_aura_equipment') is not null;", expect: 't', reason: 'winter_aura_equipment' },
  { file: '0026_local_frontend_guards.sql', id: '0026_local_frontend_guards',
    check: "select (to_regclass('public.season_snapshot_cache') is not null) and exists (select 1 from information_schema.columns where table_schema='public' and table_name='season_snapshot_cache' and column_name='updated_at') and exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles_self_insert' and coalesce(with_check,'') like '%role%') and has_table_privilege('service_role','public.season_snapshot_cache','insert') and not has_table_privilege('anon','public.season_snapshot_cache','select');",
    expect: 't', reason: 'season_snapshot_cache + policy/grants reconciled' },
  { file: '0027_winter_cosmetic_ownership.sql', id: '0027_winter_cosmetic_ownership',
    check: "select to_regclass('public.winter_cosmetic_grants') is not null;", expect: 't', reason: 'winter_cosmetic_grants' },
  { file: '0028_game_update_releases.sql', id: '0028_game_update_releases',
    check: "select to_regclass('public.game_update_releases') is not null;", expect: 't', reason: 'game_update_releases' },
  { file: '0029_game_update_seen.sql', id: '0029_game_update_seen',
    check: "select to_regclass('public.game_update_seen') is not null;", expect: 't', reason: 'game_update_seen' },
  { file: '0030_winter_arrival_ack.sql', id: '0030_winter_arrival_ack',
    check: "select to_regclass('public.season_chapter_arrival_ack') is not null;", expect: 't', reason: 'season_chapter_arrival_ack' },
  { file: '0031_game_update_auto_show_claim.sql', id: '0031_game_update_auto_show_claim',
    check: "select to_regclass('public.game_update_auto_show_claims') is not null;", expect: 't', reason: 'game_update_auto_show_claims' },
  { file: '0032_triumph_chests.sql', id: '0032_triumph_chests',
    check: "select to_regclass('public.triumph_chests') is not null;", expect: 't', reason: 'triumph_chests' },
  { file: '0033_triumph_chest_pack_support.sql', id: '0033_triumph_chest_pack_support',
    check: "select count(*) from information_schema.columns where table_schema='public' and table_name='pack_grants' and column_name='triumph_chest_id';",
    expect: '1', reason: 'pack_grants.triumph_chest_id' },
  { file: '0034_tactical_pending_queue.sql', id: '0034_tactical_pending_queue',
    check: "select to_regclass('public.season_tactical_pending') is not null;", expect: 't', reason: 'season_tactical_pending' },
  { file: '0035_mandatory_cosmetic_bonus_receipts.sql', id: '0035_mandatory_cosmetic_bonus_receipts',
    check: "select to_regclass('public.winter_mandatory_cosmetic_bonus_receipts') is not null;", expect: 't', reason: 'winter_mandatory_cosmetic_bonus_receipts' },
  { file: '0036_triumph_achievement_accounting.sql', id: '0036_triumph_achievement_accounting',
    check: "select to_regclass('public.triumph_achievement_launch') is not null;", expect: 't', reason: 'triumph_achievement_launch' },
  { file: '0037_triumph_day_award_finalize.sql', id: '0037_triumph_day_award_finalize',
    check: "select count(*) from information_schema.columns where table_schema='public' and table_name='triumph_achievement_day_awards' and column_name='finalized_at';",
    expect: '1', reason: 'triumph_achievement_day_awards.finalized_at' },
  { file: '0038_triumph_matchday_ingest_jobs.sql', id: '0038_triumph_matchday_ingest_jobs',
    check: "select to_regclass('public.triumph_matchday_ingest_jobs') is not null;", expect: 't', reason: 'triumph_matchday_ingest_jobs' },
  { file: '0039_tactical_application.sql', id: '0039_tactical_application',
    check: "select to_regclass('public.season_tactical_actions') is not null;", expect: 't', reason: 'season_tactical_actions' },
  { file: '0040_new_year_2027_campaign.sql', id: '0040_new_year_2027_campaign',
    check: "select to_regclass('public.new_year_campaign_config') is not null;", expect: 't', reason: 'new_year_campaign_config' },
  { file: '0041_triumph_chests_details.sql', id: '0041_triumph_chests_details',
    check: "select count(*) from information_schema.columns where table_schema='public' and table_name='triumph_chests' and column_name='details';",
    expect: '1', reason: 'triumph_chests.details' },
  { file: '0042_promotion_notice.sql', id: '0042_promotion_notice',
    check: "select to_regclass('public.season_promotion_notices') is not null;", expect: 't', reason: 'season_promotion_notices' },
  { file: '0043_recalculate_matchday_refresh_answers.sql', id: '0043_recalculate_matchday_refresh_answers',
    check: "select exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='rpc_recalculate_matchday' and pg_get_functiondef(p.oid) like '%fn_question_answer%' and pg_get_functiondef(p.oid) like '%recalculate_matchday%') and has_function_privilege('service_role','public.rpc_recalculate_matchday(uuid,uuid,text)','execute') and not has_function_privilege('anon','public.rpc_recalculate_matchday(uuid,uuid,text)','execute') and not has_function_privilege('authenticated','public.rpc_recalculate_matchday(uuid,uuid,text)','execute') and not exists (select 1 from information_schema.role_routine_grants where routine_schema='public' and routine_name='rpc_recalculate_matchday' and grantee='PUBLIC');",
    expect: 't', reason: 'rpc_recalculate_matchday() body+grants reconciled' },
  { file: '0044_winter_pass.sql', id: '0044_winter_pass',
    check: "select to_regclass('public.season_winter_pass_rolls') is not null;", expect: 't', reason: 'season_winter_pass_rolls' },
  { file: '0045_resolve_matchday_computable_only_fix.sql', id: '0045_resolve_matchday_computable_only_fix',
    check: "select (pg_get_functiondef(p.oid) like '%resolved_q%') and (pg_get_functiondef(p.oid) like '%triumph_matchday_ingest_jobs%') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='rpc_resolve_matchday' limit 1;",
    expect: 't', reason: 'rpc_resolve_matchday СЃРѕРґРµСЂР¶РёС‚ computable-only + ingest-job' },
];

console.log(`DB: ${mask(dbUrl)}`);
console.log(`psql: ${psql}`);
console.log(`migrations: ${migrationsDir}`);
console.log(`mode: ${dryRun ? 'DRY-RUN' : (reconcileSecurity ? 'RECONCILE-SECURITY' : 'APPLY')}`);
console.log('');

// Preflight: original 0020 effect must exist (production already has it)
let original0020 = 'unknown';
try {
  const body = q1("select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='rpc_resolve_matchday' limit 1;");
  const hasComputable = body.includes('resolved_q') || body.includes('c.answer is not null');
  const hasVoid = body.includes("PST','CANC','ABD'") || body.includes("PST");
  original0020 = hasComputable ? 'present-computable' : (hasVoid ? 'present-other' : 'present-unknown');
  console.log(`preflight original-0020-effect: ${original0020}`);
} catch (e) {
  console.log(`preflight original-0020-effect: check_failed (${String(e).slice(0,120)})`);
}
console.log('IMPORTANT: original 0020_resolve_only_computable_questions.sql is NOT applied by this script (already in prod).');
console.log('IMPORTANT: block cron/game writes before applying 0038..0045; apply 0038..0045 in one uninterrupted run.');
console.log('');

let applied = 0, skipped = 0, failed = 0;
for (const m of MIGRATIONS) {
  const file = path.join(migrationsDir, m.file);
  if (!fs.existsSync(file)) {
    console.error(`MISSING FILE: ${m.file}`);
    failed++; break;
  }
  const forceReconcile = reconcileSecurity && SECURITY_RECONCILE_IDS.has(m.id);
  if (reconcileSecurity && !forceReconcile) {
    console.log(`SKIP  ${m.id} (not in reconcile-security set)`);
    skipped++;
    continue;
  }
  let present = false;
  try { present = q1(m.check) === m.expect; } catch (e) { present = false; }
  if (present && !forceReconcile) {
    console.log(`SKIP  ${m.id} (${m.reason})`);
    skipped++;
    continue;
  }
  if (present && forceReconcile) {
    console.log(`RECONCILE ${m.id} (already compliant, re-applying for ACL/policy safety) ...`);
  }
  if (dryRun) {
    console.log(`WOULD ${forceReconcile ? 'RECONCILE' : 'APPLY'} ${m.id}`);
    continue;
  }
  if (!forceReconcile) console.log(`APPLY ${m.id} ...`);
  const r = psqlFile(file);
  if (r.status !== 0) {
    console.error(`FAIL  ${m.id}`);
    console.error((r.stderr || r.stdout || '').trim().slice(-800));
    failed++;
    console.error('STOPPED. Fix the error, then rerun the same script (it will skip applied steps).');
    process.exit(1);
  }
  // verify
  let ok = false;
  try { ok = q1(m.check) === m.expect; } catch { ok = false; }
  if (!ok) {
    console.error(`VERIFY FAIL ${m.id} (${m.reason})`);
    failed++;
    process.exit(1);
  }
  console.log(`OK    ${m.id}`);
  applied++;
}

console.log('');
console.log(`SUMMARY applied=${applied} skipped=${skipped} failed=${failed}`);
if (failed) process.exit(1);
console.log('DONE');
