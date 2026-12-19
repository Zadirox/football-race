const reused=['snowman','fan','passenger','magic','chimneySanta'] as const
const gift=['mandarin-99','golden-duck','legendary-sock','warranty-yesterday']
export function cityArtURL(base:string,scene:string,variantId?:string){
 if(scene==='gift')return base+'reveal-v37/'+(variantId&&gift.includes(variantId)?variantId:'warranty-yesterday')+'.webp'
 if(scene==='grinch')return base+'grinch/klyk/v40/christmas-dossier.webp'
 if(scene==='manholeUltra')return base+'reveal-v37/ultra-club.webp'
 return reused.some(name=>scene===name)?base+'reveal-v36/'+scene+'.webp':''
}
const pool=new Map<string,HTMLImageElement>()
const pending=new Map<string,Promise<void>>()
let generation=0
const deviceCap=()=>navigator.maxTouchPoints>0?5:10
export function heroDecoded(url:string){return pool.has(url)}
export function prepareHero(url:string,urgent=false){
 if(!url||typeof Image==='undefined')return Promise.resolve()
 const hit=pool.get(url);if(hit){pool.delete(url);pool.set(url,hit);return Promise.resolve()}
 const existing=pending.get(url);if(existing)return existing
 const myGeneration=generation
 const img=new Image()
 img.decoding='async';img.fetchPriority=urgent?'high':'low';img.src=url
 const job=img.decode().then(()=>{
  if(myGeneration!==generation)return
  pool.set(url,img)
  while(pool.size>deviceCap()){
   const key=pool.keys().next().value
   if(key===undefined)break
   pool.delete(key)
  }
 }).catch(()=>{}).finally(()=>pending.delete(url))
 pending.set(url,job);return job
}
export function prewarmHeroes(base:string){
 let stopped=false;let i=0
 const queue=[cityArtURL(base,'grinch'),cityArtURL(base,'snowman'),...gift.map(v=>cityArtURL(base,'gift',v)),...reused.filter(id=>id!=='snowman').map(id=>cityArtURL(base,id)),cityArtURL(base,'manholeUltra')]
 let timer:number|undefined
 const next=()=>{
  if(stopped||i>=queue.length)return
  void prepareHero(queue[i++]!).finally(()=>{
   if(!stopped)timer=window.setTimeout(next,85)
  })
 }
 // Initial tile and native audio requests get the first scheduling slot.
 timer=window.setTimeout(()=>{
  void document.fonts?.load('650 24px "FR Oswald"','ЖЁИгрок').catch(()=>{})
  void document.fonts?.load('560 14px "FR Golos Text"','ЖЁИгрок').catch(()=>{})
  next()
 },470)
 return ()=>{stopped=true;generation++;pool.clear();if(timer!==undefined)clearTimeout(timer)}
}
