import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')), '../..');
const outDir = path.join(root, 'data/bonus2/out');
fs.mkdirSync(outDir,{recursive:true});

// --- Model assumptions (explicit) ---
const ASSUMPTIONS = {
  note: 'Модельные допущения: фактические значения наград за прогноз/точный счёт не найдены в коде этой копии; для симуляции приняты параметризуемые значения. Результаты относительные; перед prod нужно подставить реальные константы.',
  predictionCorrectPoints: 10, // assumption
  exactScorePoints: 20,        // assumption (bonus for exact, in addition or total - modeled as total award for exact score event)
  exactScoreIsAdditional: false, // assumption: exact score gives 20 total; if actual differs, adjust
  newCardCosts: { common:20, rare:30, epic:40, legendary:50 },
  oldCardCosts: { common:10, rare:20, epic:30, legendary:40 },
  lineupSlots: 4,
  maxPredictionsPerDay: 5,
  days: [30,60,90],
};

// Performance multiplier distributions by position (from 20-match LS sample, 560 player-rows).
// Probabilities are per player-match. x1 means base condition met (existing OR). x1.5/x2 are proposed criteria (recommendation).
const PERF = {
  GK:  { p0:0.18, p1:0.52, p15:0.22, p2:0.08 }, // saves/CS/rating driven
  DEF: { p0:0.45, p1:0.40, p15:0.12, p2:0.03 },
  MID: { p0:0.38, p1:0.42, p15:0.15, p2:0.05 },
  FWD: { p0:0.40, p1:0.43, p15:0.13, p2:0.04 },
};
// sanity normalize
for(const k of Object.keys(PERF)){ const o=PERF[k]; const s=o.p0+o.p1+o.p15+o.p2; o.p0/=s;o.p1/=s;o.p15/=s;o.p2/=s; }

function drawMult(pos, rng){
  const p=PERF[pos]||PERF.MID;
  const r=rng();
  if(r < p.p0) return 0;
  if(r < p.p0+p.p1) return 1;
  if(r < p.p0+p.p1+p.p15) return 1.5;
  return 2;
}

function makeRng(seed){
  let t=seed>>>0;
  return ()=>{ t += 0x6D2B79F5; let x=Math.imul(t^t>>>15,1|t); x^=x+Math.imul(x^x>>>7,61|x); return ((x^x>>>14)>>>0)/4294967296; };
}

const profiles = [
  { id:'active_leader', name:'Активный лидер', activity:0.95, predictionAcc:0.62, exactRate:0.12, lineupSlots:4, collection:['legendary','epic','epic','rare'], risk:'normal' },
  { id:'average', name:'Средний участник', activity:0.65, predictionAcc:0.50, exactRate:0.08, lineupSlots:3, collection:['epic','rare','rare','common'], risk:'normal' },
  { id:'active_newbie', name:'Активный новичок', activity:0.85, predictionAcc:0.48, exactRate:0.07, lineupSlots:3, collection:['rare','common','common','common'], risk:'normal' },
  { id:'inactive_newbie', name:'Неактивный новичок', activity:0.20, predictionAcc:0.45, exactRate:0.05, lineupSlots:2, collection:['common','common','common','common'], risk:'normal' },
  { id:'returning', name:'Вернувшийся участник', activity:0.55, predictionAcc:0.50, exactRate:0.08, lineupSlots:3, collection:['rare','rare','common','common'], risk:'normal', returnsOnDay:31 },
  { id:'mostly_common', name:'Участник с обычными карточками', activity:0.75, predictionAcc:0.52, exactRate:0.08, lineupSlots:4, collection:['common','common','common','common'], risk:'normal' },
  { id:'strong_collection', name:'Участник с сильной коллекцией', activity:0.75, predictionAcc:0.52, exactRate:0.08, lineupSlots:4, collection:['legendary','legendary','epic','epic'], risk:'normal' },
  { id:'sandbagger', name:'Попытка намеренного отставания', activity:0.70, predictionAcc:0.52, exactRate:0.08, lineupSlots:4, collection:['rare','rare','common','common'], risk:'sandbagger' },
];

const scenarios = {
  A: { name:'A — консервативный', catchupMultMax:2.0, catchupScale:'owner_preliminary', catchupDistance:true, distanceScale:[{maxGap:15,extra:0},{maxGap:30,extra:1},{maxGap:50,extra:2},{maxGap:Infinity,extra:3}], predictionPerActiveDay:3, lineupUseRate:0.85, pointsInflationGuard:'strict' },
  B: { name:'B — сбалансированный (рекомендация)', catchupMultMax:2.0, catchupScale:'owner_preliminary', catchupDistance:true, distanceScale:[{maxGap:15,extra:0},{maxGap:30,extra:1},{maxGap:50,extra:2},{maxGap:Infinity,extra:3}], predictionPerActiveDay:4, lineupUseRate:0.95, pointsInflationGuard:'normal' },
  C: { name:'C — ускоренное сокращение отставания', catchupMultMax:2.0, catchupScale:'aggressive_within_max', catchupDistance:true, distanceScale:[{maxGap:10,extra:0},{maxGap:20,extra:1},{maxGap:35,extra:2},{maxGap:Infinity,extra:3}], predictionPerActiveDay:5, lineupUseRate:1.0, pointsInflationGuard:'relaxed' },
};

function catchupMultiplier(gapPct, scenarioKey){
  // gapPct = (leadersAvg - user) / leadersAvg * 100
  if (gapPct <= 0) return 1.0;
  if (scenarioKey === 'C') {
    if (gapPct <= 10) return 1.0;
    if (gapPct <= 25) return 1.15;
    if (gapPct <= 40) return 1.35;
    if (gapPct <= 55) return 1.60;
    if (gapPct <= 75) return 1.80;
    return 2.0;
  }
  // A/B owner preliminary
  if (gapPct <= 15) return 1.0;
  if (gapPct <= 30) return 1.10;
  if (gapPct <= 45) return 1.25;
  if (gapPct <= 60) return 1.50;
  if (gapPct <= 80) return 1.75;
  return 2.0;
}

function distanceExtraDice(gapCells, scenarioKey){
  const scale = scenarios[scenarioKey].distanceScale;
  for(const band of scale){ if (gapCells <= band.maxGap) return band.extra; }
  return 3;
}

function avgTop3(arr){
  const s=[...arr].sort((a,b)=>b-a).slice(0,3);
  return s.reduce((a,b)=>a+b,0)/s.length;
}

function simulate(scenarioKey, withCatchup){
  const sc=scenarios[scenarioKey];
  const rng = makeRng(42 + scenarioKey.charCodeAt(0) + (withCatchup?100:0));
  const state = profiles.map(p=>({
    ...p,
    points:0,
    oldPoints:0,
    cells:0,
    oldCells:0,
    diceBank:0,
    compensationDiceEarned:0,
    compensationDiceUsed:0,
    predictionPoints:0,
    cardPoints:0,
    exactPoints:0,
    daysActive:0,
    daysCounted:0,
    history:[],
    sandbagHold:false,
  }));
  // give leaders a small starting lead to model existing season; newbies start lower
  for(const s of state){
    if(s.id==='active_leader'){ s.points=1200; s.cells=120; }
    if(s.id==='average'){ s.points=700; s.cells=75; }
    if(s.id==='active_newbie'){ s.points=0; s.cells=0; }
    if(s.id==='inactive_newbie'){ s.points=0; s.cells=0; }
    if(s.id==='returning'){ s.points=350; s.cells=40; }
    if(s.id==='mostly_common'){ s.points=650; s.cells=70; }
    if(s.id==='strong_collection'){ s.points=800; s.cells=85; }
    if(s.id==='sandbagger'){ s.points=600; s.cells=65; }
    s.oldPoints=s.points; s.oldCells=s.cells;
  }

  function isActiveDay(p, day){
    if(p.id==='returning' && day < p.returnsOnDay) return false;
    // sandbagger tries to skip some days to stay behind then spike
    if(p.risk==='sandbagger' && withCatchup){
      // malicious pattern: active but intentionally doesn't claim/use some actions every 3rd day? (modeled)
      // also tries to hoard by skipping lineup on some days; still "active" by login but less actions
    }
    return rng() < p.activity;
  }

  for(let day=1; day<=90; day++){
    // snapshot for catch-up (based on start-of-day points/cells)
    const pointsArr = state.map(s=>s.points);
    const cellsArr = state.map(s=>s.cells);
    const leadersPts = avgTop3(pointsArr);
    const leadersCells = avgTop3(cellsArr);

    for(const p of state){
      const active = isActiveDay(p, day);
      if(!active) { p.history.push({day,active:false}); continue; }
      p.daysActive++;
      let dayPredPoints=0, dayCardPoints=0, dayExact=0;

      // predictions
      const maxP = Math.max(1, Math.round(sc.predictionPerActiveDay * (p.activity>=0.8?1:0.8)));
      const preds = Math.min(ASSUMPTIONS.maxPredictionsPerDay, maxP);
      let correct=0, exact=0;
      for(let i=0;i<preds;i++){
        if(rng() < p.predictionAcc){ correct++; dayPredPoints += ASSUMPTIONS.predictionCorrectPoints; if(rng() < (p.exactRate/p.predictionAcc)) { exact++; dayExact += (ASSUMPTIONS.exactScoreIsAdditional?ASSUMPTIONS.exactScorePoints: (ASSUMPTIONS.exactScorePoints-ASSUMPTIONS.predictionCorrectPoints)); } }
      }
      // in our assumption exactScorePoints is total for exact; adjust: correct already added 10, exact adds +10 more = 20 total
      // but above double-counted; fix simpler:
      // recompute cleanly
      dayPredPoints = 0; dayExact = 0;
      for(let i=0;i<preds;i++){
        const isCorrect = rng() < p.predictionAcc;
        const isExact = isCorrect && (rng() < (p.exactRate / Math.max(p.predictionAcc,0.001)));
        if(isExact){ dayExact += ASSUMPTIONS.exactScorePoints; }
        else if(isCorrect){ dayPredPoints += ASSUMPTIONS.predictionCorrectPoints; }
      }

      // lineup/cards
      const slots = Math.min(p.lineupSlots, ASSUMPTIONS.lineupSlots);
      const useSlots = (p.risk==='sandbagger' && withCatchup && day%4===0) ? Math.max(0, slots-2) : slots; // malicious: sometimes under-uses lineup
      const posCycle = ['GK','DEF','MID','FWD'];
      for(let i=0;i<useSlots;i++){
        const rarity = p.collection[i] || 'common';
        const base = ASSUMPTIONS.newCardCosts[rarity];
        const pos = posCycle[i] || 'MID';
        const mult = drawMult(pos, rng);
        if(mult>0) dayCardPoints += base * mult;
      }

      // catch-up multiplier
      let catchMult = 1.0;
      if(withCatchup){
        const gapPct = leadersPts>0 ? ((leadersPts - p.points) / leadersPts * 100) : 0;
        catchMult = catchupMultiplier(gapPct, scenarioKey);
        if(p.risk==='sandbagger'){
          // anti-abuse assumption: multiplier applies only to processed events of active day; cannot hoard.
          // sandbagger gets multiplier but cannot "bank" unprocessed old matches in this model.
        }
      }

      const dayPointsTotal = Math.round((dayPredPoints + dayExact + dayCardPoints) * catchMult);
      p.points += dayPointsTotal;
      p.predictionPoints += Math.round((dayPredPoints+dayExact) * catchMult);
      p.cardPoints += Math.round(dayCardPoints * catchMult);

      // movement (simplified)
      // base movement: 1 cell per active day + small bonus from points earned today (model assumption)
      let cellsGained = 1;
      // prediction success gives tiny movement effect in some systems; model as assumption:
      const pointsForMove = (dayPredPoints+dayExact+dayCardPoints);
      if(pointsForMove >= 60) cellsGained += 2; else if(pointsForMove >= 30) cellsGained += 1;

      // distance catch-up dice (model): extra dice can add 1-6 cells each, average 3.5. Only for active day.
      let extraDice = 0;
      if(withCatchup && sc.catchupDistance){
        const gapCells = leadersCells - p.cells;
        extraDice = distanceExtraDice(gapCells, scenarioKey);
        // anti-abuse: require real activity (predictions or lineup used)
        const hadActivity = (preds>0) || (useSlots>0);
        if(!hadActivity) extraDice = 0;
        // cap accumulation: can hold at most 6 compensation dice (model recommendation)
        const bankCap = 6;
        const canAdd = Math.max(0, bankCap - p.diceBank);
        const actuallyAdded = Math.min(extraDice, canAdd);
        p.compensationDiceEarned += actuallyAdded;
        p.diceBank += actuallyAdded;
      }
      // use dice (including compensation) during active day
      let diceCells = 0;
      const diceToUse = 1 + Math.min(p.diceBank, (withCatchup?extraDice:0)); // use base + newly granted (simplified)
      // Actually consume from bank
      let consume = Math.min(p.diceBank, withCatchup ? extraDice : 0);
      // simulate dice rolls
      for(let d=0; d<1+consume; d++){ diceCells += 1 + Math.floor(rng()*6); }
      p.diceBank -= consume;
      p.compensationDiceUsed += consume;

      p.cells += cellsGained + diceCells;
      p.daysCounted++;
      p.history.push({day,active:true,dayPointsTotal,catchMult,extraDice,points:p.points,cells:p.cells});
    }
  }

  function snapshot(day){
    const rows = state.map(p=>{
      const h = p.history.filter(x=>x.day<=day && typeof x.points==='number');
      const last = h.length? h[h.length-1] : {points:p.id==='active_leader'?1200:p.id==='average'?700:p.id==='active_newbie'?0:p.id==='inactive_newbie'?0:p.id==='returning'?350:p.id==='mostly_common'?650:p.id==='strong_collection'?800:600, cells:p.id==='active_leader'?120:p.id==='average'?75:p.id==='active_newbie'?0:p.id==='inactive_newbie'?0:p.id==='returning'?40:p.id==='mostly_common'?70:p.id==='strong_collection'?85:65};
      return {id:p.id,name:p.name,points:last.points,cells:last.cells,daysActive:p.history.filter(x=>x.day<=day && x.active).length};
    });
    const leaderPts = avgTop3(rows.map(r=>r.points));
    const leaderCells = avgTop3(rows.map(r=>r.cells));
    return rows.map(r=>({
      ...r,
      gapPts: +(leaderPts-r.points).toFixed(1),
      gapPct: leaderPts>0? +((leaderPts-r.points)/leaderPts*100).toFixed(2):0,
      gapCells: +(leaderCells-r.cells).toFixed(1),
      catchMultWouldBe: catchupMultiplier(leaderPts>0?((leaderPts-r.points)/leaderPts*100):0, scenarioKey)
    })).sort((a,b)=>b.points-a.points);
  }

  return {
    scenario: scenarioKey,
    scenarioName: sc.name,
    withCatchup,
    snapshots:{ day30:snapshot(30), day60:snapshot(60), day90:snapshot(90) },
    totals: state.map(p=>({id:p.id,name:p.name,points:p.points,cells:p.cells,cardPoints:p.cardPoints,predictionPoints:p.predictionPoints,daysActive:p.daysActive,compDiceEarned:p.compensationDiceEarned,compDiceUsed:p.compensationDiceUsed}))
  };
}

const results = [];
for(const sc of ['A','B','C']){
  for(const wc of [false,true]){
    results.push(simulate(sc,wc));
  }
}

// summary comparison
function findRow(res, day, id){ return res.snapshots[day].find(r=>r.id===id); }
const summary=[];
for(const sc of ['A','B','C']){
  const off=results.find(r=>r.scenario===sc && !r.withCatchup);
  const on=results.find(r=>r.scenario===sc && r.withCatchup);
  for(const day of ['day30','day60','day90']){
    const leaderOff=findRow(off,day,'active_leader');
    const avgOff=findRow(off,day,'average');
    const newbieOff=findRow(off,day,'active_newbie');
    const inactiveOff=findRow(off,day,'inactive_newbie');
    const leaderOn=findRow(on,day,'active_leader');
    const avgOn=findRow(on,day,'average');
    const newbieOn=findRow(on,day,'active_newbie');
    const inactiveOn=findRow(on,day,'inactive_newbie');
    summary.push({scenario:sc, day, mode:'without', leaderPts:leaderOff.points, avgGapPct:avgOff.gapPct, newbieGapPct:newbieOff.gapPct, inactiveGapPct:inactiveOff.gapPct, avgGapCells:avgOff.gapCells, newbieGapCells:newbieOff.gapCells});
    summary.push({scenario:sc, day, mode:'with', leaderPts:leaderOn.points, avgGapPct:avgOn.gapPct, newbieGapPct:newbieOn.gapPct, inactiveGapPct:inactiveOn.gapPct, avgGapCells:avgOn.gapCells, newbieGapCells:newbieOn.gapCells});
  }
}

const out = { generatedAt:new Date().toISOString(), assumptions:ASSUMPTIONS, perfDistributions:PERF, scenarios, profiles:profiles.map(({name,id,activity,predictionAcc,exactRate,lineupSlots,collection,risk,returnsOnDay})=>({id,name,activity,predictionAcc,exactRate,lineupSlots,collection,risk,returnsOnDay})), summary, results };
fs.writeFileSync(path.join(outDir,'economy_simulation.json'), JSON.stringify(out,null,2));
console.log('ok');
console.log(JSON.stringify(summary.filter(s=>s.day==='day90'), null, 2));
