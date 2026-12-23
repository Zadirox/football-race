import fs from 'fs';
import path from 'path';

const CACHE_DIR=path.resolve('data/bonus2/cache');
const OUT_DIR=path.resolve('data/bonus2/out');
fs.mkdirSync(CACHE_DIR,{recursive:true}); fs.mkdirSync(OUT_DIR,{recursive:true});
import { tsImport } from 'tsx/esm/api';
const moduleClient = await tsImport('../../lib/bonus2/client.ts', import.meta.url);
const { SstatsClient } = moduleClient.default ?? moduleClient;
const client = new SstatsClient({ cacheDir: CACHE_DIR, minIntervalMs: 1500 });
const stats = client.stats;
function apiGet(pathname, params = {}, opts = {}) {
  return client.getJson(pathname, params, { cacheTtlMs: 7*24*3600*1000, ...opts });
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
