/** Browser demo only. A production backend must create the terminal DTO atomically. */
const maxReviewBytes=96*1024;
const maxDepth=14;
function serializable(v,depth=0){
 if(depth>maxDepth)return false;
 if(v===null||typeof v==='string'||typeof v==='boolean')return true;
 if(typeof v==='number')return Number.isFinite(v);
 if(Array.isArray(v))return v.length<=256&&v.every(x=>serializable(x,depth+1));
 return typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length<=90&&Object.entries(v).every(([k,x])=>k!=='__proto__'&&k!=='constructor'&&k!=='prototype'&&serializable(x,depth+1));
}
export function normalizeReview(id,draft,{attemptId,taskRevision,outcome}){
 if(!draft||typeof draft!=='object'||Array.isArray(draft))return null;
 const suppliedId=draft.kind??draft.game;
 if(suppliedId&&suppliedId!==id||draft.version!=null&&draft.version!==1)return null;
 try{
  // Passing JSON also drops optional undefined values, and rejects cycles / unsupported BigInt.
  const text=JSON.stringify({...draft,version:1,game:id,kind:id,attemptId,taskRevision,outcome});
  if(!text||new TextEncoder().encode(text).length>maxReviewBytes)return null;
  const parsed=JSON.parse(text);
  return serializable(parsed)?parsed:null;
 }catch{return null;}
}
export function resultOutcome(result, game){
 if(result.won)return 'win';
 if(result.outcome==='timeout'||result.timedOut===true||game?.timedOut===true)return 'timeout';
 return /(?:время .*вышло|время вышло|время истекло|таймер|истёк|истек)/iu.test(String(result.reason??''))?'timeout':'loss';
}
// Selectively compares displayed state without looking at correct answers or proof DTOs.
export function sameDisplay(a,b){
 return !!a&&!!b&&['phase','index','round','roundIndex','deadline','questionAt','stage','start','shown','entered'].every(k=> a[k]===b[k]||(Array.isArray(a[k])&&Array.isArray(b[k])&&JSON.stringify(a[k])===JSON.stringify(b[k])));
}
export const reviewRevision='review-v1';

/** Content fingerprints prevent exact recent repeats, never alter rules or timings.
 * Only hashes are stored; already displayed questions are not regenerated for review. */
export function challengeFingerprint(id,state){
 const s=state??{};
 const values={
  grinch:()=>[s.board,s.questions?.map(q=>[q.text,q.answer])],
  snowman:()=>[s.targets?.map(x=>[x.begins,x.ends,x.x,x.y]),s.attacks],
  gift:()=>s.targets&&s.toys?[s.targets,s.toys.map(t=>[t.id,t.x,t.z])]:s.code?[s.code,s.clues]:null,
  passenger:()=>s.cohort?[s.cohort,s.items?.map(i=>[i.product,i.at,i.defective])]:s.route?[s.route,s.wagon]:null,
  magic:()=>s.rings,
  chimneySanta:()=>s.layout,
 };
 const item=values[id]?.()??s.questions?.map(q=>[q.kind,q.source,q.rows?.map(x=>x.id),q.correct,q.opts?.map(x=>x.id).sort()]);
 if(item==null)return null;
 const json=JSON.stringify(item);
 let x=2166136261;
 for(let i=0;i<json.length;i++)x=Math.imul(x^json.charCodeAt(i),16777619);
 return (x>>>0).toString(36);
}
