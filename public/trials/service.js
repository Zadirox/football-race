import { IDS, META, VERSION, TIMINGS, TIERS, DIFFICULTIES, modeConfig } from './config.js';
import {normalizeReview,resultOutcome,sameDisplay,reviewRevision,challengeFingerprint} from './review-data.js';

const loaders={
 grinch:()=>import('./games/grinch.js'), snowman:()=>import('./games/snowman.js'),
 gift:()=>import('./chaos/claw.js'), fan:()=>import('./games/fan.js'),
 passenger:()=>import('./chaos/warehouse.js'), magic:()=>import('./games/magic.js'),
 chimneySanta:()=>import('./games/chimneySanta.js'), manholeUltra:()=>import('./games/manholeUltra.js'),
};
export const hasTrial=id=>Object.hasOwn(loaders,id);
export const loadGame=async id=>{if(!hasTrial(id))throw Error('Неизвестное испытание');return (await loaders[id]()).default;};
export const clone=x=>x==null?x:JSON.parse(JSON.stringify(x));
export function seeded(seed){
 let x=2166136261;
 for(const c of String(seed)){x=Math.imul(x^c.codePointAt(0),16777619)>>>0;}
 return ()=>{x=(x+0x6d2b79f5)|0;let t=Math.imul(x^(x>>>15),1|x);
 t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
}
export function localClock(){
 const epoch=Date.now(), start=globalThis.performance?.now?.()??0;
 return ()=>Math.floor(epoch+(globalThis.performance?.now?.()??Date.now()-epoch)-start);
}
export function progressView(state){
 const solved=IDS.filter(id=>state.entries[id]?.won||state.entries[id]?.legacyCredit).length;
 return {solved,total:8,tier:TIERS.filter(x=>x.n<=solved).at(-1)?.label??null,complete:solved===8};
}
const footballTaskRevision='stars-v52'
const hasFootballRevision=id=>id==='fan'||id==='manholeUltra'
export const trialTaskRevision=id=>id==='gift'?'claw-hard-v66':id==='passenger'?'warehouse-v65':hasFootballRevision(id)?footballTaskRevision:undefined
const priorVersions=new Set(['eight-trials/2.0.0','eight-trials/2.1.0'])
function preserveReplacedTrials(state){
 for(const id of ['gift','passenger']){
  const e=state.entries?.[id];if(!e)continue
  if(e.won&&e.last?.demoForced!==true){
   e.legacyCredit=true
   e.legacyCreditVerified=!!(e.last?.won&&(e.last.attemptId&&Number.isFinite(e.last.completedAt)||e.last.transferred===true))
  }
  e.archivedTrial={revision:id==='gift'?'code-v5':'express-v5',won:e.won===true,attempt:e.attempt??null,last:e.last??null,cooldownUntil:e.cooldownUntil??0}
  e.won=false;e.attempt=null;e.last=null;e.cooldownUntil=0;delete e.recentTasks
 }
 return state
}
function removeIncompatibleAttempts(state){
 let changed=false
 const gift=state.entries?.gift
 // The old layout has no layer/support graph. Void only that interrupted
 // run; keep genuine completed wins, four-hour waits and readable reviews.
 if(gift?.attempt&&gift.attempt.taskRevision!==trialTaskRevision('gift')){
  gift.attempt=null;delete gift.recentTasks;changed=true
 }
 for(const id of ['fan','manholeUltra']){
  const entry=state.entries?.[id]
  // Offline updates may reuse the same origin. Keeping an old generated
  // question can reference someone with no current portrait or usable ID.
  if(entry?.attempt&&entry.attempt.taskRevision!==footballTaskRevision){entry.attempt=null;changed=true}
 }
 return changed
}
const blank=()=>({version:VERSION,entries:{},clockFloor:0,practice:false,sequence:0,events:[]});
function migratePrev(p){
 const n=blank()
 n.clockFloor=Number.isFinite(p.clockFloor)?p.clockFloor:0
 for(const id of IDS){
  const e=p.entries?.[id];if(!e?.found)continue
  const completedAt=e.last?.completedAt,expires=Number(e.cooldownUntil)
  const until=Number.isFinite(completedAt)&&Number.isFinite(expires)?Math.max(0,Math.min(expires,completedAt+TIMINGS.cooldown)):0
  // Active v2.0 has an older difficulty snapshot; void rather than deduct another attempt.
  n.entries[id]={found:true,won:e.won===true,cooldownUntil:e.won?0:until,attempt:null,last:e.last??null}
 }
 return n
}
const uuid=()=>globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2);
export function createDemoService(options={}){
 // This adapter is never authoritative. Production binds a server transport instead.
 let storage=options.storage;
 if(storage===undefined)try{storage=globalThis.localStorage}catch{}
 const key=options.key??'footballrace:eight-trials:lab:v2';
 const clock=options.clock??localClock();
 const loader=options.loader??loadGame;
 const notify=options.onEvent??(()=>{});
 const ready=new WeakSet();
 const lab=options.lab===true;
 let cache=blank(), storeFailed=false;
 function read(){
  if(!storeFailed)try{
   const raw=storage?.getItem(key);
   if(raw){
    const p=JSON.parse(raw)
    if(p?.version===VERSION&&p.entries&&typeof p.entries==='object'){
     cache=p
     if(removeIncompatibleAttempts(cache))storage?.setItem(key,JSON.stringify(cache))
    }
    else if(priorVersions.has(p?.version)&&p.entries&&typeof p.entries==='object'){
     cache=preserveReplacedTrials(p.version==='eight-trials/2.0.0'?migratePrev(p):{...p,version:VERSION})
     removeIncompatibleAttempts(cache);storage?.setItem(key,JSON.stringify(cache))
    }
   }
  }catch{storeFailed=true;}
  return cache;
 }
 function now(s=cache){return Math.max(clock(),s.clockFloor||0);}
 function save(s){s.clockFloor=now(s);cache=s;if(!storeFailed)try{storage?.setItem(key,JSON.stringify(s));}catch{storeFailed=true;}return s;}
 function assert(id){if(!hasTrial(id))throw Error('Неизвестное испытание');}
 function entry(s,id){return s.entries[id]??(s.entries[id]={found:false,won:false,cooldownUntil:0,attempt:null,last:null});}
 function emit(s,type,detail){
  const ev={...detail,type,id:++s.sequence,at:now(s),demo:true};s.events.push(ev);
  if(s.events.length>80)s.events.splice(0,s.events.length-80);
  return ev;
 }
 function publish(events){for(const ev of events)try{notify(clone(ev));}catch(e){globalThis.console?.warn?.('Eight Trials subscriber:',e);}}
 function compactLast(r){
  if(!r)return {last:null,hasReview:false};
  const {review,...last}=r;
  return {last:clone(last),hasReview:review?.version===1&&review.attemptId===r.attemptId};
 }
 function status(id,s=read()){
  assert(id);const e=s.entries[id], t=now(s);
  if(!e?.found)return {state:'unseen'};
  if(e.won)return {state:'revealed',...compactLast(e.last)};
  if(e.attempt)return {state:'active',attemptId:e.attempt.id,startAt:e.attempt.startAt,hasStarted:t>=e.attempt.startAt};
  if(e.cooldownUntil>t&&!s.practice)return {state:'cooldown',cooldownUntil:e.cooldownUntil,...compactLast(e.last)};
  return {state:'available',...compactLast(e.last)};
 }
 function snapshot(){
  const s=read();
  const christmasEligible=IDS.every(id=>{const e=s.entries[id],r=e?.last;return e?.legacyCreditVerified===true||e?.won===true&&r?.won===true&&r.demoForced!==true&&(!!r.attemptId&&Number.isFinite(r.completedAt)||r.transferred===true||r.reason==='Перенесено из тестового сохранения.')});
  return {serverTime:now(s),progress:progressView(s),christmasEligible,practice:s.practice,storageAvailable:!!storage&&!storeFailed,collection:IDS.map((id,i)=>({slot:i+1,...status(id,s),...(s.entries[id]?.found?{id,title:META[id].title,legacyCredit:s.entries[id].legacyCredit===true}:{})}))};
 }
 function discover(id){
  assert(id);const s=read(), e=entry(s,id);
  if(e.found)return status(id,s);
  e.found=true;const ev=emit(s,'trialDiscovered',{trialId:id});save(s);publish([ev]);return status(id,s);
 }
 function finalize(s,id,e,a,f,reference=now(s),game){
  if(e.attempt?.id!==a.id)return e.last;
  const prior=progressView(s);
  const completedAt=f.at==null?reference:Math.max(a.startAt,Math.min(reference,a.startAt+f.at));
  const result={won:!!f.won,score:String(f.score??'—'),reason:String(f.reason??''),completedAt,attemptId:a.id,seed:a.seed,mode:a.mode,demoForced:!!f.demoForced};
  if(!f.demoForced&&a.reviewRevision===reviewRevision&&typeof game?.review==='function'){
   const taskRevision=a.taskRevision??a.version;
   const outcome=resultOutcome(f,a.game);
   try{
    const draft=game.review(clone(a.game),{status:outcome,outcome,attemptId:a.id,taskRevision,result:clone(result)});
    const review=normalizeReview(id,draft,{attemptId:a.id,taskRevision,outcome});
    if(review)result.review=review;
   }catch{/* A review serializer failure must not discard the genuine finished result. */}
  }
  const events=[];
  if(result.won)e.won=true;
  else if(!a.practice)e.cooldownUntil=completedAt+TIMINGS.cooldown;
  const progress=progressView(s);
  const tier=TIERS.find(x=>x.n===progress.solved&&progress.solved>prior.solved);
  if(tier)result.tier=tier.label;
  result.progress=progress.solved;
  if(a.sawBoard&&a.fingerprint&&!f.demoForced){
   const recent=Array.isArray(e.recentTasks)?e.recentTasks:[];
   e.recentTasks=[a.fingerprint,...recent.filter(x=>x!==a.fingerprint)].slice(0,6);
  }
  e.last=result;e.attempt=null;
  events.push(emit(s,'trialCompleted',{trialId:id,attemptId:a.id,won:result.won,solved:progress.solved}));
  if(result.won&&!prior.complete&&progress.solved>prior.solved){
   events.push(emit(s,'secretRevealed',{trialId:id,attemptId:a.id,solved:progress.solved}));
   if(tier)events.push(emit(s,'achievementTierReached',{tier:tier.label,solved:progress.solved}));
   if(progress.complete)events.push(emit(s,'cosmeticRewardEligible',{solved:8,eligibilityOnly:true}));
  }
  save(s);publish(events);return result;
 }
 async function prepare(id){assert(id);const game=await loader(id);const ticket={id,game};ready.add(ticket);return ticket;}
 async function start(id,{seed,mode='standard',readyTicket,beforeStart}={}){
  assert(id);
  const resumed=read().entries[id]?.attempt;
  if(resumed)return {attempt:clone(resumed),resumed:true};
  if(!readyTicket||readyTicket.id!==id||!ready.has(readyTicket))throw Error('Игровая площадка ещё не готова.');
  const game=readyTicket.game;
  let s=read(), e=entry(s,id);
  if(!e.found||e.won||(!s.practice&&e.cooldownUntil>now(s)))throw Error('Испытание пока недоступно.');
  if(e.attempt)return {attempt:clone(e.attempt),resumed:true};
  if(!Object.hasOwn(DIFFICULTIES,mode))mode='standard';
  if(!lab)mode='standard';
  const base=(lab&&seed!=null&&String(seed).trim()!=='')?String(seed).trim().slice(0,100):uuid();
  const cfg=modeConfig(mode,id);
  let gameState,taskSeed=base,fingerprint;
  const recent=new Set(Array.isArray(e.recentTasks)?e.recentTasks:[]);
  for(let roll=0;roll<4;roll++){
   taskSeed=roll?base+':alternate-'+roll:base;
   gameState=game.start(seeded(taskSeed+':'+id),cfg);
   fingerprint=challengeFingerprint(id,gameState);
   if(!fingerprint||!recent.has(fingerprint))break;
  }
  // The host can prepare resources for this exact deck before the clock exists.
  // Never hand the callback the mutable game that will be stored.
  if(beforeStart){
   if(await beforeStart(clone(gameState))===false)return {attempt:null,canceled:true};
   s=read();e=entry(s,id);
   if(e.attempt)return {attempt:clone(e.attempt),resumed:true};
   if(!e.found||e.won||(!s.practice&&e.cooldownUntil>now(s)))throw Error('Испытание пока недоступно.');
  }
  if(!ready.delete(readyTicket))throw Error('Игровая площадка ещё не готова.');
  const t=now(s);
  const a={id:uuid(),trialId:id,seed:taskSeed,fingerprint,mode,version:VERSION,reviewRevision,...(trialTaskRevision(id)?{taskRevision:trialTaskRevision(id)}:{}),startedAt:t,startAt:t+TIMINGS.countdown,practice:s.practice,game:gameState};
  e.attempt=a;
  const ev=emit(s,'trialStarted',{trialId:id,attemptId:a.id});
  save(s);publish([ev]);return {attempt:clone(a),resumed:false};
 }
 function advance(id,game,action={type:'tick'},expectedId){
  assert(id);const s=read(), e=s.entries[id], a=e?.attempt;
  if(!a||expectedId&&a.id!==expectedId)return {changed:false,attempt:null,result:clone(a?null:e?.last)};
  const t=now(s), elapsed=t-a.startAt;
  if(elapsed<0)return {changed:false,attempt:clone(a),result:null};
  const cfg=modeConfig(a.mode,id);
  let changed=game.step(a.game,{type:'tick'},elapsed,cfg)===true;
  if(action.type!=='tick'&&!a.game.result)changed=game.step(a.game,action,elapsed,cfg)===true||changed;
  if(!a.game.result&&elapsed>=TIMINGS.maxGame)a.game.result={won:false,reason:'Время попытки вышло.',score:'Время вышло',at:TIMINGS.maxGame};
  if(a.game.result){
   const f=a.game.result,result=clone(finalize(s,id,e,a,f,t,game));
   const showOutro=f.won&&(id==='gift'||id==='chimneySanta');
   return {changed:true,attempt:null,result,...(showOutro||lab&&options.testTerminal===true?{terminal:clone(a.game)}:{})};
  }
  if(changed)save(s);
  return {changed,attempt:changed?clone(a):null,result:null,active:true};
 }
 function present(id,game,attemptId,painted){
  assert(id);
  if(!attemptId)return false;
  const s=read(),a=s.entries[id]?.attempt;
  if(!a||a.id!==attemptId||a.game?.result||now(s)<a.startAt||painted&&!sameDisplay(a.game,painted))return false;
  try{
   const changed=game.present?.(a.game)===true, first=a.sawBoard!==true;
   if(!changed&&!first)return false;
   a.sawBoard=true;save(s);return true;
  }catch{return false;}
 }
 async function reconcile(id){const a=read().entries[id]?.attempt;if(!a)return null;return advance(id,await loader(id),{type:'tick'},a.id);}
 async function reconcileAll(skip=null){
  const before=read();
  for(const id of IDS)if(id!==skip&&before.entries[id]?.attempt)await reconcile(id);
  return snapshot();
 }
 function recordDemoFault(id,expectedId,kind){
  if(!['renderer','simulation','presentation'].includes(kind))return false;
  const s=read(), e=s.entries[id], a=e?.attempt;
  if(!a||a.id!==expectedId)return false;
  e.attempt=null;
  const ev=emit(s,'trialTechnicalError',{trialId:id,attemptId:a.id,kind});
  save(s);publish([ev]);return true;
 }
 function exportProgress(){
  const s=read(),t=now(s)
  return {version:1,completedTrialIds:IDS.filter(id=>s.entries[id]?.won||s.entries[id]?.legacyCredit),...(['gift','passenger'].some(id=>s.entries[id]?.won||s.entries[id]?.legacyCredit)?{legacyCreditedTrialIds:IDS.filter(id=>s.entries[id]?.legacyCredit&&!s.entries[id]?.won)}:{}),cooldowns:Object.fromEntries(IDS.flatMap(id=>{
   const n=s.entries[id]?.cooldownUntil??0;return n>t&&!s.entries[id]?.won?[[id,n]]:[]
  }))}
 }
 function importProgress(p){
  if(!p||p.version!==1||!Array.isArray(p.completedTrialIds)||typeof p.cooldowns!=='object'||!p.cooldowns)return false
  const s=read(),t=now(s)
  for(const id of IDS){
   const until=Number(p.cooldowns[id]);const won=p.completedTrialIds.includes(id)
   if(!won&&(!Number.isFinite(until)||until<=t))continue
   const e=entry(s,id);e.found=true
   if(won&&['gift','passenger'].includes(id)&&(!Array.isArray(p.legacyCreditedTrialIds)||p.legacyCreditedTrialIds.includes(id))){e.legacyCredit=true;e.legacyCreditVerified=true;continue}
   if(won&&!e.won&&!e.attempt){e.won=true;e.cooldownUntil=0;e.last={won:true,score:'Зачтено',reason:'Перенесено из тестового сохранения.',transferred:true,progress:0}}
   else if(!e.won&&!e.attempt&&Number.isFinite(until))e.cooldownUntil=Math.max(e.cooldownUntil,Math.min(t+TIMINGS.cooldown,until))
  }
  save(s);return true
 }
 function getAttempt(id){assert(id);return clone(read().entries[id]?.attempt);}
 function getLast(id){assert(id);const e=read().entries[id];return clone(e?.attempt?null:e?.last);}
 function labMutation(command,data){
  if(!lab)throw Error('Отладка недоступна.');
  let s=read();const t=now(s);
  if(command==='practice'){s.practice=!!data;save(s);return snapshot();}
  if(command==='reset'){cache=blank();save(cache);return snapshot();}
  if(command==='discoverAll'){for(const id of IDS)discover(id);return snapshot();}
  if(command==='cooldown'){
   assert(data);const e=entry(s,data);if(e.attempt||e.won)throw Error('Для этой записи нельзя включить имитацию.');
   e.found=true;e.cooldownUntil=t+TIMINGS.cooldown;s.practice=false;save(s);return snapshot();
  }
  if(command==='expireCooldown'){for(const e of Object.values(s.entries))e.cooldownUntil=0;save(s);return snapshot();}
  if(command==='force'){
   const {id,won}=data;assert(id);const e=entry(s,id);e.found=true;
   if(e.won)return clone(e.last);
   if(!e.attempt)e.attempt={id:uuid(),startAt:t,seed:'lab-result',mode:'standard',practice:s.practice};
   return clone(finalize(s,id,e,e.attempt,{won,score:'Отладочный результат',reason:won?'Имитация победы в лаборатории.':'Имитация поражения в лаборатории.',demoForced:true},t));
  }
  if(command==='tier'){
   const n=Number(data);
   if(![0,2,4,6,8].includes(n))throw Error('Недопустимый этап.');
   s=blank();save(s);
   for(const id of IDS.slice(0,n))labMutation('force',{id,won:true});
   return snapshot();
  }
  throw Error('Неизвестная команда лаборатории.');
 }
 return Object.freeze({now,status,snapshot,discover,prepare,start,advance,present,recordDemoFault,reconcile,reconcileAll,exportProgress,importProgress,getAttempt,getLast,...(lab?{labMutation}:{})});
}
export function durationLabel(ms){
 const s=Math.max(0,Math.ceil(ms/1000)), pad=n=>String(n).padStart(2,'0');
 return s>=3600?pad(Math.floor(s/3600))+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60):pad(Math.floor(s/60))+':'+pad(s%60);
}
