import fs from 'node:fs';
import path from 'node:path';
import { evaluatePerformance, B2_CALIBRATED_RULES_V1, normalizeLineupPlayer } from '../../lib/bonus2/performance/index';
import type { PerformancePosition, CardRarity } from '../../lib/bonus2/performance/types';

type AnyObj = Record<string, any>;

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'data/bonus2/cache');
const MAPPING_PATH = path.join(ROOT, 'data/bonus2/out/mapping_results_enriched.json');
const OUT_JSON = path.join(ROOT, 'data/bonus2/out/b3_dry_run_performance.json');
const OUT_MD = path.join(ROOT, 'docs/bonus-2.0/B3_DRY_RUN_REPORT.md');

function walk(d: string): string[] {
  if (!fs.existsSync(d)) return [];
  let out: string[] = [];
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name);
    if (e.isDirectory()) out = out.concat(walk(full));
    else out.push(full);
  }
  return out;
}

function readJson(p: string): any { return JSON.parse(fs.readFileSync(p, 'utf8')); }

function norm(s: string | null | undefined): string {
  return (s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const OLD_COST: Record<CardRarity, number> = { common: 10, rare: 20, epic: 30, legend: 40 };
const NEW_COST: Record<CardRarity, number> = { common: 20, rare: 30, epic: 40, legend: 50 };

function rarityFromRating(rating: number | null): CardRarity {
  // Fallback only for unmapped rows; real rarity comes from card. Keep deterministic.
  if (rating == null) return 'common';
  if (rating >= 88) return 'legend';
  if (rating >= 84) return 'epic';
  if (rating >= 80) return 'rare';
  return 'common';
}

function inferPositionGroup(rawPos: string | null | undefined, isGoalkeeper?: boolean | null): PerformancePosition | null {
  if (isGoalkeeper) return 'GK';
  const p = (rawPos || '').toLowerCase();
  if (!p) return null;
  if (p.includes('goal')) return 'GK';
  if (p.includes('def') || p.includes('back')) return 'DEF';
  if (p.includes('mid')) return 'MID';
  if (p.includes('forward') || p.includes('striker') || p.includes('wing') || p.includes('attacker') || p.includes('centre forward')) return 'FWD';
  return null;
}

function loadMappings() {
  const j = readJson(MAPPING_PATH);
  const rows = Array.isArray(j) ? j : (j.results || j.mappings || j.rows || []);
  // confirmed mappings only (auto_confirmed or confirmed). Use LS selected id as lineup cache is LS.
  const byProviderPlayer = new Map<string, AnyObj[]>();
  for (const r of rows) {
    const status = r.finalStatus || r.status || r.decision || r.mappingStatus;
    if (!['auto_confirmed', 'confirmed'].includes(status)) continue;
    // Prefer LS mapping (cache is LS lineups); fallback to SA.
    const lsOk = ['auto_confirmed','confirmed'].includes(r?.ls?.status);
    const saOk = ['auto_confirmed','confirmed'].includes(r?.sa?.status);
    const lsId = lsOk && r?.ls?.selected?.id != null ? String(r.ls.selected.id) : null;
    const saId = saOk && r?.sa?.selected?.id != null ? String(r.sa.selected.id) : null;
    const providerPlayerId = lsId || saId;
    if (!providerPlayerId) continue;
    const roleGroup = String(r.roleGroup || r?.ls?.selected?.role || '').toUpperCase();
    const roleMap: Record<string, PerformancePosition> = { GK:'GK', GOALKEEPER:'GK', DEF:'DEF', DEFENDER:'DEF', MID:'MID', MIDFIELDER:'MID', FWD:'FWD', FORWARD:'FWD', ATTACKER:'FWD' };
    const pos: PerformancePosition | null = roleMap[roleGroup] || (['GK','DEF','MID','FWD'].includes(roleGroup) ? roleGroup as PerformancePosition : null);
    const rarityRaw = String(r.rarity || r.cardRarity || '').toLowerCase();
    const rarity = (['common','rare','epic','legend'].includes(rarityRaw) ? rarityRaw : null) as CardRarity | null;
    const rec = {
      internalKey: r.internalKey || `${r.kind || 'club'}:${r.teamKey || ''}:${r.playerName || ''}`,
      playerName: r.playerName,
      teamName: r.teamName,
      rarity,
      position: pos,
      status,
      providerPlayerId,
      lsId, saId,
    };
    const arr = byProviderPlayer.get(providerPlayerId) || [];
    arr.push(rec);
    byProviderPlayer.set(providerPlayerId, arr);
  }
  return { rows, byProviderPlayer };
}

function extractLineupPlayers(payload: any): AnyObj[] {
  const data = payload?.data ?? payload;
  const out: AnyObj[] = [];
  const walkObj = (o: any) => {
    if (!o) return;
    if (Array.isArray(o)) { for (const v of o) walkObj(v); return; }
    if (typeof o === 'object') {
      if ('playerId' in o && 'statistics' in o && 'playerName' in o) {
        out.push(o);
        return; // player object
      }
      for (const v of Object.values(o)) walkObj(v);
    }
  };
  walkObj(data);
  return out;
}

function pct(n: number, d: number) { return d ? +(n / d * 100).toFixed(2) : 0; }

function main() {
  const { rows: mappingRows, byProviderPlayer } = loadMappings();
  const files = walk(CACHE_DIR).filter(f => f.includes('GameLineups') && f.endsWith('.json'));
  const evaluations: AnyObj[] = [];
  const seenResultKeys = new Set<string>();

  for (const file of files) {
    const payload = readJson(file);
    const players = extractLineupPlayers(payload);
    const matchId = path.basename(file).replace(/\.json$/,'').split('_').pop() || path.basename(file);
    for (const p of players) {
      const providerPlayerId = p.playerId != null ? String(p.playerId) : null;
      if (!providerPlayerId) continue;
      const maps = byProviderPlayer.get(providerPlayerId) || [];
      // if no confirmed mapping, still evaluate as "unmapped sample" but mark; we skip from accrual comparison
      const normalized = normalizeLineupPlayer(p, { provider: 'sstats_ls', providerMatchId: String(matchId), rawRef: path.basename(file) });
      const pos = maps[0]?.position || normalized.positionGroup || inferPositionGroup(p.position, p.isGoalkeeper) || 'MID';
      const rarity = (maps[0]?.rarity as CardRarity) || 'rare'; // fallback for dry-run comparison
      const evalRes = evaluatePerformance({ stats: normalized, position: pos, rarity, rules: B2_CALIBRATED_RULES_V1 });
      const oldBase = OLD_COST[rarity];
      const oldAward = (normalized.played !== false && normalized.minutesPlayed !== 0) ? oldBase : 0; // old: flat by rarity if participated
      const newBase = NEW_COST[rarity];
      const newProvisional = evalRes.calculatedReward?.provisionalPoints ?? 0;
      const newProven = evalRes.calculatedReward?.provenPoints ?? 0;
      const key = `${matchId}:${providerPlayerId}:${pos}:${rarity}:${B2_CALIBRATED_RULES_V1.version}`;
      const duplicate = seenResultKeys.has(key);
      seenResultKeys.add(key);

      evaluations.push({
        matchKey: matchId,
        file: path.basename(file),
        providerPlayerId,
        playerName: p.playerName,
        teamName: p.teamName ?? null,
        position: pos,
        rarity,
        mapped: maps.length > 0,
        mappingStatus: maps[0]?.status ?? null,
        played: normalized.played,
        minutesPlayed: normalized.minutesPlayed,
        oldBase,
        oldAward,
        newBase,
        newProvisional,
        newProven,
        status: evalRes.status,
        maxProvenLevel: evalRes.maxProvenLevel,
        provisionalLevel: evalRes.provisionalLevel,
        finalizableNow: evalRes.finalizableNow,
        topupPossible: evalRes.calculatedReward?.topupPossible ?? false,
        blockedLevels: evalRes.blockedLevels,
        unknownReasons: evalRes.unknownReasons,
        duplicate,
      });
    }
  }

  const mapped = evaluations.filter(e => e.mapped);
  const decided = evaluations.filter(e => e.status === 'resolved' || e.status === 'not_participated');
  const pending = evaluations.filter(e => e.status === 'pending_unknown');
  const manual = evaluations.filter(e => e.status === 'manual_review');
  const provisionalTopup = evaluations.filter(e => e.topupPossible);
  const notPlayed = evaluations.filter(e => e.status === 'not_participated');

  function agg(rows: AnyObj[]) {
    const byPos: AnyObj = {};
    for (const pos of ['GK','DEF','MID','FWD']) {
      const r = rows.filter(x => x.position === pos);
      const decidedPos = r.filter(x => x.status === 'resolved' || x.status === 'not_participated');
      const pendingPos = r.filter(x => x.status === 'pending_unknown');
      const playedRows = r.filter(x => x.status !== 'not_participated');
      const topup = r.filter(x => x.topupPossible);
      const levelCounts = { x0: 0, x1: 0, x1_5: 0, x2: 0 } as Record<string, number>;
      for (const x of decidedPos) levelCounts[x.maxProvenLevel] = (levelCounts[x.maxProvenLevel] || 0) + 1;
      const decidedPlayed = decidedPos.filter(x => x.status === 'resolved');
      const lvlPlayed = { x0: 0, x1: 0, x1_5: 0, x2: 0 } as Record<string, number>;
      for (const x of decidedPlayed) lvlPlayed[x.maxProvenLevel] = (lvlPlayed[x.maxProvenLevel] || 0) + 1;
      byPos[pos] = {
        n: r.length,
        decided: decidedPos.length,
        decidedPct: pct(decidedPos.length, r.length),
        pending: pendingPos.length,
        pendingPct: pct(pendingPos.length, r.length),
        notPlayed: r.filter(x=>x.status==='not_participated').length,
        provisionalTopup: topup.length,
        provisionalTopupPctAmongPlayed: pct(topup.length, playedRows.length),
        fullyUncertain: pendingPos.filter(x => !x.baseEligibleProven && x.status==='pending_unknown').length,
        oldAwardSum: r.reduce((s,x)=>s+x.oldAward,0),
        newProvisionalSum: r.reduce((s,x)=>s+x.newProvisional,0),
        newProvenSum: r.reduce((s,x)=>s+x.newProven,0),
        decidedLevelDistPct: {
          x0: pct(levelCounts.x0 ?? 0, decidedPos.length),
          x1: pct(levelCounts.x1 ?? 0, decidedPos.length),
          x1_5: pct(levelCounts.x1_5 ?? 0, decidedPos.length),
          x2: pct(levelCounts.x2 ?? 0, decidedPos.length),
        },
        decidedPlayedLevelDistPct: {
          x0: pct(lvlPlayed.x0 ?? 0, decidedPlayed.length),
          x1: pct(lvlPlayed.x1 ?? 0, decidedPlayed.length),
          x1_5: pct(lvlPlayed.x1_5 ?? 0, decidedPlayed.length),
          x2: pct(lvlPlayed.x2 ?? 0, decidedPlayed.length),
        },
      };
    }
    return {
      n: rows.length,
      decided: decided.length ? rows.filter(x=>x.status==='resolved'||x.status==='not_participated').length : 0,
      pending: rows.filter(x=>x.status==='pending_unknown').length,
      manual: rows.filter(x=>x.status==='manual_review').length,
      provisionalTopup: rows.filter(x=>x.topupPossible).length,
      oldAwardSum: rows.reduce((s,x)=>s+x.oldAward,0),
      newProvisionalSum: rows.reduce((s,x)=>s+x.newProvisional,0),
      newProvenSum: rows.reduce((s,x)=>s+x.newProven,0),
      byPos,
    };
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    rulesVersion: B2_CALIBRATED_RULES_V1.version,
    files: files.length,
    lineupPlayerRows: evaluations.length,
    mappedRows: mapped.length,
    unmappedRows: evaluations.length - mapped.length,
    confirmedMappingsLoaded: mappingRows.length,
    confirmedMappingsUsed: byProviderPlayer.size,
    allRows: agg(evaluations),
    mappedOnly: agg(mapped),
    notes: [
      'Dry-run only. No DB writes, no player balance changes.',
      'Old award model in report: flat base by rarity (10/20/30/40) if participated; no performance multiplier.',
      'New model: 20/30/40/50 * max proven level (provisional award uses proven level when base proven).',
      'Unmapped rows are evaluated with fallback position/rarity for diagnostics but excluded from mappedOnly totals.',
    ],
  };

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify({ summary, evaluations }, null, 2));

  const md = renderMd(summary);
  fs.mkdirSync(path.dirname(OUT_MD), { recursive: true });
  fs.writeFileSync(OUT_MD, md);
  console.log(JSON.stringify({ outJson: OUT_JSON, outMd: OUT_MD, files: files.length, rows: evaluations.length, mapped: mapped.length }));
}

function renderMd(summary: AnyObj): string {
  const s = summary;
  const a = s.allRows;
  const m = s.mappedOnly;
  const lines: string[] = [];
  lines.push('# B3 Dry-run Report — Performance Engine');
  lines.push('');
  lines.push(`Дата: ${s.generatedAt}`);
  lines.push(`Версия правил: ${s.rulesVersion}`);
  lines.push('Режим: dry-run (без записей в БД, без изменения балансов).');
  lines.push('');
  lines.push('## Покрытие');
  lines.push('');
  lines.push(`- Кэшированных файлов lineups: ${s.files}`);
  lines.push(`- Строк игроков в lineups: ${s.lineupPlayerRows}`);
  lines.push(`- Подтверждённых сопоставлений загружено: ${s.confirmedMappingsLoaded}`);
  lines.push(`- Подтверждённых provider-player сопоставлений использовано: ${s.confirmedMappingsUsed}`);
  lines.push(`- Строк с подтверждённым сопоставлением: ${s.mappedRows}`);
  lines.push(`- Строк без подтверждённого сопоставления (только диагностика): ${s.unmappedRows}`);
  lines.push('');
  lines.push('## Сводка (все строки)');
  lines.push('');
  lines.push(`- Определены полностью (resolved/not_participated): ${a.decided} (${pct(a.decided,a.n)}%)`);
  lines.push(`- Ожидают данных/неопределённые: ${a.pending} (${pct(a.pending,a.n)}%)`);
  lines.push(`- Ручная проверка: ${a.manual} (${pct(a.manual,a.n)}%)`);
  lines.push(`- Доказанный предварительный бонус с возможным доначислением: ${a.provisionalTopup} (${pct(a.provisionalTopup,a.n)}%)`);
  lines.push(`- Сумма старой модели (flat 10/20/30/40): ${a.oldAwardSum}`);
  lines.push(`- Сумма новой модели (provisional safe): ${a.newProvisionalSum}`);
  lines.push(`- Сумма новой модели (если бы всё proven): ${a.newProvenSum}`);
  lines.push('');
  lines.push('## Сводка (только подтверждённые сопоставления)');
  lines.push('');
  lines.push(`- Определены полностью: ${m.decided} (${pct(m.decided,m.n)}%)`);
  lines.push(`- Ожидают данных/неопределённые: ${m.pending} (${pct(m.pending,m.n)}%)`);
  lines.push(`- Ручная проверка: ${m.manual} (${pct(m.manual,m.n)}%)`);
  lines.push(`- Предварительный бонус с возможным доначислением: ${m.provisionalTopup} (${pct(m.provisionalTopup,m.n)}%)`);
  lines.push(`- Сумма старой модели: ${m.oldAwardSum}`);
  lines.push(`- Сумма новой модели (provisional safe): ${m.newProvisionalSum}`);
  lines.push(`- Сумма новой модели (если бы всё proven): ${m.newProvenSum}`);
  lines.push('');
  lines.push('## По позициям (mapped only)');
  lines.push('');
  lines.push('| Позиция | N | Определены % | Неопределены % | Предв. с доначисл. % (от сыгравших) | x0% | x1% | x1.5% | x2% | Старая сумма | Новая provisional | Новая proven |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const pos of ['GK','DEF','MID','FWD']) {
    const p = m.byPos[pos];
    const d = p.decidedPlayedLevelDistPct;
    lines.push(`| ${pos} | ${p.n} | ${p.decidedPct}% | ${p.pendingPct}% | ${p.provisionalTopupPctAmongPlayed}% | ${d.x0}% | ${d.x1}% | ${d.x1_5}% | ${d.x2}% | ${p.oldAwardSum} | ${p.newProvisionalSum} | ${p.newProvenSum} |`);
  }
  lines.push('');
  lines.push('## Примечания');
  lines.push('');
  for (const n of s.notes) lines.push(`- ${n}`);
  lines.push('- Результат dry-run не является production-начислением.');
  return lines.join('\n') + '\n';
}

main();
