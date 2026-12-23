import fs from 'fs';
import path from 'path';

const CACHE_DIR=path.resolve('data/bonus2/cache');
const OUT_DIR=path.resolve('data/bonus2/out');
import { tsImport } from 'tsx/esm/api';
const moduleClient = await tsImport('../../lib/bonus2/client.ts', import.meta.url);
const { SstatsClient } = moduleClient.default ?? moduleClient;
const client = new SstatsClient({ cacheDir: CACHE_DIR, minIntervalMs: 1400 });
const stats = client.stats;
function apiGet(pathname, params = {}, opts = {}) {
  return client.getJson(pathname, params, { cacheTtlMs: 30*24*3600*1000, ...opts });
}
const CHAR_MAP = {'ø':'o','æ':'ae','å':'a','ß':'ss','ð':'d','þ':'th','ł':'l','ı':'i','đ':'d','ħ':'h','œ':'oe'};
function stripDiacritics(s){ let t=String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,''); t=t.replace(/[øæåßðþłıđħœØÆÅÐÞŁİĐĦŒ]/g,ch=>CHAR_MAP[ch.toLowerCase()] || ch); return t; }
const CYR = {'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'};
function translit(s){ return String(s).replace(/[А-Яа-яЁё]/g,ch=>CYR[ch] ?? CYR[ch.toLowerCase()] ?? ch); }
function normName(s){ if(!s) return ''; let t=translit(String(s)); t=stripDiacritics(t).toLowerCase(); t=t.replace(/[^a-z0-9\s'-]/g,' '); t=t.replace(/\s+/g,' ').trim(); return t; }
function tokens(s){ const n=normName(s); return n? n.split(' ').filter(x=>x && !['jr','sr','ii','iii','iv'].includes(x)) : []; }
function lastName(s){ const t=tokens(s); return t.length?t[t.length-1]:''; }
function firstName(s){ const t=tokens(s); return t.length?t[0]:''; }
function lev(a,b){ if(a===b) return 0; if(!a.length) return b.length; if(!b.length) return a.length; const v0=Array.from({length:b.length+1},(_,i)=>i); const v1=Array.from({length:b.length+1},()=>0); for(let i=0;i<a.length;i++){ v1[0]=i+1; for(let j=0;j<b.length;j++){ const cost=a[i]===b[j]?0:1; v1[j+1]=Math.min(v1[j]+1,v0[j+1]+1,v0[j]+cost);} for(let j=0;j<=b.length;j++) v0[j]=v1[j]; } return v0[b.length]; }
function ratio(a,b){ if(!a&&!b) return 100; if(!a||!b) return 0; const m=Math.max(a.length,b.length); return m===0?100:Math.round((1-lev(a,b)/m)*1000)/10; }
function tokenSortRatio(a,b){ return ratio(tokens(a).sort().join(' '), tokens(b).sort().join(' ')); }
function partialTokenRatio(a,b){ const ta=tokens(a), tb=tokens(b); if(!ta.length||!tb.length) return ratio(normName(a),normName(b)); const [shorter,longer]=ta.length<=tb.length?[ta,tb]:[tb,ta]; let best=ratio(shorter.join(' '),longer.join(' ')); for(let i=0;i<=longer.length-shorter.length;i++){ best=Math.max(best, ratio(shorter.join(' '), longer.slice(i,i+shorter.length).join(' '))); } return best; }
function nameScore(a,b){ const na=normName(a), nb=normName(b); if(!na||!nb) return {score:0,exact:false,lastNameExact:false}; const exact=na===nb; let score=Math.max(tokenSortRatio(na,nb), partialTokenRatio(na,nb)); const lnA=lastName(na), lnB=lastName(nb); const lastNameExact=!!lnA && lnA===lnB; const fA=firstName(na), fB=firstName(nb); const aInit=fA.length===1, bInit=fB.length===1; if(lastNameExact && (aInit||bInit)){ const longF=aInit?fB:fA; const shortF=aInit?fA:fB; if(longF.startsWith(shortF)) score=Math.max(score,92); }
  if(lastNameExact && fA && fB && fA[0]===fB[0]) score=Math.max(score,86);
  const ta=tokens(na), tb=tokens(nb); const shorter=ta.length<=tb.length?ta:tb; const longerSet=new Set(ta.length<=tb.length?tb:ta); if(shorter.length>=2 && shorter.every(t=>longerSet.has(t))) score=Math.max(score,96);
  if(exact) score=100; return {score,exact,lastNameExact}; }
function normDob(s){ if(!s) return null; const m=String(s).match(/(\d{4})-(\d{2})-(\d{2})/); if(m) return `${m[1]}-${m[2]}-${m[3]}`; const d=new Date(String(s)); if(!Number.isNaN(d.getTime())) return d.toISOString().slice(0,10); return null; }
function dobMatch(a,b){ const da=normDob(a), db=normDob(b); if(!da||!db) return 'unknown'; if(da===db) return 'exact'; if(da.slice(0,4)===db.slice(0,4)) return 'year'; return 'none'; }
function sameCountry(a,b){ const na=normName(a), nb=normName(b); if(!na||!nb) return false; return na===nb || na.includes(nb) || nb.includes(na); }

function uniqueLastNameInTeam(playerName, teamKey, allResults){
  const ln=lastName(playerName); const fi=firstName(playerName)[0]||'';
  const same=allResults.filter(r=>r.teamKey===teamKey && lastName(r.playerName)===ln);
  return {unique:same.length===1, sameCount:same.length, sameFirstInitialCount:same.filter(r=>(firstName(r.playerName)[0]||'')===fi).length};
}

function decideSaCandidate(r, allResults){
  const top=r.sa.topCandidates?.[0];
  if(!top) return null;
  const ev=top.evidence; if(!ev) return null;
  if(ev.dob==='none' || ev.roleCompatible===false) return null;
  if(!(ev.teamScope==='same_national_roster' || ev.teamScope==='same_team_roster')) return null;
  if(!ev.providerDobPresent) return null;
  const uniq = uniqueLastNameInTeam(r.playerName, r.teamKey, allResults);
  const fi = (firstName(r.playerName)[0]||'').toLowerCase();
  const candFi = (firstName(top.name)[0]||'').toLowerCase();
  const firstInitialMatch = fi && candFi && fi===candFi;
  // Strict: unique last name in roster + first initial match + nameScore >= 92 + same roster + provider DOB present
  if(uniq.unique && firstInitialMatch && ev.lastNameExact && ev.nameScore>=92) return {ok:true, reason:'unique_lastname_in_roster+first_initial+name>=92+provider_dob+same_roster'};
  // Also allow if 2 same last names but different first initials and this one matches
  if(!uniq.unique && uniq.sameFirstInitialCount===1 && firstInitialMatch && ev.lastNameExact && ev.nameScore>=92) return {ok:true, reason:'unique_lastname_first_initial_in_roster+name>=92+provider_dob+same_roster'};
  return null;
}

async function searchLsByName(name){
  const ln = lastName(name);
  const full = normName(name);
  // try full name first, then last name
  const queries = [name, ln].filter((v,i,a)=>v && a.indexOf(v)===i);
  let all=[];
  for(const q of queries){
    try {
      const res = await apiGet('/Ls/Players',{name:q, limit:50});
      const items = res.data?.data || [];
      for(const it of items) all.push(it);
    } catch(e){ console.warn('LS search fail', q, e.message); }
  }
  // dedupe by id
  const seen=new Set();
  return all.filter(x=>{ const id=String(x.id); if(seen.has(id)) return false; seen.add(id); return true; });
}

async function main(){
  const j=JSON.parse(fs.readFileSync(path.join(OUT_DIR,'mapping_results.json'),'utf8'));
  const all=j.results;
  let promotedSa=0, lsFound=0, lsConfirmed=0, stillUnresolved=0;

  // Pass 1: promote safe SA candidates (no API)
  for(const r of all){
    if(r.sa.status==='auto_confirmed') continue;
    const decision = decideSaCandidate(r, all);
    if(decision){
      r.sa.status='auto_confirmed';
      r.sa.reason=decision.reason;
      r.sa.selected = r.sa.topCandidates[0];
      promotedSa++;
    }
  }

  // Pass 2: LS name search for unresolved records where LS missing but SA confirmed
  for(const r of all){
    if(r.ls.status==='auto_confirmed') continue;
    if(r.sa.status!=='auto_confirmed') continue; // only when SA side is solid
    const sa=r.sa.selected;
    if(!sa) continue;
    const candidates = await searchLsByName(r.playerName);
    let best=null, second=null;
    for(const c of candidates){
      const ns=nameScore(r.playerName, c.name);
      const ns2=nameScore(r.playerName, c.shortName||'');
      const bestNs=Math.max(ns.score, ns2.score);
      const dob=dobMatch(sa.birthDate, c.birthdate);
      let score=bestNs*0.45;
      if(dob==='exact') score+=40; else if(dob==='none') score-=50;
      // nationality/country hint
      if(c.country?.name && r.kind==='national'){
        // rough: national team name in Russian in teamName, not English; skip strict
      }
      // role
      const roleOk = (()=>{ const rg=(c.role||'').toLowerCase(); const map={goalkeeper:'GK',defender:'DEF',midfielder:'MID',forward:'FWD',attacker:'FWD'}; const g=map[rg]; return (!g||!r.roleGroup)?null:g===r.roleGroup; })();
      if(roleOk===false) score-=15;
      const cand={lsId:String(c.id),name:c.name,shortName:c.shortName,birthDate:c.birthdate,role:c.role,currentTeamId:c.currentTeamId,slug:c.slug,country:c.country?.name||null,score:Math.round(score*10)/10,bestNs,dob,roleOk};
      if(!best || cand.score>best.score){ second=best; best=cand; } else if(!second || cand.score>second.score){ second=cand; }
    }
    if(best){
      const margin = second ? best.score-second.score : 100;
      const auto = best.dob==='exact' && best.bestNs>=90 && best.roleOk!==false && margin>=8;
      if(auto){
        r.ls.status='auto_confirmed';
        r.ls.reason='name_search+dob_exact+name+sa_bridge';
        r.ls.selected={id:best.lsId,name:best.name,shortName:best.shortName,birthDate:best.birthDate,role:best.role,currentTeamId:best.currentTeamId,slug:best.slug,score:best.score,autoEligible:true,evidence:{source:'Ls/Players?name',dob:best.dob,nameScore:best.bestNs,margin,roleOk:best.roleOk}};
        r.bridge = { ...(r.bridge||{}), saId: sa.id, lsId: best.lsId, via:'name_search' };
        lsFound++; lsConfirmed++;
      } else {
        // keep as candidate evidence
        r.ls.status = (best.dob==='exact' && best.bestNs>=85) ? 'candidate' : r.ls.status;
        r.ls.reason = 'name_search_inconclusive';
        r.ls.topCandidates = [{id:best.lsId,name:best.name,shortName:best.shortName,birthDate:best.birthDate,score:best.score,autoEligible:false,evidence:{source:'Ls/Players?name',dob:best.dob,nameScore:best.bestNs,margin,roleOk:best.roleOk}}, ...(r.ls.topCandidates||[])].slice(0,3);
        lsFound++;
      }
    }
  }

  // Pass 3: recompute finalStatus
  for(const r of all){
    const saOk=r.sa.status==='auto_confirmed';
    const lsOk=r.ls.status==='auto_confirmed';
    if(saOk && lsOk){ r.finalStatus='auto_confirmed'; r.finalReason = r.finalReason && r.finalReason.includes('roster_unique') ? r.finalReason : 'sa_ls_confirmed'; }
    else if(saOk && !lsOk){ r.finalStatus='candidate'; r.finalReason = r.ls.status==='candidate' ? 'sa_confirmed_ls_candidate' : 'sa_confirmed_ls_unmatched'; }
    else if(!saOk && lsOk){ r.finalStatus='candidate'; r.finalReason = r.sa.status==='candidate' ? 'ls_confirmed_sa_candidate' : 'ls_confirmed_sa_unmatched'; }
    else {
      const statuses=[r.sa.status,r.ls.status];
      if(statuses.includes('ambiguous')) { r.finalStatus='ambiguous'; r.finalReason='ambiguous'; }
      else if(statuses.includes('candidate')) { r.finalStatus='candidate'; r.finalReason='candidate_only'; }
      else { r.finalStatus='unmatched'; r.finalReason='no_reliable_match'; }
    }
  }

  const summary={total:all.length, auto_confirmed:all.filter(r=>r.finalStatus==='auto_confirmed').length, candidate:all.filter(r=>r.finalStatus==='candidate').length, ambiguous:all.filter(r=>r.finalStatus==='ambiguous').length, unmatched:all.filter(r=>r.finalStatus==='unmatched').length};
  summary.auto_confirmed_pct=+(summary.auto_confirmed/summary.total*100).toFixed(2);
  const byKind={club:{total:0,auto_confirmed:0},national:{total:0,auto_confirmed:0}};
  for(const r of all){ byKind[r.kind].total++; if(r.finalStatus==='auto_confirmed') byKind[r.kind].auto_confirmed++; }
  byKind.club.auto_confirmed_pct=+(byKind.club.auto_confirmed/byKind.club.total*100).toFixed(2);
  byKind.national.auto_confirmed_pct=+(byKind.national.auto_confirmed/byKind.national.total*100).toFixed(2);

  const out={...j, summary:{...j.summary, ...summary, byKind, enrichedAt:new Date().toISOString(), enrichStats:{promotedSa, lsFound, lsConfirmed, apiStats:stats}} , results:all};
  fs.writeFileSync(path.join(OUT_DIR,'mapping_results_enriched.json'), JSON.stringify(out,null,2));
  console.log(JSON.stringify({promotedSa, lsFound, lsConfirmed, summary, byKind, apiStats:stats}, null, 2));
}
main().catch(e=>{ console.error(e); process.exit(1); });
