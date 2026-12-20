import fs from 'fs';
import path from 'path';

const BASE='https://api.sstats.net';
const CACHE_DIR=path.resolve('data/bonus2/cache');
const OUT_DIR=path.resolve('data/bonus2/out');
fs.mkdirSync(CACHE_DIR,{recursive:true}); fs.mkdirSync(OUT_DIR,{recursive:true});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const jitter=(ms)=>Math.round(ms*(0.7+Math.random()*0.6));
let lastAt=0; const stats={requests:0,cacheHits:0,retries:0,rateLimited:0,errors:0};
function safeName(s){ return s.replace(/https?:\/\//g,'').replace(/[^a-zA-Z0-9._=+-]+/g,'_').slice(0,180); }
function cachePath(key){ return path.join(CACHE_DIR, safeName(key)+'.json'); }
function readCache(key){ const p=cachePath(key); if(!fs.existsSync(p)) return null; try{return JSON.parse(fs.readFileSync(p,'utf8'));}catch{return null;} }
function writeCache(key,val){ fs.writeFileSync(cachePath(key), JSON.stringify(val,null,2)); }
async function apiGet(pathname, params={}, opts={}){
  const url=new URL(BASE+pathname);
  for(const [k,v] of Object.entries(params)){ if(v===undefined||v===null||v==='') continue; url.searchParams.set(k,String(v)); }
  const key=opts.cacheKey??url.toString();
  if(!opts.force){ const cached=readCache(key); if(cached && cached.__cache?.status===200){ const age=Date.now()-new Date(cached.__cache.fetchedAt).getTime(); const ttl=opts.cacheTtlMs??7*24*3600*1000; if(age>=0&&age<=ttl){ stats.cacheHits++; return {data:cached.data,status:200,fromCache:true,url:url.toString()}; } } }
  let attempt=0; while(true){ attempt++; const wait=(opts.minIntervalMs??1500)-(Date.now()-lastAt); if(wait>0) await sleep(wait); lastAt=Date.now(); stats.requests++; let res,text; try{ res=await fetch(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(opts.timeoutMs??20000)}); text=await res.text(); } catch(err){ stats.errors++; if(attempt<=(opts.maxRetries??5)){ stats.retries++; await sleep(jitter(Math.min(30000,1000*2**(attempt-1)))); continue;} throw err; }
    if(res.status===429 || (res.status>=500&&res.status<=599)){ if(res.status===429) stats.rateLimited++; stats.errors++; if(attempt<=(opts.maxRetries??5)){ stats.retries++; const ra=res.headers.get('retry-after'); const raMs=ra?(/^\d+$/.test(ra)?Number(ra)*1000:(Date.parse(ra)-Date.now())):NaN; const backoff=Number.isFinite(raMs)&&raMs>0?raMs:Math.min(60000,1000*2**(attempt-1)); console.warn('retry',res.status,attempt,backoff); await sleep(jitter(backoff)); continue; } }
    let data=null; try{data=text?JSON.parse(text):null;}catch{data={__raw:text};}
    const payload={__cache:{url:url.toString(),fetchedAt:new Date().toISOString(),status:res.status},data};
    if(res.status===200) writeCache(key,payload);
    if(!res.ok){ const e=new Error(`HTTP ${res.status} ${url}`); e.status=res.status; e.body=data; throw e; }
    return {data,status:res.status,fromCache:false,url:url.toString()}; }
}

const LEAGUES = [
  {code:'UCL', id:2, name:'UEFA Champions League'},
  {code:'UEL', id:3, name:'UEFA Europa League'},
  {code:'UECL', id:848, name:'UEFA Europa Conference League'},
  {code:'EPL', id:39, name:'Premier League'},
  {code:'LaLiga', id:140, name:'La Liga'},
  {code:'Bundesliga', id:78, name:'Bundesliga'},
  {code:'SerieA', id:135, name:'Serie A'},
  {code:'Ligue1', id:61, name:'Ligue 1'},
  {code:'SuperLig', id:203, name:'Super Lig'},
  {code:'UNL', id:5, name:'UEFA Nations League'},
];

const POSITION_MAP = {
  G:'GK', GK:'GK', Goalkeeper:'GK',
  D:'DEF', M:'DEF', // sometimes
  // we'll use role/position heuristics
};

function detectPos(p){
  // Ls lineup player: isGoalkeeper, position, formationLine etc
  if(p.isGoalkeeper) return 'GK';
  const pos=(p.position||'').toLowerCase();
  if(!pos) return null;
  if(pos.includes('goalkeeper')) return 'GK';
  if(pos.includes('back') || pos==='defender') return 'DEF';
  if(pos.includes('midfield')) return 'MID';
  if(pos.includes('forward') || pos.includes('striker') || pos.includes('winger') || pos.includes('attacker')) return 'FWD';
  return null;
}

const TRACK_FIELDS = [
  // existing bonus-related
  'rating','goals','assists','saves','savesGoals','tacklesWon','tacklesTotal',
  // requested / interesting
  'cleanSheet','penaltiesSaved','penaltySaves','penaltySavesMissed','penaltiesFaced','penaltiesGivenAway','penaltiesCommitted','penaltiesNotConverted',
  'keyPasses','expectedAssists','chancesCreated','assistsSecond','accuratePassesPercent',
  'shotsTotal','shotsOnTarget','shotsOffTarget','shotsBlocked','shotsWoodwork','expectedGoals','expectedGoalsOnTarget','expectedGoalsOnTargetFaced','goalsNonPenalty',
  'dribblesWon','dribblesAttempted','dribblesSuccessful','dribblesPast','dribbledPast',
  'duelsWon','duelsTotal','groundDuelsWon','groundDuelsTotal','aerialDuelsWon','aerialDuelsTotal',
  'tacklesInterceptions','tacklesBlocks','interceptions','clearances',
  'passesTotal','passesAccurate','passesKey','crossesTotal','crossesAccurate','longBallsTotal','longBallsAccurate','longBallsSuccessful',
  'touches','touchesInBox','possessionLost','dispossessed','turnovers',
  'foulsCommitted','foulsWon','wasFouled','yellowCards','redCards',
  'offsides','minutesPlayed','playerMinutesPlayed',
  'goalsConceded','goalsConcededInsideBox','goalsConcededOutsideBox','savesInsideBox','savesOutsideBox','savesTotal',
  'goalsPrevented','xgOnTarget','punches','highClaims','successfulRunsOut','sweeperKeeperActions',
  'errorsLeadToGoal','errorsLeadToShot','errorsLeadingToGoal','errorsLeadingToShot',
  'hitWoodwork','bigChancesMissed','bigChancesCreated',
  'manOfTheMatch','captain','isBestRating','isBestInTeam','goalsOwn','scoringChances'
];

function isPresent(v){ return v !== null && v !== undefined && v !== ''; }
function isNum(v){ return typeof v === 'number' && Number.isFinite(v); }

async function main(){
  const samplePerLeague = Number(process.env.SAMPLE_PER_LEAGUE || 2);
  const matches = [];
  for(const lg of LEAGUES){
    const from = lg.code==='UNL' ? '2026-09-01' : '2026-12-01';
    const to = lg.code==='UNL' ? '2026-10-01' : '2026-12-20';
    const list = await apiGet('/Games/list',{LeagueId:lg.id, Year:2026, From:from, To:to, Limit:200});
    const games = (list.data?.data||[]).filter(g=>String(g.statusName).toLowerCase().includes('ended') || g.status===8);
    // pick sample spread out
    const picked = [];
    for(let i=0;i<games.length && picked.length<samplePerLeague;i+=Math.max(1,Math.floor(games.length/samplePerLeague))){
      picked.push(games[i]);
    }
    for(const g of picked.slice(0,samplePerLeague)){
      matches.push({league:lg.code, leagueId:lg.id, leagueName:lg.name, gameId:g.id, flashId:g.flashId, home:g.homeTeam?.name, away:g.awayTeam?.name, dateUtc:g.dateUtc, statusName:g.statusName});
    }
  }

  console.log('matches sampled=', matches.length);
  const fieldStats = {}; // field -> {present,missing,nonZero,nonNull,total,byPos:{GK:{...}}}
  for(const f of TRACK_FIELDS){ fieldStats[f] = {present:0,missing:0,nonZero:0,total:0,byPos:{GK:{present:0,missing:0,nonZero:0,total:0},DEF:{present:0,missing:0,nonZero:0,total:0},MID:{present:0,missing:0,nonZero:0,total:0},FWD:{present:0,missing:0,nonZero:0,total:0},UNK:{present:0,missing:0,nonZero:0,total:0}}}; }

  const examples = {}; // field -> examples
  const perMatch = [];
  const positionCounts = {GK:0,DEF:0,MID:0,FWD:0,UNK:0};

  for(const m of matches){
    if(!m.flashId){ console.log('no flashId', m.gameId); continue; }
    try {
      const lu = await apiGet('/Ls/GameLineups',{id:m.flashId});
      const lineups = lu.data?.data?.lineups || [];
      const players = [];
      for(const l of lineups){
        for(const p of (l.players||[])){
          if(!p.statistics) continue;
          const pos = detectPos(p) || 'UNK';
          players.push({name:p.playerName, pos, side:l.side, shirt:p.shirtNumber, stats:p.statistics});
        }
      }
      perMatch.push({league:m.league, gameId:m.gameId, flashId:m.flashId, match:`${m.home} vs ${m.away}`, playersWithStats:players.length});
      for(const p of players){
        positionCounts[p.pos]++;
        for(const f of TRACK_FIELDS){
          const v = p.stats[f];
          const fsx = fieldStats[f];
          fsx.total++; fsx.byPos[p.pos].total++;
          if(isPresent(v)){ fsx.present++; fsx.byPos[p.pos].present++; if((isNum(v) && v!==0) || (typeof v==='boolean' && v===true)) { fsx.nonZero++; fsx.byPos[p.pos].nonZero++; }
            if(!examples[f] && ((isNum(v)&&v!==0) || typeof v==='boolean')){
              examples[f] = {league:m.league, match:`${m.home} vs ${m.away}`, player:p.name, pos:p.pos, value:v};
            }
          } else { fsx.missing++; fsx.byPos[p.pos].missing++; }
        }
      }
      console.log('ok', m.league, m.flashId, 'playersWithStats=', players.length);
    } catch(e) {
      console.warn('fail', m.league, m.flashId, e.message);
      perMatch.push({league:m.league, gameId:m.gameId, flashId:m.flashId, error:String(e.message)});
    }
  }

  const report = { generatedAt:new Date().toISOString(), samplePerLeague, matchesSampled:matches.length, matches, perMatch, positionCounts, fieldStats, examples, apiStats:stats };
  fs.writeFileSync(path.join(OUT_DIR,'stats_audit_ls.json'), JSON.stringify(report,null,2));
  console.log('saved stats_audit_ls.json');
  console.log('positionCounts', positionCounts);
  console.log('apiStats', stats);
}

main().catch(e=>{ console.error(e); process.exit(1); });
