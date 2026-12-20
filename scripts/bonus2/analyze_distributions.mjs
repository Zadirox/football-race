import fs from 'fs';
import path from 'path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')), '../..');
const dir=path.join(root,'data/bonus2/cache');
const files=fs.readdirSync(dir).filter(f=>f.includes('GameLineups'));
const posMap={Goalkeeper:'GK',Defender:'DEF','Centre back':'DEF',Fullback:'DEF',Wingback:'DEF',Midfielder:'MID','Defensive midfielder':'MID','Central midfielder':'MID','Attacking midfielder':'MID',Forward:'FWD',Striker:'FWD',Winger:'FWD','Centre forward':'FWD'};
const byPos={GK:[],DEF:[],MID:[],FWD:[]};
for(const f of files){
  const j=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
  const lineups=j?.data?.data?.lineups||[];
  for(const lu of lineups){
    for(const p of (lu.players||[])){
      const s=p.statistics||p.stat||{};
      const pos=posMap[p.position]||null;
      if(!pos) continue;
      byPos[pos].push({
        rating: num(s.rating), goals:num(s.goals), assists:num(s.assists), saves:num(s.saves), goalsConceded:num(s.goalsConceded),
        tacklesWon:num(s.tacklesWon), interceptions:num(s.interceptions), clearances:num(s.clearances),
        keyPasses:num(s.keyPasses), bigChancesCreated:num(s.bigChancesCreated), shotsOnTarget:num(s.shotsOnTarget),
        dribblesWon:num(s.dribblesWon), duelsWon:num(s.duelsWon), duelsTotal:num(s.duelsTotal),
        passesAccurate:num(s.passesAccurate), passesTotal:num(s.passesTotal),
        bigChancesMissed:num(s.bigChancesMissed), yellowCards:num(s.yellowCards), redCards:num(s.redCards),
        penaltiesSaved:num(s.penaltiesSaved), ownGoals:num(s.ownGoals ?? s.goalsOwn),
        minutes:num(p.minutesPlayed ?? p.playerMinutesPlayed ?? s.minutesPlayed),
        isBestRating:s.isBestRating===true, isBestInTeam:s.isBestInTeam===true
      });
    }
  }
}
function num(v){ if(v===null||v===undefined||v==='') return null; const n=Number(v); return Number.isFinite(n)?n:null; }
function pct(arr, p){ const a=arr.filter(x=>x!==null).sort((x,y)=>x-y); if(!a.length) return null; const i=(p/100)*(a.length-1); const lo=Math.floor(i),hi=Math.ceil(i); return +(a[lo]+(a[hi]-a[lo])*(i-lo)).toFixed(3); }
function rate(arr, pred){ const a=arr.filter(x=>x!==null); if(!a.length) return null; return +(a.filter(pred).length/a.length*100).toFixed(2); }
const metrics=['rating','goals','assists','saves','goalsConceded','tacklesWon','interceptions','clearances','keyPasses','bigChancesCreated','shotsOnTarget','dribblesWon','duelsWon','passesAccurate','passesTotal','bigChancesMissed'];
const out={meta:{files:files.length, totalPlayers:Object.values(byPos).reduce((a,b)=>a+b.length,0)}};
for(const pos of ['GK','DEF','MID','FWD']){
  const rows=byPos[pos];
  out[pos]={n:rows.length};
  for(const m of metrics){
    const vals=rows.map(r=>r[m]);
    out[pos][m]={p50:pct(vals,50),p75:pct(vals,75),p90:pct(vals,90),p95:pct(vals,95),gte1:rate(vals,v=>v>=1),gte2:rate(vals,v=>v>=2),gte3:rate(vals,v=>v>=3),gte4:rate(vals,v=>v>=4),gte5:rate(vals,v=>v>=5)};
  }
  const acc=rows.map(r=>{ if(r.passesTotal && r.passesTotal>0 && r.passesAccurate!==null) return +(r.passesAccurate/r.passesTotal*100).toFixed(2); return null; });
  out[pos].passAccPct={p50:pct(acc,50),p75:pct(acc,75),p90:pct(acc,90),gte85:rate(acc,v=>v>=85),gte90:rate(acc,v=>v>=90),n:acc.filter(x=>x!==null).length};
  const cs=rows.map(r=>{ if(r.minutes===null || r.minutes<60) return null; if(r.goalsConceded===null) return null; return r.goalsConceded===0?1:0; });
  out[pos].cleanSheet60={rate:rate(cs,v=>v===1),n:cs.filter(x=>x!==null).length};
  out[pos].bestRating={rate:rate(rows.map(r=>r.isBestRating?1:0),v=>v===1)};
  out[pos].bestInTeam={rate:rate(rows.map(r=>r.isBestInTeam?1:0),v=>v===1)};
}
fs.mkdirSync(path.join(root,'data/bonus2/out'),{recursive:true});
fs.writeFileSync(path.join(root,'data/bonus2/out/performance_distributions.json'), JSON.stringify(out,null,2));
console.log(JSON.stringify(out.meta));
for(const pos of ['GK','DEF','MID','FWD']){
  const p=out[pos];
  console.log(pos, 'n='+p.n, 'rating p75='+p.rating.p75,'p90='+p.rating.p90, 'tackles>=2='+p.tacklesWon.gte2,'>=3='+p.tacklesWon.gte3,'int>=2='+p.interceptions.gte2,'clr>=3='+p.clearances.gte3,'saves>=3='+p.saves.gte3,'>=5='+p.saves.gte5,'keyPass>=2='+p.keyPasses.gte2,'SOT>=2='+p.shotsOnTarget.gte2,'drib>=2='+p.dribblesWon.gte2,'passAcc90%+='+p.passAccPct.gte90,'CS60='+p.cleanSheet60.rate);
}
