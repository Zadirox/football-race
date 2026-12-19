/** Shared browser-native music and bounded cue player; host owns AudioContext. */
const unit=(x,f=0)=>Number.isFinite(+x)?Math.max(0,Math.min(1,+x)):f;
export const SETTINGS_KEY='footballrace:soundscape:v1';
export const DEFAULTS=Object.freeze({master:.70,music:.30,ambience:.15,sfx:.45,ui:.25,voice:.65,cinematics:.45,eggs:.45,quietHidden:true,enabled:true,musicMuted:false});
export function readSettings(storage=globalThis.localStorage){
 let raw={};try{raw=JSON.parse(storage?.getItem(SETTINGS_KEY)||'{}')||{}}catch{}
 return {...Object.fromEntries(Object.entries(DEFAULTS).filter(([k])=>k!=='quietHidden'&&k!=='enabled'&&k!=='musicMuted').map(([k,v])=>[k,typeof raw[k]==='number'?unit(raw[k],v):v])),quietHidden:typeof raw.quietHidden==='boolean'?raw.quietHidden:DEFAULTS.quietHidden,enabled:typeof raw.enabled==='boolean'?raw.enabled:DEFAULTS.enabled,musicMuted:typeof raw.musicMuted==='boolean'?raw.musicMuted:false}
}
export function writeSettings(settings,storage=globalThis.localStorage){try{storage?.setItem(SETTINGS_KEY,JSON.stringify(settings))}catch{}}
export function shuffleTracks(ids,previous,random=Math.random){
 const bag=[...new Set(ids)];
 for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]]}
 if(bag.length>1&&bag[0]===previous){[bag[0],bag[1]]=[bag[1],bag[0]]}
 return bag
}
const ramp=(node,ctx,v,seconds)=>{
 const p=node.gain,t=ctx.currentTime;
 try{p.cancelAndHoldAtTime(t)}catch{const from=p.value;p.cancelScheduledValues(t);p.setValueAtTime(from,t)}
 p.linearRampToValueAtTime(v,t+Math.max(.014,seconds));
};
const safePause=e=>{try{e.pause()}catch{}};
const audioUrl=(dir,file)=>{
 const base=new URL('./',dir), url=new URL(file,base);
 if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname)||url.search||url.hash)throw Error('Invalid local audio path');
 return url.href;
};
export function createMusicDirector({catalog,ports,zone='winterCapital',firstTrack,seconds=2.2,resume,notify=()=>{},random=Math.random}){
 const rows=new Map(), bags=new Map(),positions=new Map(), last=new Map(), holds=new Map();
 if(typeof resume?.id==='string'&&Number.isFinite(resume.time)&&resume.time>=0)positions.set(zone,resume);
 let excluded=new Set();
 const eligible=()=>((rows.get(zone)||[]).filter(row=>!excluded.has(row.id)));
 const transition=Math.max(1.5,Math.min(3,Number(seconds)||2.2));
 let ctx=null,decks=[],current=null,old=null,pending=null,prepared=null,reap=0,generation=0,enabled=false,closed=false,paused=false,level=.64,error='',peak=0;
 const stats=()=>({zone,track:current?.row?.id??null,title:current?.row?.title??null,next:pending?.row.id??null,seconds:current?.media.currentTime??0,sources:decks.filter(d=>!d.media.paused).length,peak,holds:[...holds.keys()],enabled,paused,error,available:eligible().length,trackCount:rows.get(zone)?.length??0});
 const tell=()=>notify(stats());
 function choose(avoid){
  const pool=eligible();let bag=(bags.get(zone)||[]).filter(id=>!excluded.has(id));
  if(!bag.length){
   bag=shuffleTracks(pool.map(x=>x.id),avoid??last.get(zone),random);
   const featured=pool.some(x=>x.id===firstTrack)?firstTrack:pool.find(x=>x.mapFeatured)?.id;
   if(!avoid&&!last.has(zone)&&featured&&bag.includes(featured))bag=[featured,...bag.filter(id=>id!==featured)];
  }
  if(bag.length>1&&bag[0]===avoid)[bag[0],bag[1]]=[bag[1],bag[0]];
  const id=bag.shift();bags.set(zone,bag);
  return pool.find(x=>x.id===id);
 }
 function prime(){
  if(!current||old||pending||prepared||!usable()||eligible().length<2)return;
  const slot=decks.find(d=>d!==current),row=choose(current.row.id);
  if(!slot||!row)return;
  slot.media.preload='metadata';slot.row=row;slot.media.src=row.href;
  prepared={zone,row};
 }
 function takeNext(previous){
  if(prepared?.zone===zone&&!excluded.has(prepared.row.id)&&prepared.row.id!==previous){const {row}=prepared;prepared=null;return row}
  prepared=null;return choose(previous)
 }
 function remember(d){if(d?.row&&Number.isFinite(d.media.currentTime)&&!d.media.ended)positions.set(d.row.zone,{id:d.row.id,time:d.media.currentTime})}
 function stop(d,instant=false){
  if(!d)return;
  clearTimeout(d.stopTimer);d.stopTimer=0;
  if(ctx&&instant){
   const t=ctx.currentTime,p=d.gain.gain;
   p.cancelScheduledValues(t);p.setValueAtTime(0,t);
  }
  safePause(d.media);
  if(ctx&&!instant)ramp(d.gain,ctx,0,.03)
 }
 function fadePause(d){if(!d||d.media.paused||d.stopTimer)return;if(ctx)ramp(d.gain,ctx,0,.10);d.stopTimer=setTimeout(()=>{d.stopTimer=0;safePause(d.media);tell()},115)}
 const hasInstantHold=()=>[...holds.values()].includes('instant');
 function clearTransition(instant=false){clearTimeout(reap);reap=0;stop(old,instant);old=null;}
 function invalidate(instant=false){generation++;if(pending){stop(pending.deck,instant);pending=null}}
 function suspend(){
  const instant=hasInstantHold();
  invalidate(instant);clearTransition(instant);
  if(current){
   if(instant){stop(current,true);remember(current)}
   else {if(!paused)remember(current);fadePause(current)}
  }
  paused=true;tell();
 }
 function usable(){return !closed&&enabled&&level>0&&!holds.size}
 function ensure(){
  if(ctx)return ctx.state==='running';
  const p=ports();if(!p?.context||p.context.state!=='running')return false;
  try{
   ctx=p.context;
   for(let i=0;i<2;i++){
    const media=new Audio(),gain=ctx.createGain();media.preload='metadata';gain.gain.value=0;
    const source=ctx.createMediaElementSource(media);source.connect(gain);gain.connect(p.music);
    const d={media,gain,source,row:null};
    media.addEventListener('timeupdate',()=>{if(current!==d||pending||old||!usable()||paused)return;
     const sourceDuration=Number.isFinite(d.row?.seconds)&&d.row.seconds>0?d.row.seconds:media.duration;
     const remaining=sourceDuration-media.currentTime;if(remaining<=transition+.23&&remaining>.1&&eligible().length>1)void start(takeNext(d.row.id),0,true);
    });
    media.addEventListener('ended',()=>{if(current!==d||!usable()||pending)return;positions.delete(zone);if(eligible().length>1)void start(takeNext(d.row.id),0,true);else {paused=true;tell()}});
    media.addEventListener('error',()=>{if(pending?.deck===d||current!==d||closed)return;error='Трек недоступен. Можно включить музыку повторно.';stop(d);tell()});
    decks.push(d);
   }
   return true
  }catch{for(const d of decks){d.source.disconnect();d.gain.disconnect()}ctx=null;decks=[];error='Потоковое аудио недоступно.';tell();return false}
 }
 async function start(row,offset=0,cross=false){
  if(!row||excluded.has(row.id)||!usable()||!ensure())return false;
  if(pending?.row.id===row.id)return false;
  invalidate();clearTransition();
  const previous=current,deck=cross&&previous?decks.find(d=>d!==previous):(current||decks[0]);
  if(!deck)return false;
  const token=generation;
  clearTimeout(deck.stopTimer);deck.stopTimer=0;pending={row,deck};error='';
  if(deck.row?.id!==row.id){deck.row=row;deck.media.src=row.href;try{deck.media.currentTime=offset}catch{}}
  else if(Math.abs(deck.media.currentTime-offset)>.45){try{deck.media.currentTime=offset}catch{}}
  if(deck!==previous||deck.media.paused)ramp(deck.gain,ctx,0,.02);
  try{
   await deck.media.play();
   if(token!==generation||!usable()){
    // play() completion can race a new hold or another start. Do not let a
    // stopped generation resurrect under the held map, or stop a newer deck.
    if(!usable()||current!==deck&&pending?.deck!==deck)stop(deck,hasInstantHold());
    return false;
   }
   if(offset>0&&Math.abs(deck.media.currentTime-offset)>1.3){try{deck.media.currentTime=offset}catch{}}
   current=deck;paused=false;last.set(row.zone,row.id);
   if(previous&&previous!==deck){
    if(previous.row.zone!==row.zone)remember(previous);else positions.delete(row.zone);
    old=previous;ramp(previous.gain,ctx,0,transition);
    reap=setTimeout(()=>{if(old===previous){stop(old);old=null;prime();tell()}},transition*1000+70)
   }
   ramp(deck.gain,ctx,level,previous&&previous!==deck?transition:.48);
   peak=Math.max(peak,decks.filter(d=>!d.media.paused).length);
   return true;
  }catch{
   if(token===generation){stop(deck);error='Не удалось запустить музыку. Нажми «Включить музыку» ещё раз.';paused=true;}
   return false
  }finally{if(token===generation){pending=null;prime();tell()}}
 }
 function reconcile(){
  if(!usable()||!eligible().length){suspend();return Promise.resolve(false)}
  // React settings sync and the same user gesture may both request start.
  if(pending?.row.zone===zone&&!excluded.has(pending.row.id))return Promise.resolve(true);
  const resume=positions.get(zone);
  const same=current&&current.row?.zone===zone&&!excluded.has(current.row.id)&&!current.media.ended;
  if(same&&!current.media.paused&&!paused)return Promise.resolve(true);
  if(same&&current.row)return start(current.row,resume?.time??current.media.currentTime,false);
  const row=eligible().find(x=>x.id===resume?.id)||choose();
  return start(row,resume?.id===row?.id?resume?.time:0,Boolean(current&&!current.media.paused));
 }
 let catalogReady=Promise.resolve(catalog).then(({items,base})=>{
  if(closed)return false;
  for(const entry of items||[]){
   if(!entry?.zone||!entry?.id||!entry?.file)continue;
   try{const row={...entry,href:audioUrl(base,entry.file)};const list=rows.get(row.zone)||[];if(!list.some(x=>x.id===row.id))list.push(row);rows.set(row.zone,list)}catch{}
  }
  if(usable())void reconcile();
  return true;
 }).catch(()=>{error='Каталог музыки не загрузился.';tell();return false});
 return {
  ready:()=>catalogReady,stats,
  enable(on=true){enabled=Boolean(on);return reconcile()},
  setZone(next){if(!next||next===zone)return;prepared=null;zone=next;if(usable())void reconcile();else tell()},
  setLevel(next){level=unit(next);if(!level){suspend();return}if(!usable())return;if(paused)void reconcile();else if(current&&!old)ramp(current.gain,ctx,level,.24)},
  hold(key,on=true,mode='fade'){
   if(on ? holds.get(key)===mode : !holds.has(key))return;
   if(on)holds.set(key,mode);else holds.delete(key);void reconcile();
  },
  next(){if(!usable()||(current&&!excluded.has(current.row.id)&&eligible().length<2))return Promise.resolve(false);return start(takeNext(current?.row?.id),0,true)},
  setExcluded(ids){
   const next=new Set((Array.isArray(ids)?ids:[]).filter(id=>typeof id==='string'));
   if(next.size===excluded.size&&[...next].every(id=>excluded.has(id)))return;
   excluded=next;
   if(prepared&&excluded.has(prepared.row.id))prepared=null;
   if(pending&&excluded.has(pending.row.id))invalidate();
   if(current&&excluded.has(current.row.id))positions.delete(current.row.zone);
   tell();if(usable())void reconcile().then(()=>prime());
  },
  dispose(){if(closed)return;closed=true;invalidate();clearTransition();for(const d of decks){stop(d);d.media.removeAttribute('src');d.media.load();d.source.disconnect();d.gain.disconnect()}decks=[];current=null;catalogReady=Promise.resolve(false)}
 }
}

export function createCueBus({ports,registry,base,allowed=()=>true,max=6,timeout=1100}){
 let age=0,serial=0,closed=false;
 const lookup=new Map(), handles=new Map(),cache=new Map(),tasks=new Map(),last=new Map();
 const registryReady=Promise.resolve(registry).then(entries=>{if(!closed)for(const e of Array.isArray(entries)?entries:Object.values(entries??{}))if(e?.id)lookup.set(e.id,e)}).catch(()=>{});
 function stop(row){
  try{row.src.stop()}catch{}
  handles.delete(row.src)
 }
 function flush(){
  serial++;for(const row of handles.values())stop(row);
  for(const task of tasks.values())task.abort();tasks.clear();
 }
 function decoded(ctx,href){
  if(cache.has(href)){const b=cache.get(href);cache.delete(href);cache.set(href,b);return b}
  if(tasks.has(href))return tasks.get(href).job;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  const task={abort:()=>controller.abort(),job:null};
  task.job=(async()=>{
   try{
    const r=await fetch(href,{signal:controller.signal});
    if(!r.ok||+(r.headers.get('content-length')||0)>1_000_000)return null;
    const data=await r.arrayBuffer();if(data.byteLength>1_000_000||controller.signal.aborted)return null;
    const b=await ctx.decodeAudioData(data);
    if(b.duration>8||controller.signal.aborted||closed)return null;
    cache.set(href,b);if(cache.size>32)cache.delete(cache.keys().next().value);return b;
   }catch{return null}
   finally{clearTimeout(timer);if(tasks.get(href)===task)tasks.delete(href)}
  })();tasks.set(href,task);return task.job;
 }
 async function play(id,variant){
  const row=lookup.get(id),port=ports(),now=performance.now();
  if(closed||!row||!allowed()||port?.context?.state!=='running'||tasks.size>=8)return false;
  if(now-(last.get(id)?.time??-Infinity)<Math.max(70,row.minIntervalMs??200))return false;
  const paths=row.paths||[];
  if(!paths.length)return false;
  const i=paths.length===1?0:Number.isInteger(variant)?Math.max(0,variant)%paths.length:((last.get(id)?.i??-1)+1)%paths.length;
  let href;try{href=audioUrl(base,paths[i])}catch{return false}
  last.set(id,{time:now,i});const stamp=serial;
  const b=await decoded(port.context,href);
  if(!b||stamp!==serial||!allowed()||closed||performance.now()-now>timeout)return false;
  if(handles.size>=max){
   const lowest=[...handles.values()].sort((a,b)=>a.priority-b.priority||a.age-b.age)[0];
   if(lowest.priority>=(row.priority??1))return false;stop(lowest);
  }
  const dest=port[row.bus]||port.gameplay;
  if(!dest)return false;
  const src=port.context.createBufferSource(),gain=port.context.createGain();
  src.buffer=b;gain.gain.value=unit(row.gain,.5);src.connect(gain);gain.connect(dest);
  handles.set(src,{src,priority:row.priority??1,age:age++});
  src.onended=()=>{handles.delete(src);src.disconnect();gain.disconnect()};
  try{src.start();return true}catch{handles.delete(src);src.disconnect();gain.disconnect();return false}
 }
 async function warm(ids){
  await registryReady;
  const port=ports();
  if(closed||!allowed()||port?.context?.state!=='running')return;
  for(const id of ids.slice(0,4)){const file=lookup.get(id)?.paths?.[0];if(!file)continue;
   try{void decoded(port.context,audioUrl(base,file))}catch{}
  }
 }
 return {play,warm,flush,stats:()=>({active:handles.size,cache:cache.size,loading:tasks.size}),dispose(){closed=true;flush();cache.clear();lookup.clear();last.clear()}}
}
