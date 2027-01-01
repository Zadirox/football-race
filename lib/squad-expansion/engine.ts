/** FootballRace SQUAD EXPANSION: pure server-side domain candidate, no DB writes.
 * Do not trust client card/clock/results. Integrate with server-authoritative metadata.
 * Proposed scoring only, shadow/default off until owner accepts replay calibration. */
export const MAIN = ['GK','DEF','MID','FWD','FLEX'] as const;
export type MainSlot = (typeof MAIN)[number];
export type OutfieldSlot = Exclude<MainSlot,'GK'>;
export type Role = Exclude<MainSlot,'FLEX'>;
export type SquadDraft = {
  main: Record<MainSlot,string|null>;
  bench: [{cardId:string|null,target:MainSlot|null},{cardId:string|null,target:MainSlot|null}];
  primaryOutfield:[OutfieldSlot,OutfieldSlot];
};
export type Card = {instanceId:string;canonicalId:string;role:Role;eligible:boolean;owned:boolean};
export type Snapshot = {draft:SquadDraft; cards:Card[];revision:number;ruleVersion:string};
export type Outcome =
  | {status:'pending'}
  | {status:'not_played'}
  | {status:'played';points:number|null}; // null = not finalized, not zero
export type Policy = {version:string;cap:number;extraBps:number;maxIndividual:number};
export const CANDIDATE_POLICY:Policy={version:'squad-52-shadow-v1',cap:300,extraBps:1000,maxIndividual:100};
const OUT:readonly OutfieldSlot[]=['DEF','MID','FWD','FLEX'];
const isMain=(s:unknown):s is MainSlot=>MAIN.includes(s as MainSlot);
const isOut=(s:unknown):s is OutfieldSlot=>OUT.includes(s as OutfieldSlot);
const validId=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=200;
const validCardId=(x:unknown):x is string|null=>x===null||validId(x);
const safeInt=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
function obj(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x);}
function ownKeys(x:Record<string,unknown>,keys:string[]){return Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));}
function fail(code:string):never {throw new Error(code);}
export function blankDraft():SquadDraft{return {main:{GK:null,DEF:null,MID:null,FWD:null,FLEX:null},bench:[{cardId:null,target:null},{cardId:null,target:null}],primaryOutfield:['DEF','MID']};}
export function fits(slot:MainSlot,role:Role){
  return slot==='FLEX' ? role==='DEF'||role==='MID'||role==='FWD' : slot===role;
}
export function parseDraft(input:unknown):SquadDraft {
  if(!obj(input)||!ownKeys(input,['main','bench','primaryOutfield']))fail('INVALID_DRAFT');
  const m=input.main,b=input.bench,p=input.primaryOutfield;
  if(!obj(m)||!ownKeys(m,[...MAIN])||MAIN.some(s=>!validCardId(m[s])))fail('INVALID_MAIN');
  if(!Array.isArray(b)||b.length!==2||b.some(x=>!obj(x)||!ownKeys(x,['cardId','target'])||!validCardId(x.cardId)||(x.target!==null&&!isMain(x.target))))fail('INVALID_BENCH');
  if(!Array.isArray(p)||p.length!==2||!isOut(p[0])||!isOut(p[1])||p[0]===p[1])fail('INVALID_PRIMARY');
  return {main:Object.fromEntries(MAIN.map(s=>[s,m[s]])) as SquadDraft['main'],
    bench:[{cardId:b[0].cardId as string|null,target:b[0].target as MainSlot|null},{cardId:b[1].cardId as string|null,target:b[1].target as MainSlot|null}],
    primaryOutfield:[p[0],p[1]]};
}
export function normalizePrimary(d:SquadDraft):SquadDraft{
  const filled=OUT.filter(s=>d.main[s]!==null);
  const preferred=d.primaryOutfield.filter(s=>filled.includes(s));
  const order=[...new Set([...preferred,...filled,...OUT])];
  return {...d,primaryOutfield:[order[0]!,order[1]!]};
}
function catalogMap(cards:Card[]):Map<string,Card>{
  const map=new Map<string,Card>();
  for(const c of cards){
    if(!validId(c.instanceId)||!validId(c.canonicalId)||!['GK','DEF','MID','FWD'].includes(c.role)||typeof c.owned!=='boolean'||typeof c.eligible!=='boolean'||map.has(c.instanceId))fail('INVALID_CATALOG');
    map.set(c.instanceId,c);
  }
  return map;
}
export function validateDraft(input:unknown,cards:Card[]):SquadDraft{
  const d=parseDraft(input), map=catalogMap(cards), ids=new Set<string>(), canonical=new Set<string>();
  const check=(id:string,slot:MainSlot)=>{
    const c=map.get(id);
    if(!c||!c.owned||!c.eligible)fail('CARD_NOT_ELIGIBLE');
    if(!fits(slot,c.role))fail('INVALID_ROLE');
    if(ids.has(id)||canonical.has(c.canonicalId))fail('DUPLICATE_PLAYER');
    ids.add(id);canonical.add(c.canonicalId);
  };
  for(const s of MAIN)if(d.main[s]!==null)check(d.main[s]!,s);
  for(const b of d.bench){
    if(b.cardId===null){if(b.target!==null)fail('EMPTY_RESERVE_TARGET');continue;}
    if(b.target===null||d.main[b.target]===null)fail('RESERVE_TARGET_EMPTY');
    check(b.cardId,b.target);
  }
  const filled=OUT.filter(s=>d.main[s]!==null);
  const selected=d.primaryOutfield.filter(s=>d.main[s]!==null);
  if(selected.length!==Math.min(2,filled.length))fail('PRIMARY_EMPTY');
  return d;
}
export type SaveRequest={matchId:string;expectedRevision:number;requestId:string;draft:unknown};
export type Receipt={revision:number;draft:SquadDraft;requestId:string;locked:false};
export type SaveState={matchId:string;revision:number;draft:SquadDraft;receipts:Map<string,{payload:string;receipt:Receipt}>};
export type SaveResult={ok:true;receipt:Receipt;replay:boolean}|{ok:false;code:string;revision:number;serverDraft:SquadDraft};
export type SaveContext={nowMs:number;deadlineMs:number;matchStatus:'NS'|'LIVE'|'FT'|'PST'|'CANC'|'ABD';enabled:boolean;cards:Card[]};
/** Caller must lock fixture/version and squad per owner, verify session & membership, persist CAS + receipt in same tx. */
export function saveDraft(state:SaveState,input:SaveRequest,ctx:SaveContext):SaveResult{
  const reject=(code:string):SaveResult=>({ok:false,code,revision:state.revision,serverDraft:structuredClone(state.draft)});
  if(input.matchId!==state.matchId||!validId(input.requestId)||!safeInt(input.expectedRevision))return reject('BAD_REQUEST');
  let parsed:SquadDraft;
  try{parsed=parseDraft(input.draft);}catch(e){return reject((e as Error).message);}
  const payload=JSON.stringify({expectedRevision:input.expectedRevision,draft:parsed});
  const prior=state.receipts.get(input.requestId);
  if(prior)return prior.payload===payload?{ok:true,receipt:structuredClone(prior.receipt),replay:true}:reject('IDEMPOTENCY_CONFLICT');
  if(!ctx.enabled)return reject('DISABLED');
  if(!Number.isFinite(ctx.nowMs)||!Number.isFinite(ctx.deadlineMs)||ctx.nowMs>=ctx.deadlineMs||ctx.matchStatus!=='NS')return reject('LOCKED');
  if(state.revision!==input.expectedRevision)return reject('REVISION_CONFLICT');
  try{parsed=validateDraft(parsed,ctx.cards);}catch(e){return reject((e as Error).message);}
  if(!MAIN.some(s=>parsed.main[s]!==null)&&!MAIN.some(s=>state.draft.main[s]!==null))return reject('EMPTY_DRAFT');
  if(!safeInt(state.revision+1))return reject('REVISION_OVERFLOW');
  const receipt:Receipt={revision:state.revision+1,draft:structuredClone(parsed),requestId:input.requestId,locked:false};
  state.revision=receipt.revision;state.draft=structuredClone(parsed);state.receipts.set(input.requestId,{payload,receipt:structuredClone(receipt)});
  return {ok:true,receipt:structuredClone(receipt),replay:false};
}
export type ScoreRow={slot:MainSlot;mainId:string|null;effectiveId:string|null;reason:'empty'|'played'|'not_played'|'substituted';reserveIndex:number|null;primary:boolean;rawPoints:number;awarded:number};
export type ScoreResult={status:'pending';reason:string}|{status:'final';rows:ScoreRow[];rawPrimary:number;rawExtra:number;extraAward:number;total:number;cap:number;policy:string};
function checkPolicy(p:Policy){
  if(!validId(p.version)||!safeInt(p.cap)||!safeInt(p.maxIndividual)||!safeInt(p.extraBps)||p.extraBps>10000||p.cap!==3*p.maxIndividual||p.maxIndividual>1000000)fail('INVALID_POLICY');
}
/** Only authoritative FINAL official evaluations; no reserve substitution on an unknown feed.
 * The current player performance engine computes raw points; this layer never invents them. */
export function settle(snapshot:Snapshot,outcomes:ReadonlyMap<string,Outcome>,p:Policy):ScoreResult{
  checkPolicy(p);
  if(!safeInt(snapshot.revision)||snapshot.ruleVersion!==p.version)fail('RULE_VERSION_MISMATCH');
  const d=validateDraft(snapshot.draft,snapshot.cards), primary=new Set<MainSlot>(['GK',...d.primaryOutfield]);
  const rows:ScoreRow[]=[];
  const get=(id:string):Outcome=>outcomes.get(id)??{status:'pending'};
  const validPoints=(outcome:Outcome):number|null=>{
    if(outcome.status==='pending')return null;
    if(outcome.status==='not_played')return 0;
    if(outcome.status!=='played')fail('INVALID_OUTCOME');
    if(outcome.points===null)return null;
    if(!safeInt(outcome.points)||outcome.points>p.maxIndividual)fail('INVALID_POINTS');
    return outcome.points;
  };
  for(const slot of MAIN){
    const id=d.main[slot];
    let row:ScoreRow={slot,mainId:id,effectiveId:id,reason:'empty',reserveIndex:null,primary:primary.has(slot),rawPoints:0,awarded:0};
    if(id===null){rows.push(row);continue;}
    const main=get(id);
    if(main.status==='pending')return {status:'pending',reason:'MAIN_NOT_FINAL'};
    if(main.status==='played'){
      const n=validPoints(main);if(n===null)return {status:'pending',reason:'SCORE_NOT_FINAL'};
      row={...row,reason:'played',rawPoints:n};
    }else if(main.status==='not_played'){
      row={...row,reason:'not_played',effectiveId:null};
      for(const [i,b] of d.bench.entries()){
        if(b.cardId===null||b.target!==slot)continue;
        const o=get(b.cardId);
        if(o.status==='pending')return {status:'pending',reason:'RESERVE_NOT_FINAL'};
        if(o.status==='not_played')continue;
        const n=validPoints(o);if(n===null)return {status:'pending',reason:'SCORE_NOT_FINAL'};
        row={...row,reason:'substituted',effectiveId:b.cardId,reserveIndex:i,rawPoints:n};break;
      }
    }else fail('INVALID_OUTCOME');
    rows.push(row);
  }
  const rawPrimary=rows.filter(r=>r.primary).reduce((s,r)=>s+r.rawPoints,0);
  const aux=rows.filter(r=>!r.primary),rawExtra=aux.reduce((s,r)=>s+r.rawPoints,0);
  if(rawPrimary>p.cap)fail('PRIMARY_OVER_CAP');
  const extraAward=Math.min(p.cap-rawPrimary,Math.floor(rawExtra*p.extraBps/10000));
  for(const r of rows.filter(r=>r.primary))r.awarded=r.rawPoints;
  if(rawExtra>0&&extraAward>0){
    const allocations=aux.map(r=>({row:r,base:Math.floor(extraAward*r.rawPoints/rawExtra),rem:(extraAward*r.rawPoints)%rawExtra}));
    let left=extraAward-allocations.reduce((s,x)=>s+x.base,0);
    allocations.sort((a,b)=>b.rem-a.rem||MAIN.indexOf(a.row.slot)-MAIN.indexOf(b.row.slot));
    for(const a of allocations){a.row.awarded=a.base+(left>0?1:0);if(left>0)left--;}
  }
  return {status:'final',rows,rawPrimary,rawExtra,extraAward,total:rawPrimary+extraAward,cap:p.cap,policy:p.version};
}
