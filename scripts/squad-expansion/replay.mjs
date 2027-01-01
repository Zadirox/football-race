/** Read-only replay. Usage: node tests/replay.mjs export.json report.json */
import fs from 'node:fs';
import {settle,validateDraft} from '../../lib/squad-expansion/engine.ts';
const [input,output]=process.argv.slice(2);
if(!input||!output){console.error('Usage: node tests/replay.mjs export.json report.json');process.exit(2);}
const data=JSON.parse(fs.readFileSync(input,'utf8'));
if(!Array.isArray(data.records)||!data.policy||!data.selectionMethod||data.selectionUsesPostMatchData!==false)throw Error('Missing replay metadata or selection contaminated by hindsight');
const weights=[0,500,1000,1500,2500],comparable=[],excluded=[],unique=new Set();
for(const r of data.records){
 if(typeof r.fixtureId!=='string'||typeof r.profileKey!=='string'||!Number.isSafeInteger(r.legacyBasePoints)||r.legacyBasePoints<0||!Number.isFinite(Date.parse(r.deadline))||!Number.isFinite(Date.parse(r.selectionAt))||Date.parse(r.selectionAt)>=Date.parse(r.deadline))throw Error('Invalid baseline or selection time');
 const key=JSON.stringify([r.profileKey,r.fixtureId]);if(unique.has(key))throw Error('Duplicate fixture/profile row');unique.add(key);
 try{
  validateDraft(r.snapshot.draft,r.snapshot.cards);
  const outcomes=new Map(Object.entries(r.outcomes));
  const withoutBench={...r.snapshot,draft:{...r.snapshot.draft,bench:[{cardId:null,target:null},{cardId:null,target:null}]}};
  const results=weights.map(extraBps=>settle(r.snapshot,outcomes,{...data.policy,extraBps}));
  const baseline=weights.map(extraBps=>settle(withoutBench,outcomes,{...data.policy,extraBps}));
  if([...results,...baseline].some(x=>x.status!=='final')){excluded.push({key,reason:'official data pending'});continue;}
  comparable.push({profileKey:r.profileKey,fixtureId:r.fixtureId,collectionCount:r.collectionCount,legacy:r.legacyBasePoints,
    filled:Object.values(r.snapshot.draft.main).filter(Boolean).length,bench:r.snapshot.draft.bench.filter(x=>x.cardId).length,
    points:results.map(x=>x.total),noBench:baseline.map(x=>x.total)});
 }catch(e){excluded.push({key,reason:e.message});}
}
function mean(a){return a.length?a.reduce((s,n)=>s+n,0)/a.length:null}
function quantile(a,p){return a.length?[...a].sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(p*a.length))]:null}
function percentiles(values){return {p10:quantile(values,.1),p50:quantile(values,.5),p90:quantile(values,.9),p99:quantile(values,.99)}}
function summary(rows){
 const legacy=rows.map(x=>x.legacy),base=mean(legacy);
 return {rows:rows.length,legacyMean:base,legacyPercentiles:percentiles(legacy),
   meanFilled:mean(rows.map(x=>x.filled)),meanBench:mean(rows.map(x=>x.bench)),
   fullFive:mean(rows.map(x=>Number(x.filled===5))),fullSeven:mean(rows.map(x=>Number(x.filled===5&&x.bench===2))),
   variants:weights.map((extraBps,i)=>{
     const a=rows.map(x=>x.points[i]),m=mean(a);
     return {extraBps,mean:m,deltaPercent:base&&m!==null?(m/base-1)*100:null,...percentiles(a),
       total:a.length?a.reduce((s,n)=>s+n,0):null,noReserveMean:mean(rows.map(r=>r.noBench[i])),
       reserveEffect:mean(rows.map(r=>r.points[i]-r.noBench[i])),lowerThanLegacy:rows.filter(r=>r.points[i]<r.legacy).length};
   })};
}
const profiles=[...new Set(comparable.map(x=>x.profileKey))];
const buckets=[['0–25',0,25],['26–50',26,50],['51–100',51,100],['101+',101,Infinity]].map(([label,min,max])=>({label,...summary(comparable.filter(r=>Number.isSafeInteger(r.collectionCount)&&r.collectionCount>=min&&r.collectionCount<=max))}));
fs.writeFileSync(output,JSON.stringify({selectionMethod:data.selectionMethod,policy:data.policy,total:data.records.length,comparable:comparable.length,excluded,overall:summary(comparable),byProfile:profiles.map(profileKey=>({profileKey,...summary(comparable.filter(r=>r.profileKey===profileKey))})),byCollectionSize:buckets},null,2));
console.log('Replay rows:',comparable.length,'excluded:',excluded.length,'No write to game.');
