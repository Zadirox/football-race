import fs from 'fs';
import path from 'path';

const BASE='https://api.sstats.net';
const CACHE_DIR=path.resolve('data/bonus2/cache');
const OUT_DIR=path.resolve('data/bonus2/out');
fs.mkdirSync(CACHE_DIR,{recursive:true}); fs.mkdirSync(OUT_DIR,{recursive:true});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const jitter=(ms)=>Math.round(ms*(0.7+Math.random()*0.6));
let lastAt=0; const apiStats={requests:0,cacheHits:0,retries:0,rateLimited:0,errors:0};
function safeName(s){ return s.replace(/https?:\/\//g,'').replace(/[^a-zA-Z0-9._=+-]+/g,'_').slice(0,180); }
function cachePath(key){ return path.join(CACHE_DIR, safeName(key)+'.json'); }
function readCache(key){ const p=cachePath(key); if(!fs.existsSync(p)) return null; try{return JSON.parse(fs.readFileSync(p,'utf8'));}catch{return null;} }
function writeCache(key,val){ fs.writeFileSync(cachePath(key), JSON.stringify(val,null,2)); }
async function apiGet(pathname, params={}, opts={}){
  const url=new URL(BASE+pathname);
  for(const [k,v] of Object.entries(params)){ if(v===undefined||v===null||v==='') continue; url.searchParams.set(k,String(v)); }
  const key=opts.cacheKey??url.toString();
  if(!opts.force){ const cached=readCache(key); if(cached && cached.__cache?.status===200){ const age=Date.now()-new Date(cached.__cache.fetchedAt).getTime(); const ttl=opts.cacheTtlMs??7*24*3600*1000; if(age>=0&&age<=ttl){ apiStats.cacheHits++; return {data:cached.data,status:200,fromCache:true,url:url.toString()}; } } }
  let attempt=0; while(true){ attempt++; const wait=(opts.minIntervalMs??1500)-(Date.now()-lastAt); if(wait>0) await sleep(wait); lastAt=Date.now(); apiStats.requests++; let res,text; try{ res=await fetch(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(opts.timeoutMs??20000)}); text=await res.text(); } catch(err){ apiStats.errors++; if(attempt<=(opts.maxRetries??5)){ apiStats.retries++; await sleep(jitter(Math.min(30000,1000*2**(attempt-1)))); continue;} throw err; }
    if(res.status===429 || (res.status>=500&&res.status<=599)){ if(res.status===429) apiStats.rateLimited++; apiStats.errors++; if(attempt<=(opts.maxRetries??5)){ apiStats.retries++; const ra=res.headers.get('retry-after'); const raMs=ra?(/^\d+$/.test(ra)?Number(ra)*1000:(Date.parse(ra)-Date.now())):NaN; const backoff=Number.isFinite(raMs)&&raMs>0?raMs:Math.min(60000,1000*2**(attempt-1)); console.warn('retry',res.status,'attempt',attempt,'backoff',backoff); await sleep(jitter(backoff)); continue; } }
    let data=null; try{data=text?JSON.parse(text):null;}catch{data={__raw:text};}
    const payload={__cache:{url:url.toString(),fetchedAt:new Date().toISOString(),status:res.status},data};
    if(res.status===200) writeCache(key,payload);
    if(!res.ok){ const e=new Error(`HTTP ${res.status} ${url}`); e.status=res.status; e.body=data; throw e; }
    return {data,status:res.status,fromCache:false,url:url.toString()}; }
}

const LEAGUES = [
  {code:'UCL', id:2, from:'2026-12-01', to:'2026-12-20'},
  {code:'UEL', id:3, from:'2026-12-01', to:'2026-12-20'},
  {code:'UECL', id:848, from:'2026-12-01', to:'2026-12-20'},
  {code:'EPL', id:39, from:'2026-12-01', to:'2026-12-20'},
  {code:'LaLiga', id:140, from:'2026-12-01', to:'2026-12-20'},
  {code:'Bundesliga', id:78, from:'2026-12-01', to:'2026-12-20'},
  {code:'SerieA', id:135, from:'2026-12-01', to:'2026-12-20'},
  {code:'Ligue1', id:61, from:'2026-12-01', to:'2026-12-20'},
  {code:'SuperLig', id:203, from:'2026-12-01', to:'2026-12-20'},
  {code:'UNL', id:5, from:'2026-09-01', to:'2026-10-01'},
];

function isNum(v){ return typeof v==='number' && Number.isFinite(v); }
function isPresent(v){ return v!==null && v!==undefined && v!==''; }

function evalBonus(stats){
  // Rules (owner-approved): OR conditions; missing != 0; unknown blocks final denial.
  // Uses tacklesWon ONLY (variant A). No substitution.
  const rating = isNum(stats.rating) ? stats.rating : null;
  const goals = isNum(stats.goals) ? stats.goals : null;
  const assists = isNum(stats.assists) ? stats.assists : null;
  const saves = isNum(stats.saves) ? stats.saves : (isNum(stats.savesGoals) ? stats.savesGoals : (isNum(stats.savesTotal) ? stats.savesTotal : null));
  const tacklesWon = isNum(stats.tacklesWon) ? stats.tacklesWon : null; // ONLY this field

  const checks = [
    {field:'rating', op:'>=', threshold:5.9, value:rating, pass: rating!==null ? rating>=5.9 : null},
    {field:'goals', op:'>=', threshold:1, value:goals, pass: goals!==null ? goals>=1 : null},
    {field:'assists', op:'>=', threshold:1, value:assists, pass: assists!==null ? assists>=1 : null},
    {field:'savesGoals', op:'>=', threshold:3, value:saves, pass: saves!==null ? saves>=3 : null},
    {field:'tacklesWon', op:'>=', threshold:2, value:tacklesWon, pass: tacklesWon!==null ? tacklesWon>=2 : null},
  ];
  const anyPass = checks.some(c=>c.pass===true);
  const anyUnknown = checks.some(c=>c.pass===null);
  const allKnownFail = checks.every(c=>c.pass===false);
  let decision;
  if(anyPass) decision='awarded';
  else if(allKnownFail) decision='denied'; // all 5 known and none passed
  else decision='pending_unknown'; // no pass, but some unknown -> cannot deny finally
  return {decision, checks, anyPass, anyUnknown, allKnownFail};
}

async function main(){
  const enrichedPath = path.join(OUT_DIR,'mapping_results_enriched.json');
  const basePath = path.join(OUT_DIR,'mapping_results.json');
  const mappingPath = fs.existsSync(enrichedPath) ? enrichedPath : basePath;
  console.log('Using mapping:', mappingPath);
  if(!fs.existsSync(mappingPath)) throw new Error('mapping_results.json not found. Run build_mapping.mjs first.');
  const mapping = JSON.parse(fs.readFileSync(mappingPath,'utf8'));
  const confirmed = mapping.results.filter(r=>r.finalStatus==='auto_confirmed' && r.ls?.selected?.id);
  const byLsId = new Map();
  for(const r of confirmed){ byLsId.set(String(r.ls.selected.id), r); }

  const samplePerLeague = Number(process.env.SAMPLE_PER_LEAGUE || 2);
  const matches = [];
  for(const lg of LEAGUES){
    const list = await apiGet('/Games/list',{LeagueId:lg.id, Year:2026, From:lg.from, To:lg.to, Limit:200});
    const games = (list.data?.data||[]).filter(g=>String(g.statusName).toLowerCase().includes('ended') || g.status===8);
    const picked=[]; for(let i=0;i<games.length && picked.length<samplePerLeague;i+=Math.max(1,Math.floor(games.length/samplePerLeague))) picked.push(games[i]);
    for(const g of picked.slice(0,samplePerLeague)) matches.push({league:lg.code, leagueId:lg.id, gameId:g.id, flashId:g.flashId, home:g.homeTeam?.name, away:g.awayTeam?.name, statusName:g.statusName});
  }

  const perMatch=[];
  let totalPlayers=0, totalMappedPlayers=0, awarded=0, denied=0, pending=0, notMappedWithStats=0;
  const awardedExamples=[]; const pendingExamples=[]; const deniedExamples=[];

  for(const m of matches){
    if(!m.flashId) continue;
    try{
      const lu = await apiGet('/Ls/GameLineups',{id:m.flashId});
      const lineups = lu.data?.data?.lineups || [];
      let mPlayers=0,mMapped=0,mAwarded=0,mDenied=0,mPending=0,mNotMapped=0;
      for(const l of lineups){
        for(const p of (l.players||[])){
          if(!p.statistics) continue;
          mPlayers++; totalPlayers++;
          const lsId=String(p.playerId);
          const mapped = byLsId.get(lsId);
          if(!mapped){ mNotMapped++; notMappedWithStats++; continue; }
          mMapped++; totalMappedPlayers++;
          const ev = evalBonus(p.statistics);
          if(ev.decision==='awarded'){ mAwarded++; awarded++; if(awardedExamples.length<20) awardedExamples.push({league:m.league,match:`${m.home} vs ${m.away}`,player:p.playerName,internal:mapped.playerName,lsId,checks:ev.checks.filter(c=>c.pass===true).map(c=>`${c.field}${c.op}${c.threshold}(${c.value})`)}); }
          else if(ev.decision==='denied'){ mDenied++; denied++; if(deniedExamples.length<10) deniedExamples.push({league:m.league,match:`${m.home} vs ${m.away}`,player:p.playerName,internal:mapped.playerName,lsId}); }
          else { mPending++; pending++; if(pendingExamples.length<20) pendingExamples.push({league:m.league,match:`${m.home} vs ${m.away}`,player:p.playerName,internal:mapped.playerName,lsId,unknown:ev.checks.filter(c=>c.pass===null).map(c=>c.field),knownFails:ev.checks.filter(c=>c.pass===false).map(c=>c.field)}); }
        }
      }
      perMatch.push({league:m.league,gameId:m.gameId,flashId:m.flashId,match:`${m.home} vs ${m.away}`,playersWithStats:mPlayers,mapped:mMapped,notMapped:mNotMapped,awarded:mAwarded,denied:mDenied,pending_unknown:mPending});
      console.log('ok', m.league, m.flashId, 'mapped', mMapped,'/',mPlayers, 'awarded',mAwarded,'denied',mDenied,'pending',mPending);
    }catch(e){ console.warn('fail', m.league, m.flashId, e.message); perMatch.push({league:m.league,gameId:m.gameId,flashId:m.flashId,match:`${m.home} vs ${m.away}`,error:String(e.message)}); }
  }

  const summary = {
    generatedAt:new Date().toISOString(),
    note:'DRY-RUN ONLY. No DB writes. No score_events. No points awarded.',
    rules:{conditions:'OR', thresholds:{rating:'>=5.9',goals:'>=1',assists:'>=1',savesGoals:'>=3',tacklesWon:'>=2'}, tacklesSource:'Ls/GameLineups.statistics.tacklesWon (variant A, owner-approved)', missing:'null!=0', unknown:'cannot deny finally'},
    mapping:{total:mapping.summary.total, auto_confirmed:mapping.summary.byStatus.auto_confirmed, auto_confirmed_pct:mapping.summary.byStatus.auto_confirmed_pct},
    sample:{matches:matches.length, leagues:LEAGUES.map(l=>l.code)},
    totals:{playersWithStats:totalPlayers, mappedPlayers:totalMappedPlayers, notMappedWithStats, awarded, denied, pending_unknown:pending},
    rates:{mapped_pct_of_players_with_stats: totalPlayers? +(totalMappedPlayers/totalPlayers*100).toFixed(2):0, awarded_pct_of_mapped: totalMappedPlayers? +(awarded/totalMappedPlayers*100).toFixed(2):0, denied_pct_of_mapped: totalMappedPlayers? +(denied/totalMappedPlayers*100).toFixed(2):0, pending_pct_of_mapped: totalMappedPlayers? +(pending/totalMappedPlayers*100).toFixed(2):0},
    awardedExamples, pendingExamples, deniedExamples, apiStats, perMatch
  };
  fs.writeFileSync(path.join(OUT_DIR,'dry_run_bonus_results.json'), JSON.stringify(summary,null,2));
  console.log(JSON.stringify(summary,null,2));
}

main().catch(e=>{ console.error(e); process.exit(1); });
