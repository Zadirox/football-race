/** Winter Soundscape district cues: finite, lazy, and deliberately quiet. */
export type WinterDistrict='station'|'stadium'|'rink'|'market'|'plaza'|'river'
type DistrictProfile={files:readonly string[];pause:readonly [number,number];entry:readonly [number,number];gain:number}
const profile=(id:WinterDistrict,pause:readonly [number,number],entry:readonly [number,number],gain:number):DistrictProfile=>({
 files:[1,2,3].map(n=>'zones/soundscape/'+id+'-'+n+'.mp3'),pause,entry,gain,
})
export const WINTER_DISTRICTS:Record<WinterDistrict,DistrictProfile>={
 station:profile('station',[41,76],[4.5,6.5],.21),
 stadium:profile('stadium',[58,101],[5.5,8],.20),
 rink:profile('rink',[34,62],[3.2,5.4],.24),
 market:profile('market',[39,69],[6,9],.23),
 plaza:profile('plaza',[68,114],[10,15],.19),
 river:profile('river',[54,89],[2.8,4.9],.22),
}
const mix=(from:number,to:number,n:number)=>from+(to-from)*Math.max(0,Math.min(1,Number.isFinite(n)?n:0))
export function districtDelay(id:WinterDistrict,fraction:number,first=false){
 const [from,to]=WINTER_DISTRICTS[id][first?'entry':'pause']
 return Math.round(1000*mix(from,to,fraction))
}
export const WINTER_ACCENTS={
 station:{file:'events/soundscape/station-depart.mp3',gapMs:78000,gain:.21},
 plaza:{file:'events/soundscape/plaza-winter.mp3',gapMs:88000,gain:.19},
} as const
/** A DC-free musical event is not retried on camera movement or on tab restore. */
export const CITY_DETAIL_MIN_GAP=20000
