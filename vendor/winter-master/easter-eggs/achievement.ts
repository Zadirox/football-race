export const LEGACY_EGG_IDS=['grinch','snowman','gift','fan','passenger','magic'] as const
export const EGG_IDS=[...LEGACY_EGG_IDS,'chimneySanta','manholeUltra'] as const
export type EggId=(typeof EGG_IDS)[number]
export type EggTier='bronze'|'silver'|'gold'|'diamond'
export const EGG_TOTAL=EGG_IDS.length
export const EGG_TIERS=[
 {id:'bronze',title:'Бронза',count:2},{id:'silver',title:'Серебро',count:4},{id:'gold',title:'Золото',count:6},{id:'diamond',title:'Бриллиант',count:8},
] as const
export const LEGACY_DEMO_EGG_PROGRESS_KEY='footballrace:live-environment:egg-progress:v1'
export const DEMO_EGG_PROGRESS_KEY='footballrace:live-environment:egg-progress:v2'
export const EGG_EVENT_NAMES={
 onEggDiscovered:'footballrace:egg-discovered',onEggActivated:'footballrace:egg-activated',
 onEggSceneCompleted:'footballrace:egg-scene-completed',onEggVariantRevealed:'footballrace:egg-variant-revealed',
} as const
export type EggEvent={eggId:EggId;activationId:string;at:number}
export type EggEventMap={
 /** A first discovery can be below the first tier. A null tier is not an unlock. */
 onEggDiscovered:EggEvent&{discoveredIds:readonly EggId[];count:number;tier:EggTier|null}
 onEggActivated:EggEvent
 onEggSceneCompleted:EggEvent&{skipped?:true}
 onEggVariantRevealed:EggEvent&{eggId:'gift';variantId:string;variantIndex:number}
}
export type EggTierUnlock={activationId:string;tier:EggTier;count:number}
export type EggProgressOptions={ [K in keyof EggEventMap]?: (event: EggEventMap[K])=>void }&{
 initialDiscovered?:readonly string[]
 /** Omit for production. Local demo only; never used to grant server rewards. */
 persistKey?:string
}
export function normalizeEggIds(values:unknown):EggId[]{
 if(!Array.isArray(values))return []
 const candidates=new Set(values)
 return EGG_IDS.filter(id=>candidates.has(id))
}
export function isEggId(s:string):s is EggId{return EGG_IDS.some(id=>id===s)}
export function getEggTier(n:number){
 for(let i=EGG_TIERS.length-1;i>=0;i--)if(n>=EGG_TIERS[i].count)return EGG_TIERS[i]
 return null
}
export const EGG_PROGRESS_FORMAT='footballrace-secret-hunter'
export type EggProgressData={format:typeof EGG_PROGRESS_FORMAT;version:2;discoveredIds:EggId[]}
function fromPayload(payload:unknown):EggId[]{
 if(typeof payload==='string'){
  if(payload.length>1024)return []
  try{return fromPayload(JSON.parse(payload))}catch{return []}
 }
 if(Array.isArray(payload))return normalizeEggIds(payload)
 if(!payload||typeof payload!=='object')return []
 const p=payload as Partial<EggProgressData>
 return p.format===EGG_PROGRESS_FORMAT&&p.version===2?normalizeEggIds(p.discoveredIds):[]
}
type ReadStore=Pick<Storage,'getItem'>
type WriteStore=Pick<Storage,'setItem'>
export function readEggProgress(storage:ReadStore,key:string):EggId[]{
 try{return fromPayload(storage.getItem(key))}catch{return []}
}
export function writeEggProgress(storage:WriteStore,key:string,ids:readonly EggId[]){
 try{storage.setItem(key,JSON.stringify(normalizeEggIds(ids)))}catch{/* Current-session progress still works. */}
}
/** Only the stock demo namespace has a predecessor. Do not mix unrelated custom keys. */
export function legacyEggProgress(storage:ReadStore,key:string):EggId[]{
 return key===DEMO_EGG_PROGRESS_KEY?readEggProgress(storage,LEGACY_DEMO_EGG_PROGRESS_KEY).filter(id=>(LEGACY_EGG_IDS as readonly EggId[]).includes(id)):[]
}
/** Read and merge, never delete a V3.3 key. The caller treats this as a silent seed. */
export function migrateEggProgress(storage:ReadStore&WriteStore,key=DEMO_EGG_PROGRESS_KEY):EggId[]{
 const current=readEggProgress(storage,key),merged=normalizeEggIds([...current,...legacyEggProgress(storage,key)])
 if(merged.length!==current.length)writeEggProgress(storage,key,merged)
 return merged
}
export function exportEggProgress(storage:ReadStore,key=DEMO_EGG_PROGRESS_KEY):EggProgressData{
 return {format:EGG_PROGRESS_FORMAT,version:2,discoveredIds:normalizeEggIds([...readEggProgress(storage,key),...legacyEggProgress(storage,key)])}
}
/** Accepts a V3.3 raw ID array/JSON or current portable object/JSON. Never fires events. */
export function importEggProgress(storage:ReadStore&WriteStore,payload:unknown,key=DEMO_EGG_PROGRESS_KEY):EggId[]{
 const cur=migrateEggProgress(storage,key),next=normalizeEggIds([...cur,...fromPayload(payload)])
 if(next.length!==cur.length)writeEggProgress(storage,key,next)
 return next
}
export const decodeEggProgress=fromPayload
export function addEggDiscovery(ids:readonly EggId[],eggId:EggId){
 const previous=normalizeEggIds(ids)
 if(!isEggId(eggId)||previous.includes(eggId))return {ids:previous,added:false,diamond:false,unlocked:null}
 const next=normalizeEggIds([...previous,eggId])
 const tier=getEggTier(next.length),unlocked=tier?.count===next.length?tier:null
 return {ids:next,added:true,diamond:unlocked?.id==='diamond',unlocked}
}
export function dispatchEggDemoEvent<K extends keyof EggEventMap>(name:K,detail:EggEventMap[K]){
 window.dispatchEvent(new CustomEvent(EGG_EVENT_NAMES[name],{detail}))
}
