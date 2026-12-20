import fs from 'fs';
import path from 'path';

const BASE = 'https://api.sstats.net';
const CACHE_DIR = path.resolve('data/bonus2/cache');
const OUT_DIR = path.resolve('data/bonus2/out');
fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const jitter = (ms) => Math.round(ms * (0.7 + Math.random() * 0.6));
let lastAt = 0;
const stats = { requests: 0, cacheHits: 0, retries: 0, rateLimited: 0, errors: 0 };

function safeName(s) { return s.replace(/https?:\/\//g,'').replace(/[^a-zA-Z0-9._=+-]+/g,'_').slice(0,180); }
function cachePath(key){ return path.join(CACHE_DIR, safeName(key)+'.json'); }
function readCache(key){ const p=cachePath(key); if(!fs.existsSync(p)) return null; try{return JSON.parse(fs.readFileSync(p,'utf8'));}catch{return null;} }
function writeCache(key,val){ fs.writeFileSync(cachePath(key), JSON.stringify(val,null,2)); }

async function apiGet(pathname, params={}, opts={}){
  const url = new URL(BASE+pathname);
  for(const [k,v] of Object.entries(params)){ if(v===undefined||v===null||v==='') continue; url.searchParams.set(k,String(v)); }
  const key = opts.cacheKey ?? url.toString();
  if(!opts.force){
    const cached = readCache(key);
    if(cached && cached.__cache?.status===200){
      const age = Date.now() - new Date(cached.__cache.fetchedAt).getTime();
      const ttl = opts.cacheTtlMs ?? 7*24*3600*1000;
      if(age>=0 && age<=ttl){ stats.cacheHits++; return {data:cached.data,status:200,fromCache:true,url:url.toString()}; }
    }
  }
  let attempt=0;
  while(true){
    attempt++;
    const wait = (opts.minIntervalMs ?? 1400) - (Date.now()-lastAt);
    if(wait>0) await sleep(wait);
    lastAt = Date.now();
    stats.requests++;
    let res, text;
    try {
      res = await fetch(url,{headers:{accept:'application/json'}, signal: AbortSignal.timeout(opts.timeoutMs ?? 20000)});
      text = await res.text();
    } catch(err) {
      stats.errors++;
      if(attempt <= (opts.maxRetries ?? 5)){ stats.retries++; await sleep(jitter(Math.min(30000, 1000*2**(attempt-1)))); continue; }
      throw err;
    }
    if(res.status===429 || (res.status>=500 && res.status<=599)){
      if(res.status===429) stats.rateLimited++;
      stats.errors++;
      if(attempt <= (opts.maxRetries ?? 5)){
        stats.retries++;
        const ra = res.headers.get('retry-after');
        const raMs = ra ? (/^\d+$/.test(ra) ? Number(ra)*1000 : (Date.parse(ra)-Date.now())) : NaN;
        const backoff = Number.isFinite(raMs) && raMs>0 ? raMs : Math.min(60000, 1000*2**(attempt-1));
        console.warn('  retry', res.status, 'attempt', attempt, 'backoff', backoff, 'url', url.pathname+url.search);
        await sleep(jitter(backoff));
        continue;
      }
    }
    let data=null; try{ data = text?JSON.parse(text):null; } catch { data={__raw:text}; }
    const payload = { __cache:{url:url.toString(), fetchedAt:new Date().toISOString(), status:res.status}, data };
    if(res.status===200) writeCache(key,payload);
    if(!res.ok){ const e=new Error(`HTTP ${res.status} ${url}`); e.status=res.status; e.body=data; throw e; }
    return {data,status:res.status,fromCache:false,url:url.toString()};
  }
}

// ---------- normalization / fuzzy ----------
const CHAR_MAP = {'ø':'o','æ':'ae','å':'a','ß':'ss','ð':'d','þ':'th','ł':'l','ı':'i','đ':'d','ħ':'h','œ':'oe'};
function stripDiacritics(s){ let t=String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,''); t=t.replace(/[øæåßðþłıđħœØÆÅÐÞŁİĐĦŒ]/g,ch=>CHAR_MAP[ch.toLowerCase()] || ch); return t; }
const CYR = {'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'};
function translit(s){ return String(s).replace(/[А-Яа-яЁё]/g,ch=>CYR[ch] ?? CYR[ch.toLowerCase()] ?? ch); }
function normName(s){ if(!s) return ''; let t=translit(String(s)); t=stripDiacritics(t).toLowerCase(); t=t.replace(/[^a-z0-9\s'-]/g,' '); t=t.replace(/\s+/g,' ').trim(); return t; }
function tokens(s){ const n=normName(s); return n? n.split(' ').filter(x=>x && !['jr','sr','ii','iii','iv'].includes(x)) : []; }
function sortedKey(s){ return tokens(s).sort().join(' '); }
function lastName(s){ const t=tokens(s); return t.length?t[t.length-1]:''; }
function firstName(s){ const t=tokens(s); return t.length?t[0]:''; }
function lev(a,b){ if(a===b) return 0; if(!a.length) return b.length; if(!b.length) return a.length; const v0=Array.from({length:b.length+1},(_,i)=>i); const v1=Array.from({length:b.length+1},()=>0); for(let i=0;i<a.length;i++){ v1[0]=i+1; for(let j=0;j<b.length;j++){ const cost=a[i]===b[j]?0:1; v1[j+1]=Math.min(v1[j]+1,v0[j+1]+1,v0[j]+cost);} for(let j=0;j<=b.length;j++) v0[j]=v1[j]; } return v0[b.length]; }
function ratio(a,b){ if(!a&&!b) return 100; if(!a||!b) return 0; const m=Math.max(a.length,b.length); return m===0?100:Math.round((1-lev(a,b)/m)*1000)/10; }
function tokenSortRatio(a,b){ return ratio(sortedKey(a),sortedKey(b)); }
function partialTokenRatio(a,b){ const ta=tokens(a), tb=tokens(b); if(!ta.length||!tb.length) return ratio(normName(a),normName(b)); const [shorter,longer]=ta.length<=tb.length?[ta,tb]:[tb,ta]; let best=ratio(shorter.join(' '),longer.join(' ')); for(let i=0;i<=longer.length-shorter.length;i++){ best=Math.max(best, ratio(shorter.join(' '), longer.slice(i,i+shorter.length).join(' '))); } return best; }
function nameScore(a,b){ const na=normName(a), nb=normName(b); if(!na||!nb) return {score:0,exact:false,tokenSort:0,lastNameExact:false}; const exact=na===nb; let score=Math.max(tokenSortRatio(na,nb), partialTokenRatio(na,nb)); const lnA=lastName(na), lnB=lastName(nb); const lastNameExact=!!lnA && lnA===lnB; const fA=firstName(na), fB=firstName(nb); const aInit=fA.length===1, bInit=fB.length===1; if(lastNameExact && (aInit||bInit)){ const longF=aInit?fB:fA; const shortF=aInit?fA:fB; if(longF.startsWith(shortF)) score=Math.max(score,92); }
  if(lastNameExact && fA && fB && fA[0]===fB[0]) score=Math.max(score,86);
  const ta=tokens(na), tb=tokens(nb); const shorter=ta.length<=tb.length?ta:tb; const longerSet=new Set(ta.length<=tb.length?tb:ta); if(shorter.length>=2 && shorter.every(t=>longerSet.has(t))) score=Math.max(score,96);
  // handle hyphen/apostrophe variants already normalized; handle "Martin Odegaard" vs "Martin Ødegaard"
  if(exact) score=100; return {score,exact,tokenSort:tokenSortRatio(na,nb),lastNameExact}; }
function normDob(s){ if(!s) return null; const m=String(s).match(/(\d{4})-(\d{2})-(\d{2})/); if(m) return `${m[1]}-${m[2]}-${m[3]}`; const d=new Date(String(s)); if(!Number.isNaN(d.getTime())) return d.toISOString().slice(0,10); return null; }
function dobMatch(a,b){ const da=normDob(a), db=normDob(b); if(!da||!db) return 'unknown'; if(da===db) return 'exact'; if(da.slice(0,4)===db.slice(0,4)) return 'year'; return 'none'; }

// ---------- team registry ----------
const CLUBS = [
  { slug:'arsenal', nameRu:'Арсенал', saName:'Arsenal', lsName:'Arsenal', country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
  { slug:'aston-villa', nameRu:'Астон Вилла', saName:'Aston Villa', lsName:'Aston Villa', country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
  { slug:'liverpool', nameRu:'Ливерпуль', saName:'Liverpool', lsName:'Liverpool', country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
  { slug:'manchester-city', nameRu:'Манчестер Сити', saName:'Manchester City', lsName:'Manchester City', country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
  { slug:'manchester-united', nameRu:'Манчестер Юнайтед', saName:'Manchester United', lsName:'Manchester Utd', lsAliases:['Manchester United'], country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
  { slug:'brighton', nameRu:'Брайтон', saName:'Brighton', lsName:'Brighton', country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
  { slug:'atletico-madrid', nameRu:'Атлетико Мадрид', saName:'Atletico Madrid', lsName:'Atl. Madrid', lsAliases:['Atletico Madrid'], country:'Spain', saCountryCode:'ES', lsCountry:'Spain' },
  { slug:'barcelona', nameRu:'Барселона', saName:'Barcelona', lsName:'Barcelona', country:'Spain', saCountryCode:'ES', lsCountry:'Spain' },
  { slug:'real-madrid', nameRu:'Реал Мадрид', saName:'Real Madrid', lsName:'Real Madrid', country:'Spain', saCountryCode:'ES', lsCountry:'Spain' },
  { slug:'bayern-munich', nameRu:'Бавария', saName:'Bayern München', saSearchName:'Bayern', lsName:'Bayern Munich', lsAliases:['Bayern München'], country:'Germany', saCountryCode:'DE', lsCountry:'Germany' },
  { slug:'borussia-dortmund', nameRu:'Боруссия Дортмунд', saName:'Borussia Dortmund', lsName:'Dortmund', lsAliases:['Borussia Dortmund'], country:'Germany', saCountryCode:'DE', lsCountry:'Germany' },
  { slug:'inter', nameRu:'Интер', saName:'Inter', lsName:'Inter', country:'Italy', saCountryCode:'IT', lsCountry:'Italy' },
  { slug:'napoli', nameRu:'Наполи', saName:'Napoli', lsName:'Napoli', country:'Italy', saCountryCode:'IT', lsCountry:'Italy' },
  { slug:'ac-milan', nameRu:'Милан', saName:'AC Milan', lsName:'AC Milan', country:'Italy', saCountryCode:'IT', lsCountry:'Italy' },
  { slug:'juventus', nameRu:'Ювентус', saName:'Juventus', lsName:'Juventus', country:'Italy', saCountryCode:'IT', lsCountry:'Italy' },
  { slug:'psg', nameRu:'ПСЖ', saName:'Paris Saint Germain', saSearchName:'Paris Saint', lsName:'PSG', lsAliases:['Paris Saint Germain','Paris Saint-Germain'], country:'France', saCountryCode:'FR', lsCountry:'France' },
  { slug:'rb-leipzig', nameRu:'РБ Лейпциг', saName:'RB Leipzig', lsName:'RB Leipzig', country:'Germany', saCountryCode:'DE', lsCountry:'Germany' },
  { slug:'como', nameRu:'Комо', saName:'Como', lsName:'Como', country:'Italy', saCountryCode:'IT', lsCountry:'Italy' },
  { slug:'roma', nameRu:'Рома', saName:'AS Roma', lsName:'AS Roma', country:'Italy', saCountryCode:'IT', lsCountry:'Italy' },
  { slug:'lille', nameRu:'Лилль', saName:'Lille', lsName:'Lille', country:'France', saCountryCode:'FR', lsCountry:'France' },
  { slug:'galatasaray', nameRu:'Галатасарай', saName:'Galatasaray', lsName:'Galatasaray', country:'Turkey', saCountryCode:'TR', lsCountry:'Turkey' },
  { slug:'fenerbahce', nameRu:'Фенербахче', saName:'Fenerbahce', saSearchName:'Fener', lsName:'Fenerbahce', country:'Turkey', saCountryCode:'TR', lsCountry:'Turkey' },
  { slug:'tottenham', nameRu:'Тоттенхэм', saName:'Tottenham', lsName:'Tottenham', country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
  { slug:'chelsea', nameRu:'Челси', saName:'Chelsea', lsName:'Chelsea', country:'England', saCountryCode:'GB-ENG', lsCountry:'England' },
];

const NATIONALS = [
  { teamRu:'Франция', nameEn:'France', country:'France' },
  { teamRu:'Италия', nameEn:'Italy', country:'Italy' },
  { teamRu:'Бельгия', nameEn:'Belgium', country:'Belgium' },
  { teamRu:'Германия', nameEn:'Germany', country:'Germany' },
  { teamRu:'Нидерланды', nameEn:'Netherlands', country:'Netherlands' },
  { teamRu:'Греция', nameEn:'Greece', country:'Greece' },
  { teamRu:'Испания', nameEn:'Spain', country:'Spain' },
  { teamRu:'Англия', nameEn:'England', country:'England' },
  { teamRu:'Хорватия', nameEn:'Croatia', country:'Croatia' },
  { teamRu:'Португалия', nameEn:'Portugal', country:'Portugal' },
  { teamRu:'Дания', nameEn:'Denmark', country:'Denmark' },
  { teamRu:'Норвегия', nameEn:'Norway', country:'Norway' },
  { teamRu:'Уэльс', nameEn:'Wales', country:'Wales' },
];

function slugify(s){ return normName(s).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }

function isSecondaryTeam(name){
  return /\b(u\d{1,2}|ii|iii|b|w|women|ladies|youth|reserves|academy|legends|ampute)\b/i.test(String(name||''));
}
function pickSaTeam(items, wanted){
  const name = normName(wanted.saName);
  const candidates = (items||[]).filter(t=>{
    const n = normName(t.name);
    const raw = t.name || '';
    const country = t.country?.code || t.country?.name || '';
    const countryOk = !wanted.saCountryCode || country === wanted.saCountryCode || country === wanted.country || normName(country) === normName(wanted.country) || (wanted.saCountryCode==='GB-ENG' && country==='GB-ENG');
    const nameOk = n === name || n === normName(wanted.lsName) || (name.length>=4 && (n.startsWith(name + ' ') || n === name));
    const secondary = isSecondaryTeam(raw);
    return nameOk && countryOk && (!secondary || wanted.allowSecondary);
  });
  candidates.sort((a,b)=>{
    const ea = normName(a.name)===name?0:1;
    const eb = normName(b.name)===name?0:1;
    if(ea!==eb) return ea-eb;
    const sa = isSecondaryTeam(a.name)?1:0; const sb = isSecondaryTeam(b.name)?1:0;
    if(sa!==sb) return sa-sb;
    return (Number(a.id)||999999)-(Number(b.id)||999999);
  });
  return candidates[0] || null;
}

function pickLsTeam(items, wanted, saTeam){
  const name = normName(wanted.lsName);
  const aliases = (wanted.lsAliases||[]).map(normName);
  const saId = saTeam?.id != null ? String(saTeam.id) : null;
  const saFlash = saTeam?.flashId || null;
  const candidates = (items||[]).filter(t=>{
    const n = normName(t.name);
    const country = t.country?.name || t.country?.abbr2 || '';
    const countryOk = !wanted.lsCountry || normName(country)===normName(wanted.lsCountry) || (wanted.lsCountry==='England' && (t.country?.abbr2==='gb-eng' || normName(country)==='england'));
    const nameOk = n === name || n === normName(wanted.saName) || aliases.includes(n);
    const secondary = isSecondaryTeam(t.name);
    return nameOk && countryOk && (!secondary || wanted.allowSecondary);
  });
  // prefer mapping match
  candidates.sort((a,b)=>{
    const aMap = saId && Array.isArray(a.mappings?.sstats) && a.mappings.sstats.includes(saId) ? 0 : 1;
    const bMap = saId && Array.isArray(b.mappings?.sstats) && b.mappings.sstats.includes(saId) ? 0 : 1;
    if(aMap!==bMap) return aMap-bMap;
    const aFlash = saFlash && a.uniqueId===saFlash ? 0 : 1;
    const bFlash = saFlash && b.uniqueId===saFlash ? 0 : 1;
    if(aFlash!==bFlash) return aFlash-bFlash;
    const ea = normName(a.name)===name?0:1; const eb = normName(b.name)===name?0:1;
    return ea-eb;
  });
  return candidates[0] || null;
}

function pickSaNationalTeam(items, wanted){
  const name = normName(wanted.nameEn);
  const candidates = (items||[]).filter(t=>{
    const n = normName(t.name);
    const code = t.country?.code || '';
    const countryName = t.country?.name || '';
    // national teams usually have country code == team country or name match
    const nameOk = n === name;
    const notClub = !/u\d+|women|w\b/i.test(t.name);
    const countryOk = normName(countryName) === name || code.length <= 3;
    return nameOk && notClub;
  });
  // prefer exact name and country code matching
  candidates.sort((a,b)=>{
    const aCode = (a.country?.code || '').toLowerCase();
    const bCode = (b.country?.code || '').toLowerCase();
    const aGood = aCode && !aCode.includes('-') ? 0 : 1;
    const bGood = bCode && !bCode.includes('-') ? 0 : 1;
    return aGood-bGood;
  });
  return candidates[0] || null;
}

function pickLsNationalTeam(items, wanted, saTeam){
  const name = normName(wanted.nameEn);
  const saId = saTeam?.id != null ? String(saTeam.id) : null;
  const saFlash = saTeam?.flashId || null;
  const candidates = (items||[]).filter(t=>{
    const n = normName(t.name);
    const notClub = !/u\d+|women|w\b|\bds\b/i.test(t.name);
    return n===name && notClub;
  });
  candidates.sort((a,b)=>{
    const aMap = saId && Array.isArray(a.mappings?.sstats) && a.mappings.sstats.includes(saId) ? 0 : 1;
    const bMap = saId && Array.isArray(b.mappings?.sstats) && b.mappings.sstats.includes(saId) ? 0 : 1;
    if(aMap!==bMap) return aMap-bMap;
    const aFlash = saFlash && a.uniqueId===saFlash ? 0 : 1;
    const bFlash = saFlash && b.uniqueId===saFlash ? 0 : 1;
    return aFlash-bFlash;
  });
  return candidates[0] || null;
}

function roleGroupFromLsRole(role){
  const r=(role||'').toLowerCase();
  if(r==='goalkeeper') return 'GK';
  if(r==='defender') return 'DEF';
  if(r==='midfielder') return 'MID';
  if(r==='forward' || r==='attacker') return 'FWD';
  return null;
}

function scorePair(internal, cand, teamScope){
  const bestName = (() => {
    let best = nameScore(internal.playerName, cand.name);
    for(const v of [cand.shortName, cand.firstName && cand.lastName ? `${cand.firstName} ${cand.lastName}` : null]){
      if(!v) continue;
      const n=nameScore(internal.playerName, v);
      if(n.score>best.score) best=n;
    }
    return best;
  })();
  const internalDob = internal.birthDate || null;
  const providerDob = cand.birthDate || null;
  const dob = (internalDob && providerDob) ? dobMatch(internalDob, providerDob) : 'unknown';
  const providerDobPresent = !!providerDob;
  const rc = (() => {
    if(!internal.roleGroup) return null;
    const rg = roleGroupFromLsRole(cand.role);
    if(!rg) return null;
    return rg === internal.roleGroup;
  })();
  const signals=[]; const risks=[];
  if(bestName.exact) signals.push('name_exact'); else if(bestName.score>=96) signals.push('name_very_strong'); else if(bestName.score>=92) signals.push('name_strong'); else if(bestName.score>=85) signals.push('name_possible'); else if(bestName.score>=75) signals.push('name_weak');
  if(bestName.lastNameExact) signals.push('last_name_exact');
  if(internalDob && providerDob){ if(dob==='exact') signals.push('dob_exact'); else if(dob==='year'){signals.push('dob_year_only'); risks.push('dob_not_exact');} else if(dob==='none') risks.push('dob_mismatch'); }
  else { if(providerDobPresent) signals.push('provider_dob_present'); else risks.push('dob_unknown'); }
  if(teamScope==='same_team_roster') signals.push('same_team_roster');
  if(teamScope==='same_national_roster') signals.push('same_national_roster');
  if(rc===true) signals.push('role_compatible'); else if(rc===false) risks.push('role_mismatch'); else risks.push('role_unknown');

  let score = Math.min(45, bestName.score*0.45);
  if(dob==='exact') score += 35; else if(dob==='year') score += 10; else if(dob==='none') score -= 50;
  if(teamScope==='same_team_roster' || teamScope==='same_national_roster') score += 18;
  if(rc===true) score += 4; else if(rc===false) score -= 12;
  if(bestName.exact) score += 3;
  if(!internalDob && providerDobPresent && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && bestName.score>=96) score += 8;
  score = Math.max(0, Math.min(100, Math.round(score*10)/10));

  const autoEligible = Boolean(
    (internalDob && dob==='exact' && bestName.score>=92 && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && rc!==false) ||
    (!internalDob && providerDobPresent && bestName.score>=97 && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && rc!==false) ||
    (!internalDob && providerDobPresent && bestName.exact && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && rc!==false)
  );
  return { score, evidence:{nameScore:bestName.score,nameExact:bestName.exact,tokenSort:bestName.tokenSort,lastNameExact:bestName.lastNameExact,dob,providerDobPresent,teamScope,roleCompatible:rc,signals,risks}, autoEligible };
}

function decide(candidates){
  const sorted=[...candidates].sort((a,b)=>b.score-a.score || Number(b.autoEligible)-Number(a.autoEligible));
  if(sorted.length===0) return {status:'unmatched', reason:'no_candidates', selected:null, candidates:[]};
  const top=sorted[0], second=sorted[1];
  const margin = second ? top.score-second.score : 100;
  if(top.evidence.dob==='none') return {status:'unmatched', reason:'top_candidate_dob_mismatch', selected:null, candidates:sorted.slice(0,8)};
  const multipleAuto = sorted.filter(c=>c.autoEligible).length>1;
  const closeSecond = !!second && second.score>=70 && second.evidence.dob!=='none' && margin < 6;
  const closeName = !!second && second.evidence.nameScore>=92 && margin < 10 && top.evidence.nameScore < 98;
  if(top.autoEligible && !multipleAuto && !closeSecond && !closeName){
    return {status:'auto_confirmed', reason:'unique_reliable_match', selected:top, candidates:sorted.slice(0,8)};
  }
  if(multipleAuto) return {status:'ambiguous', reason:'multiple_auto_eligible_candidates', selected:top, candidates:sorted.slice(0,8)};
  if(top.autoEligible && (closeSecond||closeName)) return {status:'ambiguous', reason:'close_second_candidate', selected:top, candidates:sorted.slice(0,8)};
  if(top.score>=75){ if(closeSecond) return {status:'ambiguous', reason:'multiple_plausible_candidates', selected:top, candidates:sorted.slice(0,8)}; return {status:'candidate', reason:'insufficient_reliable_evidence', selected:top, candidates:sorted.slice(0,8)}; }
  if(top.score>=55) return {status:'candidate', reason:'weak_candidate', selected:top, candidates:sorted.slice(0,8)};
  return {status:'unmatched', reason:'no_plausible_candidate', selected:null, candidates:sorted.slice(0,8)};
}

function buildSaCandidate(p){
  return { provider:'sstats_sa', providerPlayerId:String(p.id), name:p.name, firstName:p.firstName||null, lastName:p.lastName||null, birthDate:p.birthDate||p.birthdate||null, nationality:p.nationality||null, teamId:p.currentTeam?.id!=null?String(p.currentTeam.id):null, teamName:p.currentTeam?.name||null, teamFlashId:p.currentTeam?.flashId||null, rawName:p.name };
}
function buildLsCandidate(p){
  return { provider:'sstats_ls', providerPlayerId:String(p.id), name:p.name, shortName:p.shortName||null, birthDate:p.birthdate||p.birthDate||null, role:p.role||null, currentTeamId:p.currentTeamId||null, countryName:p.country?.name||null, slug:p.slug||null, rawName:p.name };
}

async function resolveClubTeam(club){
  const saRes = await apiGet('/Teams/list',{Name:club.saSearchName || club.saName});
  let saTeam = pickSaTeam(saRes.data?.data || saRes.data || [], club);
  // fallback: try exact saName if searchName differed
  if(!saTeam && club.saSearchName && club.saSearchName !== club.saName){
    const saRes2 = await apiGet('/Teams/list',{Name:club.saName});
    saTeam = pickSaTeam(saRes2.data?.data || saRes2.data || [], club);
  }
  const lsRes = await apiGet('/Ls/Teams',{name:club.lsName});
  let lsTeam = pickLsTeam(lsRes.data?.data || lsRes.data || [], club, saTeam);
  // fallback: try aliases
  if(!lsTeam && Array.isArray(club.lsAliases)){
    for(const alias of club.lsAliases){
      const lsRes2 = await apiGet('/Ls/Teams',{name:alias});
      lsTeam = pickLsTeam(lsRes2.data?.data || lsRes2.data || [], club, saTeam);
      if(lsTeam) break;
    }
  }
  return {saTeam, lsTeam, saRawCount:(saRes.data?.data||[]).length, lsRawCount:(lsRes.data?.data||[]).length};
}

async function resolveNationalTeam(nt){
  const saRes = await apiGet('/Teams/list',{Name:nt.nameEn});
  const saTeam = pickSaNationalTeam(saRes.data?.data || saRes.data || [], nt);
  const lsRes = await apiGet('/Ls/Teams',{name:nt.nameEn});
  const lsTeam = pickLsNationalTeam(lsRes.data?.data || lsRes.data || [], nt, saTeam);
  return {saTeam, lsTeam, saRawCount:(saRes.data?.data||[]).length, lsRawCount:(lsRes.data?.data||[]).length};
}

async function fetchSaRoster(teamId){
  const res = await apiGet('/Players/list',{teamId, limit:1000});
  return res.data?.data || [];
}
async function fetchLsRoster(teamLsId){
  const res = await apiGet('/Ls/Players',{teamId:teamLsId, limit:1000});
  return res.data?.data || [];
}

function bestCandidateForInternal(internal, providerCandidates, teamScope){
  const scored = providerCandidates.map(cand => {
    const s = scorePair(internal, cand, teamScope);
    return { candidate:cand, ...s };
  }).filter(x => x.score >= 45 || x.evidence.nameScore >= 70);
  return decide(scored);
}

function makeInternalClub(p){
  return {
    internalKey: `club:${p.clubSlug}:${p.playerSlug}`,
    kind:'club',
    playerName: p.playerName,
    teamKey: p.clubSlug,
    teamName: p.clubNameRu,
    roleGroup: p.roleGroup || null,
    positions: Array.isArray(p.positions)?p.positions:[],
    rating: p.overall ?? null,
    source:'club-cards.master.json',
    birthDate: null,
  };
}
function makeInternalNational(row){
  const teamRu=row.team;
  const name=row.player;
  const slug=slugify(name);
  return {
    internalKey: `nation:${slugify(teamRu)}:${slug}`,
    kind:'national',
    playerName: name,
    teamKey: slugify(teamRu),
    teamName: teamRu,
    roleGroup: row.role_group || null,
    positions: row.position ? [row.position] : [],
    rating: null,
    source:'players_nation_league_positions.csv',
    birthDate: null,
  };
}

function csvEscape(v){ const s=String(v??''); return /[",\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s; }

async function main(){
  const started=Date.now();
  const master = JSON.parse(fs.readFileSync('data/club-cards.master.json','utf8'));
  const natLines = fs.readFileSync('players_nation_league_positions.csv','utf8').trim().split(/\r?\n/).slice(1).filter(Boolean);
  const natRows = natLines.map(line=>{
    // simple CSV split (no quoted commas in this file)
    const [team,player,position,role_group,note] = line.split(',');
    return {team,player,position,role_group,note};
  });

  const clubs = [...new Map(master.players.map(p=>[p.clubSlug,{slug:p.clubSlug,nameRu:p.clubNameRu}])).values()];
  const clubBySlug = new Map(clubs.map(c=>[c.slug,c]));

  const teamResolutions = {};
  const saRosters = {};
  const lsRosters = {};

  console.log('=== Resolving club teams ===');
  for(const reg of CLUBS){
    const club = clubBySlug.get(reg.slug);
    if(!club){ console.log(' skip unknown club in registry', reg.slug); continue; }
    process.stdout.write(`- ${reg.slug} ... `);
    try {
      const r = await resolveClubTeam(reg);
      teamResolutions[`club:${reg.slug}`] = { kind:'club', reg, saTeam:r.saTeam?{id:r.saTeam.id,name:r.saTeam.name,flashId:r.saTeam.flashId,country:r.saTeam.country}:null, lsTeam:r.lsTeam?{uniqueId:r.lsTeam.uniqueId,name:r.lsTeam.name,mappings:r.lsTeam.mappings,country:r.lsTeam.country}:null };
      if(r.saTeam?.id){ saRosters[`club:${reg.slug}`] = await fetchSaRoster(r.saTeam.id); }
      else saRosters[`club:${reg.slug}`] = [];
      if(r.lsTeam?.uniqueId){ lsRosters[`club:${reg.slug}`] = await fetchLsRoster(r.lsTeam.uniqueId); }
      else lsRosters[`club:${reg.slug}`] = [];
      console.log(`SA=${r.saTeam?.id||'NONE'} LS=${r.lsTeam?.uniqueId||'NONE'} saRoster=${(saRosters[`club:${reg.slug}`]||[]).length} lsRoster=${(lsRosters[`club:${reg.slug}`]||[]).length}`);
    } catch(e) {
      console.log('ERROR', e.message);
      teamResolutions[`club:${reg.slug}`] = {kind:'club', reg, error:String(e.message)};
      saRosters[`club:${reg.slug}`] = []; lsRosters[`club:${reg.slug}`] = [];
    }
  }

  console.log('=== Resolving national teams ===');
  for(const reg of NATIONALS){
    process.stdout.write(`- ${reg.teamRu} ... `);
    try {
      const r = await resolveNationalTeam(reg);
      teamResolutions[`nation:${slugify(reg.teamRu)}`] = { kind:'national', reg, saTeam:r.saTeam?{id:r.saTeam.id,name:r.saTeam.name,flashId:r.saTeam.flashId,country:r.saTeam.country}:null, lsTeam:r.lsTeam?{uniqueId:r.lsTeam.uniqueId,name:r.lsTeam.name,mappings:r.lsTeam.mappings,country:r.lsTeam.country}:null };
      if(r.saTeam?.id){ saRosters[`nation:${slugify(reg.teamRu)}`] = await fetchSaRoster(r.saTeam.id); }
      else saRosters[`nation:${slugify(reg.teamRu)}`] = [];
      if(r.lsTeam?.uniqueId){ lsRosters[`nation:${slugify(reg.teamRu)}`] = await fetchLsRoster(r.lsTeam.uniqueId); }
      else lsRosters[`nation:${slugify(reg.teamRu)}`] = [];
      console.log(`SA=${r.saTeam?.id||'NONE'} LS=${r.lsTeam?.uniqueId||'NONE'} saRoster=${(saRosters[`nation:${slugify(reg.teamRu)}`]||[]).length} lsRoster=${(lsRosters[`nation:${slugify(reg.teamRu)}`]||[]).length}`);
    } catch(e) {
      console.log('ERROR', e.message);
      teamResolutions[`nation:${slugify(reg.teamRu)}`] = {kind:'national', reg, error:String(e.message)};
      saRosters[`nation:${slugify(reg.teamRu)}`] = []; lsRosters[`nation:${slugify(reg.teamRu)}`] = [];
    }
  }

  // Build SA<->LS bridge within each team roster (by name+dob)
  const saToLsBridge = {}; // saId -> {lsId, confidence, evidence}
  const lsToSaBridge = {};
  for(const teamKey of Object.keys(saRosters)){
    const saList = (saRosters[teamKey]||[]).map(buildSaCandidate);
    const lsList = (lsRosters[teamKey]||[]).map(buildLsCandidate);
    for(const sa of saList){
      let best=null; let bestScore=-1; let secondScore=-1;
      for(const ls of lsList){
        const n = nameScore(sa.name, ls.name);
        const n2 = nameScore(sa.name, ls.shortName||'');
        const n3 = nameScore(`${sa.firstName||''} ${sa.lastName||''}`.trim(), ls.name);
        const ns = Math.max(n.score,n2.score,n3.score);
        const dob = dobMatch(sa.birthDate, ls.birthDate);
        let s = ns*0.5;
        if(dob==='exact') s += 45; else if(dob==='year') s += 10; else if(dob==='none') s -= 60;
        if(s>bestScore){ secondScore=bestScore; bestScore=s; best={sa,ls,ns,dob,score:s}; }
        else if(s>secondScore){ secondScore=s; }
      }
      if(best && best.dob==='exact' && best.ns>=90 && (bestScore-secondScore)>=8){
        saToLsBridge[sa.providerPlayerId] = { lsId: best.ls.providerPlayerId, saId: sa.providerPlayerId, confidence: 'high', reason:'same_team_roster+dob_exact+name', nameSa:sa.name, nameLs:best.ls.name, dob:sa.birthDate };
        lsToSaBridge[best.ls.providerPlayerId] = { saId: sa.providerPlayerId, lsId: best.ls.providerPlayerId, confidence:'high', reason:'same_team_roster+dob_exact+name', nameSa:sa.name, nameLs:best.ls.name, dob:sa.birthDate };
      } else if(best && best.dob==='exact' && best.ns>=96 && (bestScore-secondScore)>=5){
        saToLsBridge[sa.providerPlayerId] = { lsId: best.ls.providerPlayerId, saId: sa.providerPlayerId, confidence: 'high', reason:'same_team_roster+dob_exact+name_strong', nameSa:sa.name, nameLs:best.ls.name, dob:sa.birthDate };
        lsToSaBridge[best.ls.providerPlayerId] = { saId: sa.providerPlayerId, lsId: best.ls.providerPlayerId, confidence:'high', reason:'same_team_roster+dob_exact+name_strong', nameSa:sa.name, nameLs:best.ls.name, dob:sa.birthDate };
      }
    }
  }

  const results = [];
  const unresolved = [];

  function resolveInternal(internal, teamKey, teamScope){
    const saList = (saRosters[teamKey]||[]).map(buildSaCandidate);
    const lsList = (lsRosters[teamKey]||[]).map(buildLsCandidate);
    const saDecision = bestCandidateForInternal(internal, saList, teamScope);
    const lsDecision = bestCandidateForInternal(internal, lsList, teamScope);

    // Cross-check bridge consistency when both sides auto-confirmed
    let finalStatus = 'unmatched';
    let finalReason = '';
    let saPick = saDecision.selected || null;
    let lsPick = lsDecision.selected || null;

    const saOk = saDecision.status === 'auto_confirmed';
    const lsOk = lsDecision.status === 'auto_confirmed';

    if(saOk && lsOk){
      const bridge = saPick ? saToLsBridge[saPick.candidate.providerPlayerId] : null;
      const bridgeBack = lsPick ? lsToSaBridge[lsPick.candidate.providerPlayerId] : null;
      const bridgeMatch = bridge && lsPick && bridge.lsId === lsPick.candidate.providerPlayerId;
      const bridgeBackMatch = bridgeBack && saPick && bridgeBack.saId === saPick.candidate.providerPlayerId;
      if(bridgeMatch || bridgeBackMatch || (saPick && lsPick && normName(saPick.candidate.name) && normName(lsPick.candidate.name) && dobMatch(saPick.candidate.birthDate, lsPick.candidate.birthDate)==='exact' && nameScore(saPick.candidate.name, lsPick.candidate.name).score>=85)){
        finalStatus='auto_confirmed'; finalReason='sa_ls_roster_agree';
      } else {
        // Both individually strong but bridge inconsistent - keep as candidate for review
        finalStatus='candidate'; finalReason='sa_ls_bridge_inconsistent';
      }
    } else if(saOk && !lsOk){
      // SA confirmed, LS not - still useful but mark candidate unless LS missing entirely
      if(lsList.length===0){ finalStatus='candidate'; finalReason='sa_confirmed_ls_roster_missing'; }
      else if(lsDecision.status==='unmatched'){ finalStatus='candidate'; finalReason='sa_confirmed_ls_unmatched'; }
      else { finalStatus='candidate'; finalReason='sa_confirmed_ls_'+lsDecision.status; }
    } else if(!saOk && lsOk){
      if(saList.length===0){ finalStatus='candidate'; finalReason='ls_confirmed_sa_roster_missing'; }
      else if(saDecision.status==='unmatched'){ finalStatus='candidate'; finalReason='ls_confirmed_sa_unmatched'; }
      else { finalStatus='candidate'; finalReason='ls_confirmed_sa_'+saDecision.status; }
    } else {
      // neither auto
      const statuses = [saDecision.status, lsDecision.status];
      if(statuses.includes('ambiguous')) { finalStatus='ambiguous'; finalReason='ambiguous_'+(saDecision.status==='ambiguous'?'sa':'ls'); }
      else if(statuses.includes('candidate')) { finalStatus='candidate'; finalReason='candidate_only'; }
      else { finalStatus='unmatched'; finalReason='no_reliable_match'; }
    }

    // Escalate to auto_confirmed when one side is auto_confirmed AND other side has exact same person by dob+name but was blocked only by our strictness? No - do not weaken.
    // But allow: SA auto + LS candidate with same DOB+name exact unique -> confirm as auto if bridge agrees.
    if(finalStatus!=='auto_confirmed'){
      if(saOk && lsDecision.status==='candidate' && lsPick && saPick){
        const dob=dobMatch(saPick.candidate.birthDate, lsPick.candidate.birthDate);
        const ns=nameScore(saPick.candidate.name, lsPick.candidate.name).score;
        if(dob==='exact' && ns>=85 && saToLsBridge[saPick.candidate.providerPlayerId]?.lsId===lsPick.candidate.providerPlayerId){
          finalStatus='auto_confirmed'; finalReason='sa_auto_ls_candidate_bridge_agree';
        }
      }
      if(lsOk && saDecision.status==='candidate' && lsPick && saPick){
        const dob=dobMatch(saPick.candidate.birthDate, lsPick.candidate.birthDate);
        const ns=nameScore(saPick.candidate.name, lsPick.candidate.name).score;
        if(dob==='exact' && ns>=85 && lsToSaBridge[lsPick.candidate.providerPlayerId]?.saId===saPick.candidate.providerPlayerId){
          finalStatus='auto_confirmed'; finalReason='ls_auto_sa_candidate_bridge_agree';
        }
      }
    }

    return {
      internalKey: internal.internalKey,
      kind: internal.kind,
      playerName: internal.playerName,
      teamKey: internal.teamKey,
      teamName: internal.teamName,
      roleGroup: internal.roleGroup,
      positions: internal.positions,
      finalStatus,
      finalReason,
      sa: saDecision.status === 'unmatched' ? {status:saDecision.status, reason:saDecision.reason, selected:null, topCandidates:saDecision.candidates.slice(0,3).map(c=>({id:c.candidate.providerPlayerId,name:c.candidate.name,birthDate:c.candidate.birthDate,score:c.score,autoEligible:c.autoEligible,evidence:c.evidence}))} : {status:saDecision.status, reason:saDecision.reason, selected:saPick?{id:saPick.candidate.providerPlayerId,name:saPick.candidate.name,firstName:saPick.candidate.firstName,lastName:saPick.candidate.lastName,birthDate:saPick.candidate.birthDate,nationality:saPick.candidate.nationality,score:saPick.score,autoEligible:saPick.autoEligible,evidence:saPick.evidence}:null, topCandidates:saDecision.candidates.slice(0,3).map(c=>({id:c.candidate.providerPlayerId,name:c.candidate.name,birthDate:c.candidate.birthDate,score:c.score,autoEligible:c.autoEligible,evidence:c.evidence}))},
      ls: {status:lsDecision.status, reason:lsDecision.reason, selected:lsPick?{id:lsPick.candidate.providerPlayerId,name:lsPick.candidate.name,shortName:lsPick.candidate.shortName,birthDate:lsPick.candidate.birthDate,role:lsPick.candidate.role,currentTeamId:lsPick.candidate.currentTeamId,slug:lsPick.candidate.slug,score:lsPick.score,autoEligible:lsPick.autoEligible,evidence:lsPick.evidence}:null, topCandidates:lsDecision.candidates.slice(0,3).map(c=>({id:c.candidate.providerPlayerId,name:c.candidate.name,shortName:c.candidate.shortName,birthDate:c.candidate.birthDate,score:c.score,autoEligible:c.autoEligible,evidence:c.evidence}))},
      bridge: saPick && lsPick ? {saId:saPick.candidate.providerPlayerId, lsId:lsPick.candidate.providerPlayerId, saToLs:saToLsBridge[saPick.candidate.providerPlayerId]||null, lsToSa:lsToSaBridge[lsPick.candidate.providerPlayerId]||null} : null,
    };
  }

  console.log('=== Matching club players ===');
  for(const p of master.players){
    const internal = makeInternalClub(p);
    const teamKey = `club:${p.clubSlug}`;
    const r = resolveInternal(internal, teamKey, 'same_team_roster');
    results.push(r);
    if(r.finalStatus!=='auto_confirmed') unresolved.push(r);
  }

  console.log('=== Matching national players ===');
  for(const row of natRows){
    const internal = makeInternalNational(row);
    const teamKey = `nation:${slugify(row.team)}`;
    const r = resolveInternal(internal, teamKey, 'same_national_roster');
    results.push(r);
    if(r.finalStatus!=='auto_confirmed') unresolved.push(r);
  }

  // summary
  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    byStatus: {
      auto_confirmed: results.filter(r=>r.finalStatus==='auto_confirmed').length,
      candidate: results.filter(r=>r.finalStatus==='candidate').length,
      ambiguous: results.filter(r=>r.finalStatus==='ambiguous').length,
      unmatched: results.filter(r=>r.finalStatus==='unmatched').length,
    },
    byKind: {
      club: { total: results.filter(r=>r.kind==='club').length, auto_confirmed: results.filter(r=>r.kind==='club'&&r.finalStatus==='auto_confirmed').length },
      national: { total: results.filter(r=>r.kind==='national').length, auto_confirmed: results.filter(r=>r.kind==='national'&&r.finalStatus==='auto_confirmed').length },
    },
    unresolvedCount: unresolved.length,
    apiStats: stats,
    durationMs: Date.now()-started,
    teamResolutionsSummary: Object.fromEntries(Object.entries(teamResolutions).map(([k,v])=>[k,{saId:v.saTeam?.id||null,saName:v.saTeam?.name||null,saFlashId:v.saTeam?.flashId||null,lsId:v.lsTeam?.uniqueId||null,lsName:v.lsTeam?.name||null,error:v.error||null}])),
  };
  summary.byStatus.auto_confirmed_pct = +(summary.byStatus.auto_confirmed/summary.total*100).toFixed(2);
  summary.byKind.club.auto_confirmed_pct = +(summary.byKind.club.auto_confirmed/summary.byKind.club.total*100).toFixed(2);
  summary.byKind.national.auto_confirmed_pct = +(summary.byKind.national.auto_confirmed/summary.byKind.national.total*100).toFixed(2);

  fs.writeFileSync(path.join(OUT_DIR,'mapping_results.json'), JSON.stringify({summary, results}, null, 2));
  fs.writeFileSync(path.join(OUT_DIR,'mapping_unresolved.json'), JSON.stringify({summary:{...summary, unresolvedCount:unresolved.length}, unresolved}, null, 2));
  fs.writeFileSync(path.join(OUT_DIR,'team_resolutions.json'), JSON.stringify(teamResolutions,null,2));

  // CSV
  const header = ['internalKey','kind','teamName','playerName','roleGroup','finalStatus','finalReason','saId','saName','saBirthDate','saScore','lsId','lsName','lsBirthDate','lsScore','bridgeSaToLs','bridgeLsToSa'];
  const rows = [header.join(',')];
  for(const r of results){
    rows.push([r.internalKey,r.kind,r.teamName,r.playerName,r.roleGroup||'',r.finalStatus,r.finalReason,r.sa.selected?.id||'',r.sa.selected?.name||'',r.sa.selected?.birthDate||'',r.sa.selected?.score??'',r.ls.selected?.id||'',r.ls.selected?.name||'',r.ls.selected?.birthDate||'',r.ls.selected?.score??'',r.bridge?.saToLs?.lsId||'',r.bridge?.lsToSa?.saId||''].map(csvEscape).join(','));
  }
  fs.writeFileSync(path.join(OUT_DIR,'mapping_results.csv'), rows.join('\n'));

  // manual review pack (HTML-ish markdown + CSV)
  const reviewHeader = ['internalKey','kind','teamName','playerName','roleGroup','status','reason','sa_candidate_1','sa_candidate_2','sa_candidate_3','ls_candidate_1','ls_candidate_2','ls_candidate_3','suggested_action'];
  const reviewRows=[reviewHeader.join(',')];
  for(const r of unresolved){
    const fmt = (c)=> c ? `${c.name} | id=${c.id} | dob=${c.birthDate||'?'} | score=${c.score} | ${c.evidence?.signals?.join('+')||''}` : '';
    reviewRows.push([r.internalKey,r.kind,r.teamName,r.playerName,r.roleGroup||'',r.finalStatus,r.finalReason,fmt(r.sa.topCandidates?.[0]),fmt(r.sa.topCandidates?.[1]),fmt(r.sa.topCandidates?.[2]),fmt(r.ls.topCandidates?.[0]),fmt(r.ls.topCandidates?.[1]),fmt(r.ls.topCandidates?.[2]), r.finalStatus==='ambiguous'?'manual_review':'search_or_manual_review'].map(csvEscape).join(','));
  }
  fs.writeFileSync(path.join(OUT_DIR,'manual_review_pack.csv'), reviewRows.join('\n'));

  console.log('=== SUMMARY ===');
  console.log(JSON.stringify(summary,null,2));
  console.log('Outputs:', OUT_DIR);
}

main().catch(e=>{ console.error(e); process.exit(1); });
