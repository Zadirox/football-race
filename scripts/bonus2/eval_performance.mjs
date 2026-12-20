import fs from 'fs';
import path from 'path';

const root = 'E:/topprojects/FootballRace-Handoff/final-review/_transfer_04_6_1_06/_work_f431/audit_bonus_2_0';
const dir = path.join(root, 'data/bonus2/cache');
function walk(d){ let out=[]; for(const e of fs.readdirSync(d,{withFileTypes:true})){ const full=path.join(d,e.name); if(e.isDirectory()) out=out.concat(walk(full)); else out.push(full); } return out; }
const files = walk(dir).filter(f => f.includes('GameLineups') && f.endsWith('.json'));

function num(v){ if(v===null||v===undefined||v==='') return null; const n=Number(v); return Number.isFinite(n)?n:null; }
function get(s, key){ return num(s?.[key]); }
const posMap={Goalkeeper:'GK',Defender:'DEF','Centre back':'DEF',Fullback:'DEF',Wingback:'DEF',Midfielder:'MID','Defensive midfielder':'MID','Central midfielder':'MID','Attacking midfielder':'MID',Forward:'FWD',Striker:'FWD',Winger:'FWD','Centre forward':'FWD'};

function cleanSheetProxy(s, minutes){
  const min = minutes ?? get(s,'minutesPlayed');
  const gc = get(s,'goalsConceded');
  if (min==null || gc==null) return null;
  return (min>=60 && gc===0);
}

// Criteria definitions (RECOMMENDATION - not agreed)
const criteria = {
  GK: {
    x1: [
      {id:'GK_x1_rating', label:'Рейтинг >= 5.9', field:'rating', threshold:'>= 5.9', logic:'OR', test:(s,m)=>{const v=get(s,'rating'); return v==null?null:v>=5.9;} },
      {id:'GK_x1_goals', label:'Голы >= 1', field:'goals', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'goals'); return v==null?null:v>=1;} },
      {id:'GK_x1_assists', label:'Голевые передачи >= 1', field:'assists', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'assists'); return v==null?null:v>=1;} },
      {id:'GK_x1_saves', label:'Сейвы >= 3', field:'saves', threshold:'>= 3', logic:'OR', test:(s,m)=>{const v=get(s,'saves'); return v==null?null:v>=3;} },
    ],
    x1_5: [
      {id:'GK_x15_saves5', label:'Сейвы >= 5', field:'saves', threshold:'>= 5', logic:'OR', test:(s,m)=>{const v=get(s,'saves'); return v==null?null:v>=5;} },
      {id:'GK_x15_saves3_rating75', label:'Сейвы >= 3 И рейтинг >= 7.5', field:'saves, rating', threshold:'saves >= 3 AND rating >= 7.5', logic:'OR (внутри AND)', test:(s,m)=>{const sv=get(s,'saves'), rt=get(s,'rating'); if(sv==null||rt==null) return null; return sv>=3 && rt>=7.5;} },
      {id:'GK_x15_pensaved', label:'Отражённый пенальти >= 1', field:'penaltiesSaved', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'penaltiesSaved'); return v==null?null:v>=1;} },
      {id:'GK_x15_cs60_rating70', label:'Сухой матч (минуты >= 60 и пропущено = 0) И рейтинг >= 7.0', field:'minutesPlayed, goalsConceded, rating', threshold:'minutesPlayed >= 60 AND goalsConceded == 0 AND rating >= 7.0', logic:'OR (внутри AND)', test:(s,m)=>{const cs=cleanSheetProxy(s,m), rt=get(s,'rating'); if(cs==null||rt==null) return null; return cs===true && rt>=7.0;} },
    ],
    x2: [
      {id:'GK_x2_saves7_rating75', label:'Сейвы >= 7 И рейтинг >= 7.5', field:'saves, rating', threshold:'saves >= 7 AND rating >= 7.5', logic:'OR (внутри AND)', test:(s,m)=>{const sv=get(s,'saves'), rt=get(s,'rating'); if(sv==null||rt==null) return null; return sv>=7 && rt>=7.5;} },
      {id:'GK_x2_pen_saves4', label:'Отражённый пенальти >= 1 И сейвы >= 4', field:'penaltiesSaved, saves', threshold:'penaltiesSaved >= 1 AND saves >= 4', logic:'OR (внутри AND)', test:(s,m)=>{const p=get(s,'penaltiesSaved'), sv=get(s,'saves'); if(p==null||sv==null) return null; return p>=1 && sv>=4;} },
      {id:'GK_x2_cs_saves5_rating78', label:'Сухой матч 60+ мин И сейвы >= 5 И рейтинг >= 7.8', field:'minutesPlayed, goalsConceded, saves, rating', threshold:'minutesPlayed >= 60 AND goalsConceded == 0 AND saves >= 5 AND rating >= 7.8', logic:'OR (внутри AND)', test:(s,m)=>{const cs=cleanSheetProxy(s,m), sv=get(s,'saves'), rt=get(s,'rating'); if(cs==null||sv==null||rt==null) return null; return cs===true && sv>=5 && rt>=7.8;} },
    ]
  },
  DEF: {
    x1: [
      {id:'DEF_x1_rating', label:'Рейтинг >= 5.9', field:'rating', threshold:'>= 5.9', logic:'OR', test:(s,m)=>{const v=get(s,'rating'); return v==null?null:v>=5.9;} },
      {id:'DEF_x1_goals', label:'Голы >= 1', field:'goals', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'goals'); return v==null?null:v>=1;} },
      {id:'DEF_x1_assists', label:'Голевые передачи >= 1', field:'assists', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'assists'); return v==null?null:v>=1;} },
      {id:'DEF_x1_tackles', label:'Успешные отборы >= 2', field:'tacklesWon', threshold:'>= 2', logic:'OR', test:(s,m)=>{const v=get(s,'tacklesWon'); return v==null?null:v>=2;} },
    ],
    x1_5: [
      {id:'DEF_x15_tackles3_int2', label:'Успешные отборы >= 3 И перехваты >= 2', field:'tacklesWon, interceptions', threshold:'tacklesWon >= 3 AND interceptions >= 2', logic:'OR (внутри AND)', test:(s,m)=>{const t=get(s,'tacklesWon'), i=get(s,'interceptions'); if(t==null||i==null) return null; return t>=3 && i>=2;} },
      {id:'DEF_x15_clear6_rating70', label:'Выносы >= 6 И рейтинг >= 7.0', field:'clearances, rating', threshold:'clearances >= 6 AND rating >= 7.0', logic:'OR (внутри AND)', test:(s,m)=>{const c=get(s,'clearances'), r=get(s,'rating'); if(c==null||r==null) return null; return c>=6 && r>=7.0;} },
      {id:'DEF_x15_goalAssist_rating70', label:'(Гол >= 1 ИЛИ передача >= 1) И рейтинг >= 7.0', field:'goals, assists, rating', threshold:'(goals >= 1 OR assists >= 1) AND rating >= 7.0', logic:'OR (внутри AND/OR)', test:(s,m)=>{const g=get(s,'goals'), a=get(s,'assists'), r=get(s,'rating'); if(g==null||a==null||r==null) return null; return (g>=1||a>=1) && r>=7.0;} },
      {id:'DEF_x15_cs_tacklesInt4', label:'Сухой матч 60+ мин И (отборы + перехваты) >= 4', field:'minutesPlayed, goalsConceded, tacklesWon, interceptions', threshold:'minutesPlayed >= 60 AND goalsConceded == 0 AND (tacklesWon + interceptions) >= 4', logic:'OR (внутри AND)', test:(s,m)=>{const cs=cleanSheetProxy(s,m), t=get(s,'tacklesWon'), i=get(s,'interceptions'); if(cs==null||t==null||i==null) return null; return cs===true && (t+i)>=4;} },
      {id:'DEF_x15_keypass2_rating70', label:'Ключевые пасы >= 2 И рейтинг >= 7.0', field:'keyPasses, rating', threshold:'keyPasses >= 2 AND rating >= 7.0', logic:'OR (внутри AND)', test:(s,m)=>{const k=get(s,'keyPasses'), r=get(s,'rating'); if(k==null||r==null) return null; return k>=2 && r>=7.0;} },
    ],
    x2: [
      {id:'DEF_x2_goal_cs', label:'Гол >= 1 И сухой матч 60+ мин', field:'goals, minutesPlayed, goalsConceded', threshold:'goals >= 1 AND minutesPlayed >= 60 AND goalsConceded == 0', logic:'OR (внутри AND)', test:(s,m)=>{const g=get(s,'goals'), cs=cleanSheetProxy(s,m); if(g==null||cs==null) return null; return g>=1 && cs===true;} },
      {id:'DEF_x2_tackles4_int2_rating75', label:'Отборы >= 4 И перехваты >= 2 И рейтинг >= 7.5', field:'tacklesWon, interceptions, rating', threshold:'tacklesWon >= 4 AND interceptions >= 2 AND rating >= 7.5', logic:'OR (внутри AND)', test:(s,m)=>{const t=get(s,'tacklesWon'), i=get(s,'interceptions'), r=get(s,'rating'); if(t==null||i==null||r==null) return null; return t>=4 && i>=2 && r>=7.5;} },
      {id:'DEF_x2_rating80_cs', label:'Рейтинг >= 8.0 И сухой матч 60+ мин', field:'rating, minutesPlayed, goalsConceded', threshold:'rating >= 8.0 AND minutesPlayed >= 60 AND goalsConceded == 0', logic:'OR (внутри AND)', test:(s,m)=>{const r=get(s,'rating'), cs=cleanSheetProxy(s,m); if(r==null||cs==null) return null; return r>=8.0 && cs===true;} },
    ]
  },
  MID: {
    x1: [
      {id:'MID_x1_rating', label:'Рейтинг >= 5.9', field:'rating', threshold:'>= 5.9', logic:'OR', test:(s,m)=>{const v=get(s,'rating'); return v==null?null:v>=5.9;} },
      {id:'MID_x1_goals', label:'Голы >= 1', field:'goals', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'goals'); return v==null?null:v>=1;} },
      {id:'MID_x1_assists', label:'Голевые передачи >= 1', field:'assists', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'assists'); return v==null?null:v>=1;} },
      {id:'MID_x1_tackles', label:'Успешные отборы >= 2', field:'tacklesWon', threshold:'>= 2', logic:'OR', test:(s,m)=>{const v=get(s,'tacklesWon'); return v==null?null:v>=2;} },
    ],
    x1_5: [
      {id:'MID_x15_goalOrAssist_rating72', label:'(Гол >= 1 ИЛИ передача >= 1) И рейтинг >= 7.2', field:'goals, assists, rating', threshold:'(goals >= 1 OR assists >= 1) AND rating >= 7.2', logic:'OR (внутри AND/OR)', test:(s,m)=>{const g=get(s,'goals'), a=get(s,'assists'), r=get(s,'rating'); if(g==null||a==null||r==null) return null; return (g>=1||a>=1) && r>=7.2;} },
      {id:'MID_x15_keypass2_tacklesInt3', label:'Ключевые пасы >= 2 И (отборы + перехваты) >= 3', field:'keyPasses, tacklesWon, interceptions', threshold:'keyPasses >= 2 AND (tacklesWon + interceptions) >= 3', logic:'OR (внутри AND)', test:(s,m)=>{const k=get(s,'keyPasses'), t=get(s,'tacklesWon'), i=get(s,'interceptions'); if(k==null||t==null||i==null) return null; return k>=2 && (t+i)>=3;} },
      {id:'MID_x15_dribbles3_shot1', label:'Успешные дриблинги >= 3 И удары в створ >= 1', field:'dribblesWon, shotsOnTarget', threshold:'dribblesWon >= 3 AND shotsOnTarget >= 1', logic:'OR (внутри AND)', test:(s,m)=>{const d=get(s,'dribblesWon'), sh=get(s,'shotsOnTarget'); if(d==null||sh==null) return null; return d>=3 && sh>=1;} },
      {id:'MID_x15_pass90_keypass2', label:'Точность паса >= 90% (при passesTotal >= 30) И ключевые пасы >= 2', field:'accuratePassesPercent, passesTotal, keyPasses', threshold:'passesTotal >= 30 AND accuratePassesPercent >= 90 AND keyPasses >= 2', logic:'OR (внутри AND)', test:(s,m)=>{const p=get(s,'passesTotal'), ap=get(s,'accuratePassesPercent'), k=get(s,'keyPasses'); if(p==null||ap==null||k==null) return null; return p>=30 && ap>=90 && k>=2;} },
    ],
    x2: [
      {id:'MID_x2_goalPlusAssist2', label:'(Голы + передачи) >= 2', field:'goals, assists', threshold:'(goals + assists) >= 2', logic:'OR', test:(s,m)=>{const g=get(s,'goals'), a=get(s,'assists'); if(g==null||a==null) return null; return (g+a)>=2;} },
      {id:'MID_x2_goal_keypass2_rating78', label:'Гол >= 1 И ключевые пасы >= 2 И рейтинг >= 7.8', field:'goals, keyPasses, rating', threshold:'goals >= 1 AND keyPasses >= 2 AND rating >= 7.8', logic:'OR (внутри AND)', test:(s,m)=>{const g=get(s,'goals'), k=get(s,'keyPasses'), r=get(s,'rating'); if(g==null||k==null||r==null) return null; return g>=1 && k>=2 && r>=7.8;} },
      {id:'MID_x2_rating82_impact', label:'Рейтинг >= 8.2 И (гол >= 1 ИЛИ передача >= 1 ИЛИ отборы >= 3)', field:'rating, goals, assists, tacklesWon', threshold:'rating >= 8.2 AND (goals >= 1 OR assists >= 1 OR tacklesWon >= 3)', logic:'OR (внутри AND/OR)', test:(s,m)=>{const r=get(s,'rating'), g=get(s,'goals'), a=get(s,'assists'), t=get(s,'tacklesWon'); if(r==null||g==null||a==null||t==null) return null; return r>=8.2 && (g>=1||a>=1||t>=3);} },
    ]
  },
  FWD: {
    x1: [
      {id:'FWD_x1_rating', label:'Рейтинг >= 5.9', field:'rating', threshold:'>= 5.9', logic:'OR', test:(s,m)=>{const v=get(s,'rating'); return v==null?null:v>=5.9;} },
      {id:'FWD_x1_goals', label:'Голы >= 1', field:'goals', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'goals'); return v==null?null:v>=1;} },
      {id:'FWD_x1_assists', label:'Голевые передачи >= 1', field:'assists', threshold:'>= 1', logic:'OR', test:(s,m)=>{const v=get(s,'assists'); return v==null?null:v>=1;} },
    ],
    x1_5: [
      {id:'FWD_x15_goal_shots2', label:'Гол >= 1 И удары в створ >= 2', field:'goals, shotsOnTarget', threshold:'goals >= 1 AND shotsOnTarget >= 2', logic:'OR (внутри AND)', test:(s,m)=>{const g=get(s,'goals'), sh=get(s,'shotsOnTarget'); if(g==null||sh==null) return null; return g>=1 && sh>=2;} },
      {id:'FWD_x15_assist_keypass2', label:'Передача >= 1 И ключевые пасы >= 2', field:'assists, keyPasses', threshold:'assists >= 1 AND keyPasses >= 2', logic:'OR (внутри AND)', test:(s,m)=>{const a=get(s,'assists'), k=get(s,'keyPasses'); if(a==null||k==null) return null; return a>=1 && k>=2;} },
      {id:'FWD_x15_goals2', label:'Голы >= 2', field:'goals', threshold:'>= 2', logic:'OR', test:(s,m)=>{const v=get(s,'goals'); return v==null?null:v>=2;} },
      {id:'FWD_x15_dribbles3_goalAssist', label:'Успешные дриблинги >= 3 И (гол >= 1 ИЛИ передача >= 1)', field:'dribblesWon, goals, assists', threshold:'dribblesWon >= 3 AND (goals >= 1 OR assists >= 1)', logic:'OR (внутри AND/OR)', test:(s,m)=>{const d=get(s,'dribblesWon'), g=get(s,'goals'), a=get(s,'assists'); if(d==null||g==null||a==null) return null; return d>=3 && (g>=1||a>=1);} },
    ],
    x2: [
      {id:'FWD_x2_goals2_rating78', label:'Голы >= 2 И рейтинг >= 7.8', field:'goals, rating', threshold:'goals >= 2 AND rating >= 7.8', logic:'OR (внутри AND)', test:(s,m)=>{const g=get(s,'goals'), r=get(s,'rating'); if(g==null||r==null) return null; return g>=2 && r>=7.8;} },
      {id:'FWD_x2_goal_assist_shots2', label:'Гол >= 1 И передача >= 1 И удары в створ >= 2', field:'goals, assists, shotsOnTarget', threshold:'goals >= 1 AND assists >= 1 AND shotsOnTarget >= 2', logic:'OR (внутри AND)', test:(s,m)=>{const g=get(s,'goals'), a=get(s,'assists'), sh=get(s,'shotsOnTarget'); if(g==null||a==null||sh==null) return null; return g>=1 && a>=1 && sh>=2;} },
      {id:'FWD_x2_hattrick', label:'Голы >= 3 (хет-трик)', field:'goals', threshold:'>= 3', logic:'OR', test:(s,m)=>{const v=get(s,'goals'); return v==null?null:v>=3;} },
    ]
  }
};

function evalLevel(tests, s, minutes){
  let anyTrue=false; let anyUnknown=false; const matched=[]; const unknown=[];
  for(const t of tests){
    const r=t.test(s, minutes);
    if (r===true) { anyTrue=true; matched.push(t.id); }
    else if (r===null) { anyUnknown=true; unknown.push(t.id); }
  }
  if (anyTrue) return {achieved:true, unknown:false, matched, unknown};
  if (anyUnknown) return {achieved:null, unknown:true, matched, unknown};
  return {achieved:false, unknown:false, matched, unknown};
}

const result = { meta:{files:files.length, players:0, note:'RECOMMENDATION criteria evaluation on cached LS lineups sample. Not an agreed rule. Missing data != 0; unknown can block finalization.'}, positions:{}, criteria };
const rarityCosts = { old:{common:10,rare:20,epic:30,legend:40}, new:{common:20,rare:30,epic:40,legend:50} };

for (const f of files){
  const j=JSON.parse(fs.readFileSync(f,'utf8'));
  const lineups=j?.data?.data?.lineups||[];
  for (const lu of lineups){
    for (const p of (lu.players||[])){
      const group=posMap[p.position] || null; if(!group) continue;
      const s=p.statistics||p.stat||{};
      const minutes = num(p.minutesPlayed ?? p.playerMinutesPlayed ?? s.minutesPlayed);
      if (minutes !== null && minutes === 0) continue;
      result.meta.players++;
      const R = result.positions[group] ||= {n:0, x0:0,x1:0,x1_5:0,x2:0, unknown:0, avgMultiplierSum:0};
      R.n++;
      const c=criteria[group];
      const x1=evalLevel(c.x1,s,minutes);
      const x15=evalLevel(c.x1_5,s,minutes);
      const x2=evalLevel(c.x2,s,minutes);
      let level='x0'; let mult=0;
      if (x2.achieved===true) { level='x2'; mult=2; }
      else if (x15.achieved===true) { level='x1_5'; mult=1.5; }
      else if (x1.achieved===true) { level='x1'; mult=1; }
      else {
        const anyUnknown = (x1.unknown || x15.unknown || x2.unknown);
        if (anyUnknown) { level='unknown'; mult=null; R.unknown++; }
        else { level='x0'; mult=0; }
      }
      if (mult!==null) { R[level]++; R.avgMultiplierSum += mult; }
    }
  }
}

for (const [pos,R] of Object.entries(result.positions)){
  const decided = R.n - R.unknown;
  R.distributionPct = {
    x0: decided? +(R.x0/decided*100).toFixed(2):0,
    x1: decided? +(R.x1/decided*100).toFixed(2):0,
    x1_5: decided? +(R.x1_5/decided*100).toFixed(2):0,
    x2: decided? +(R.x2/decided*100).toFixed(2):0,
  };
  R.unknownPct = +(R.unknown/R.n*100).toFixed(2);
  R.avgMultiplier = decided? +(R.avgMultiplierSum/decided).toFixed(4):null;
  R.avgPointsByRarity = { old:{}, new:{} };
  for (const rarity of ['common','rare','epic','legend']){
    R.avgPointsByRarity.old[rarity]= decided? +(rarityCosts.old[rarity]*R.avgMultiplier).toFixed(2):null;
    R.avgPointsByRarity.new[rarity]= decided? +(rarityCosts.new[rarity]*R.avgMultiplier).toFixed(2):null;
  }
}

fs.mkdirSync(path.join(root,'data/bonus2/out'),{recursive:true});
fs.writeFileSync(path.join(root,'data/bonus2/out/performance_eval_recommendation.json'), JSON.stringify(result,null,2));
console.log(JSON.stringify({players:result.meta.players, positions:Object.fromEntries(Object.entries(result.positions).map(([k,v])=>[k,{n:v.n,dist:v.distributionPct,unknownPct:v.unknownPct,avgMult:v.avgMultiplier,avgPtsNew:v.avgPointsByRarity.new}]))}, null, 2));
