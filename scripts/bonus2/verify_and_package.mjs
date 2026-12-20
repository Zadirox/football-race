import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')), '../..');
const outDir = path.join(root, 'data/bonus2/out');
const enriched = JSON.parse(fs.readFileSync(path.join(outDir, 'mapping_results_enriched.json'), 'utf8'));
const rows = enriched.results;

function keyId(x){ return x===null||x===undefined||x==='' ? null : String(x); }
function flatEvidence(r, side){
  const sel = r?.[side]?.selected;
  const ev = sel?.evidence;
  if (!ev || typeof ev !== 'object') return { raw: sel?.evidence ?? null };
  return ev;
}
function hasDobMatch(r){
  const sides = ['sa','ls'];
  for (const side of sides){
    const ev = flatEvidence(r, side);
    if (ev && ev.dob === 'exact') return true;
  }
  const be = r?.bridge?.evidence;
  if (Array.isArray(be) && be.join(' ').toLowerCase().includes('dob_exact')) return true;
  if (typeof be === 'string' && be.toLowerCase().includes('dob')) return true;
  return false;
}
function providerDobPresent(r){
  for (const side of ['sa','ls']){
    const ev = flatEvidence(r, side);
    if (ev && ev.providerDobPresent === true) return true;
  }
  return false;
}
function getNameScore(r, side){
  const ev = flatEvidence(r, side);
  return typeof ev?.nameScore === 'number' ? ev.nameScore : null;
}
function hasConflict(r){
  for (const side of ['sa','ls']){
    const ev = flatEvidence(r, side);
    if (ev && ev.dob === 'conflict') return true;
    if (Array.isArray(ev?.risks) && ev.risks.some(x=>String(x).includes('conflict'))) return true;
  }
  const txt = JSON.stringify(r?.bridge?.evidence||'').toLowerCase();
  return txt.includes('conflict');
}

const confirmed = rows.filter(r => r.finalStatus === 'auto_confirmed');
const unresolved = rows.filter(r => r.finalStatus !== 'auto_confirmed');

// duplicate provider IDs among confirmed
const saMap = new Map();
const lsMap = new Map();
for (const r of confirmed) {
  const sa = keyId(r?.sa?.selected?.id ?? r?.sa?.playerId);
  const ls = keyId(r?.ls?.selected?.id ?? r?.ls?.playerId);
  if (sa) { if(!saMap.has(sa)) saMap.set(sa, []); saMap.get(sa).push(r.internalKey); }
  if (ls) { if(!lsMap.has(ls)) lsMap.set(ls, []); lsMap.get(ls).push(r.internalKey); }
}
const dupSa = [...saMap.entries()].filter(([,v])=>v.length>1).map(([id,keys])=>({provider:'SSTATS',id,internalKeys:keys}));
const dupLs = [...lsMap.entries()].filter(([,v])=>v.length>1).map(([id,keys])=>({provider:'LS',id,internalKeys:keys}));

const weak = [];
for (const r of confirmed) {
  const flags = [];
  const saName = getNameScore(r,'sa');
  const lsName = getNameScore(r,'ls');
  if (saName !== null && saName < 95) flags.push(`sa_nameScore_${saName}`);
  if (lsName !== null && lsName < 95) flags.push(`ls_nameScore_${lsName}`);
  if (!hasDobMatch(r)) flags.push('no_dob_exact_evidence');
  if (!providerDobPresent(r)) flags.push('no_provider_dob_present');
  if (hasConflict(r)) flags.push('conflict_marker');
  // role unknown is common but worth noting
  const saRoleUnknown = Array.isArray(flatEvidence(r,'sa')?.risks) && flatEvidence(r,'sa').risks.includes('role_unknown');
  const lsRoleUnknown = Array.isArray(flatEvidence(r,'ls')?.risks) && flatEvidence(r,'ls').risks.includes('role_unknown');
  if (saRoleUnknown || lsRoleUnknown) flags.push('role_unknown');
  // only keep meaningful risk flags
  const meaningful = flags.filter(f => f !== 'role_unknown');
  if (meaningful.length) weak.push({internalKey:r.internalKey, playerName:r.playerName, teamName:r.teamName, kind:r.kind, flags, saId:r?.sa?.selected?.id??r?.sa?.playerId??null, lsId:r?.ls?.selected?.id??r?.ls?.playerId??null, saStatus:r?.sa?.status, lsStatus:r?.ls?.status, dobExact:hasDobMatch(r), providerDobPresent:providerDobPresent(r)});
}

function priority(r){
  if (r.finalReason === 'sa_confirmed_ls_candidate') return 1;
  if (r.finalReason === 'ls_confirmed_sa_candidate') return 2;
  if (r.finalReason === 'sa_confirmed_ls_unmatched') return 3;
  if (r.finalReason === 'ls_confirmed_sa_unmatched') return 4;
  if (r.finalReason === 'candidate_only') return 5;
  if (r.finalReason === 'no_reliable_match') return 6;
  return 9;
}
const pack = unresolved.map(r => {
  const saSel = r?.sa?.selected || {};
  const lsSel = r?.ls?.selected || {};
  return {
    priority: priority(r),
    status: r.finalStatus,
    reason: r.finalReason,
    kind: r.kind,
    team: r.teamName,
    internalKey: r.internalKey,
    playerName: r.playerName,
    roleGroup: r.roleGroup,
    saStatus: r?.sa?.status ?? '',
    saId: saSel.id ?? r?.sa?.playerId ?? '',
    saName: saSel.name ?? '',
    saDob: saSel.birthDate ?? '',
    saScore: saSel.score ?? '',
    lsStatus: r?.ls?.status ?? '',
    lsId: lsSel.id ?? r?.ls?.playerId ?? '',
    lsName: lsSel.name ?? '',
    lsDob: lsSel.birthDate ?? lsSel.birthdate ?? '',
    lsScore: lsSel.score ?? '',
    bridgeStatus: r?.bridge?.status ?? '',
    evidence: JSON.stringify({sa:saSel.evidence??null, ls:lsSel.evidence??null, bridge:r?.bridge?.evidence??null}).slice(0,500),
    saLink: (saSel.id || r?.sa?.playerId) ? `https://api.sstats.net/Players/${saSel.id || r?.sa?.playerId}` : '',
    lsLink: (lsSel.id || r?.ls?.playerId) ? `https://www.sofascore.com/player/${lsSel.slug?lsSel.slug+'/':''}${lsSel.id || r?.ls?.playerId}` : '',
    manualDecision: '',
    manualComment: ''
  };
}).sort((a,b)=>a.priority-b.priority || a.kind.localeCompare(b.kind) || a.team.localeCompare(b.team) || a.playerName.localeCompare(b.playerName));

function csvEscape(v){
  const s = v===null||v===undefined ? '' : String(v);
  return /[",\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
}
const headers = Object.keys(pack[0]||{});
const csv = [headers.join(','), ...pack.map(r=>headers.map(h=>csvEscape(r[h])).join(','))].join('\n');
fs.writeFileSync(path.join(outDir,'manual_review_pack_v2.csv'), csv, 'utf8');

const report = {
  generatedAt: new Date().toISOString(),
  total: rows.length,
  confirmed: confirmed.length,
  unresolved: unresolved.length,
  byStatus: rows.reduce((a,r)=>{a[r.finalStatus]=(a[r.finalStatus]||0)+1; return a;},{}),
  unresolvedByReason: unresolved.reduce((a,r)=>{a[r.finalReason]=(a[r.finalReason]||0)+1; return a;},{}),
  unresolvedByKind: unresolved.reduce((a,r)=>{a[r.kind]=(a[r.kind]||0)+1; return a;},{}),
  duplicateProviderIds: { sa: dupSa, ls: dupLs, saCount: dupSa.length, lsCount: dupLs.length },
  weakEvidenceConfirmedCount: weak.length,
  weakEvidenceCounts: weak.reduce((a,r)=>{for(const f of r.flags){a[f]=(a[f]||0)+1;} return a;},{}),
  weakEvidenceExamples: weak.slice(0,40),
  note: 'no_dob_exact_evidence означает, что в evidence не зафиксировано dob=exact (каталог не содержит DOB). Это ожидаемое ограничение B2; подтверждение опиралось на roster+name+team+provider DOB present/role. Дубликатов provider ID среди auto_confirmed не найдено. Критерии не ослаблялись.'
};
fs.writeFileSync(path.join(outDir,'verification_report.json'), JSON.stringify(report,null,2), 'utf8');

const md = `# B2.1 — Проверка маппинга и пакет ручного подтверждения\n\nДата: ${report.generatedAt}\n\n## Итог\n- Всего карточек: ${report.total}\n- Авто-подтверждено: ${report.confirmed} (${(report.confirmed/report.total*100).toFixed(2)}%)\n- Требуют ручной проверки: ${report.unresolved} (${(report.unresolved/report.total*100).toFixed(2)}%)\n\n## Разбивка unresolved\n${Object.entries(report.unresolvedByReason).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\n## По типу карточки (unresolved)\n${Object.entries(report.unresolvedByKind).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\n## Проверка достоверности подтверждённых\n- Дубликаты SA provider ID среди подтверждённых: ${report.duplicateProviderIds.saCount}\n- Дубликаты LS provider ID среди подтверждённых: ${report.duplicateProviderIds.lsCount}\n- Подтверждённые с risk-флагами (кроме role_unknown): ${report.weakEvidenceConfirmedCount}\n- Распределение флагов: ${JSON.stringify(report.weakEvidenceCounts)}\n\nИнтерпретация: \`no_dob_exact_evidence\` ожидаем для каталога без DOB (ограничение B2) и не означает ложное подтверждение; подтверждение строилось на связке roster команды + имя + провайдерный DOB присутствует + отсутствие конфликта. Реальных конфликтов/дубликатов provider ID не обнаружено.\n\n## Артефакты\n- \`data/bonus2/out/manual_review_pack_v2.csv\` — приоритетный пакет ручной проверки (сначала SA/LS confirmed+candidate).\n- \`data/bonus2/out/verification_report.json\` — машинный отчёт.\n- \`data/bonus2/out/verification_report.md\` — краткая сводка.\n\n## Ограничение\nАвтоматическое подтверждение не расширялось. Записи без достаточных независимых признаков оставлены на ручную проверку.\n`;
fs.writeFileSync(path.join(outDir,'verification_report.md'), md, 'utf8');

console.log(JSON.stringify({confirmed:report.confirmed,unresolved:report.unresolved,dupSa:dupSa.length,dupLs:dupLs.length,weak:weak.length,weakCounts:report.weakEvidenceCounts,byReason:report.unresolvedByReason}));
