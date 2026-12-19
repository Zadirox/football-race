import {materialIds,materialSampleRate,renderMaterial} from './soundscape-foley.js'
/** V6.9: original local score, quiet cue palette, and unchanged Warehouse voice sources. */
const notes={
 grinch:[50,53,57,60,62,65], snowman:[55,59,62,67,69,71], gift:[53,57,60,65,67,69],
 fan:[55,59,62,67,69,71], passenger:[52,55,59,62,64,67], magic:[62,65,67,69,72,74],
 chimneySanta:[48,52,55,60,62,64], manholeUltra:[47,50,54,57,59,62],
}
const roles={
 click:'contact','ui-click':'ui-click',tap:'contact',press:'contact',move:'move',open:'open',hover:'hover',focus:'hover',
 good:'success',correct:'success',success:'success',bad:'fault',wrong:'fault',error:'fault',
 tick:'tick',start:'start',round:'round',win:'win',lose:'lose',reveal:'reveal',reward:'win',
 warning:'warning','time-low':'time-low','time-count':'time-count',hit:'hit',impact:'impact',motor:'motor',grip:'grip',scan:'scan',dodge:'dodge',rune:'rune',
}
const cooldowns={hover:.48,'ui-click':.15,contact:.105,move:.124,motor:.30,grip:.18,scan:.19,impact:.19,fault:.24,success:.23,warning:.49,'time-low':.80,'time-count':.64,tick:.22,rune:.14,dodge:.15,hit:.13,round:.5,open:.5,reveal:.5}
const volumes={master:.70,music:.30,sfx:.45,voice:.65,ui:.25}
const known=id=>Object.hasOwn(notes,id)
const clamp=(v,f=1)=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):f
const hz=n=>440*2**((n-69)/12)
const phases=new Set(['loading','ready','tutorial','confirm-start','countdown','playing','outro','result','review','error','technical'])
const noUnderscore=new Set(['grinch','magic','chimneySanta'])
const materialRoles=new Set(materialIds)
const materialGap={'dossier-page':.39,'snow-throw':.125,'snow-hit':.16,'snow-miss':.28,'snow-damage':.48,'claw-soft':.25,'claw-metal':.31,'wh-belt':6,'wh-scan':.32,'wh-pack':.24,'wh-ship':.34,'wh-defect':.3,'wh-return':.3,'wh-urgent':1.4,'santa-brick':.23,'santa-gift':.19,'santa-slide':.21,'sport-question':.45,'sport-pick':.16,'sport-pair':.18}
const warehouseScore=['warehouse-base','warehouse-rhythm','warehouse-peak']
const warehouseMix=[[.955,0,0],[.9109,.9109,0],[.8079,.9649,1.0323]]
/** V6.9.2: reserve the whole listening space for count-in, memory, voice and debrief.
 * A deliberate lab audition is separate; production always uses the default. */
export function trialMusicGain(id,phase,previewScore=false){
 if(!known(id)||phase!=='playing')return 0
 if(previewScore)return .42
 return noUnderscore.has(id)?0:id==='passenger'?.165:.36*.57
}

/** No context, network or audio unlock before user activation. A slow fetch never gates play. */
export function createTrialAudio(opts={}){
 const host=opts.host??opts.mixer??null
 const previewScore=opts.previewScore===true
 let ctx=null, owned=false, pending=null, group=null, id=null, muted=Boolean(opts.muted), suspended=false, dead=false
 let releaseDuck=null, phase='ready', nonce=0, voiceSource=null, voiceController=null,lastVoice=-Infinity
 let loop=null, loopRequest=null, offset=0, duckUntil=0, arrangement=0
 let musicChoice=null, focusQuiet=false
 let capture=typeof opts.capture==='function'?opts.capture:null
 const report=(kind,detail={})=>{try{capture?.({kind,id,phase,contextTime:ctx?.currentTime??null,...detail})}catch{}}
 const live=new Set(), settings={...volumes,...opts.volumes}, trail=new Map(), cache=new Map()
 const oneShots=new Map(), priorVariant=new Map()
 const lit=()=>!!id&&!muted&&!suspended&&!dead&&ctx?.state==='running'&&!!group
 const setEnv=(p,val,t,tc=.043)=>{
  if(typeof p.cancelAndHoldAtTime==='function')p.cancelAndHoldAtTime(t)
  else {const v=p.value;p.cancelScheduledValues(t);p.setValueAtTime(v,t)}
  p.setTargetAtTime(val,t,tc)
 }
 function globalMusicEnabled(){
  try{return !muted&&settings.master>0&&settings.music>0&&host?.getMusicEnabled?.()!==false&&opts.isMusicEnabled?.()!==false}
  catch{return false}
 }
 function desired(){
  if(!globalMusicEnabled()||musicChoice===false||focusQuiet)return 0
  const auto=trialMusicGain(id,phase,previewScore)
  return auto||(musicChoice===true&&id&&phase==='playing'?.095:0)
 }
 function refreshMusicGate(){
  if(desired()){steadyMusic();runLoop()}
  else stopLoop({save:true})
 }
 function setMusicChoice(value){
  musicChoice=typeof value==='boolean'?value:null
  refreshMusicGate()
 }
 function setFocusQuiet(value){
  if(focusQuiet===!!value)return
  focusQuiet=!!value
  if(focusQuiet)stopLoop({save:true,instant:true})
  else refreshMusicGate()
 }
 function steadyMusic(){
  if(!loop||!ctx)return
  const t=ctx.currentTime, p=loop.env.gain, v=desired()
  if(t<duckUntil||voiceSource){
   setEnv(p,v*(voiceSource?.46:.56),t)
   if(t<duckUntil&&!voiceSource)p.setTargetAtTime(v,duckUntil,.125)
  }else setEnv(p,v,t,.12)
 }
 function accentMusic(span=.34,depth=.60){
  if(!loop||!ctx)return
  const t=ctx.currentTime, p=loop.env.gain,v=desired()
  duckUntil=t+span;setEnv(p,v*Math.min(depth,voiceSource?.46:1),t,.022)
  p.setTargetAtTime(v*(voiceSource?.46:1),duckUntil,.125)
 }
 const introVoiceUrl=new URL('../audio/city-v4/voice-v68/warehouse-serge-start.mp3',import.meta.url).href
 let introBytes=null,introFetch=null
 async function voiceBytes(url,signal){
  const res=await fetch(url,{signal})
  if(!res.ok||+(res.headers.get('content-length')??0)>350000)return null
  const bytes=await res.arrayBuffer()
  return bytes.byteLength<=350000?bytes:null
 }
 function warmWarehouseIntro(){
  if(id!=='passenger'||dead||muted||suspended)return
  if(introBytes||introFetch)return
  const controller=new AbortController(),own=nonce
  const promise=voiceBytes(introVoiceUrl,controller.signal).then(bytes=>{
   if(own===nonce&&!controller.signal.aborted)introBytes=bytes
   return introBytes
  }).catch(()=>null).finally(()=>{if(introFetch?.controller===controller)introFetch=null})
  introFetch={controller,promise}
 }
 const stopVoice=()=>{voiceController?.abort();voiceController=null;try{voiceSource?.stop()}catch{}voiceSource=null;steadyMusic()}
 async function playVoice(href,{terminal=false,opening=false}={}){
  if(id!=='passenger'||dead||muted||suspended||(!opening&&!lit()))return false
  if(!terminal&&(voiceSource||voiceController||(ctx&&ctx.currentTime-lastVoice<2.8)))return false
  let url
  try{
   const base=new URL('../../',import.meta.url)
   url=new URL(href,document.baseURI)
   if(url.origin!==base.origin||!url.pathname.match(/\/audio\/city-v4\/voice(?:-[a-zA-Z0-9]+)?\/[a-zA-Z0-9_-]+\.mp3$/)||url.search||url.hash)return false
  }catch{return false}
  if(opening&&(terminal||url.href!==introVoiceUrl||phase!=='playing'))return false
  if(terminal){
   if(phase!=='result'||!(/\/warehouse-serge-(?:win|nok)\.mp3$/).test(url.pathname))return false
   stopVoice()
  }
  const own=nonce, controller=new AbortController();voiceController=controller
  try{
   if(opening&&!await ready())return false
   if(own!==nonce||controller.signal.aborted||!lit()||(opening&&phase!=='playing'))return false
   const bytes=(opening&&(introBytes??await introFetch?.promise))||await voiceBytes(url.href,controller.signal)
   if(!bytes||own!==nonce||controller.signal.aborted||!lit())return false
   // Decoding consumes the ArrayBuffer in WebAudio.
   const samples=await ctx.decodeAudioData(opening?bytes.slice(0):bytes)
   if(own!==nonce||controller.signal.aborted||!lit()||samples.duration>6||(opening&&phase!=='playing'))return false
   const src=ctx.createBufferSource(), gain=ctx.createGain();gain.gain.value=.60
   src.buffer=samples;src.connect(gain);gain.connect(group.voice??group.sfx);voiceSource=src;lastVoice=ctx.currentTime;steadyMusic();report('voice-on',{duration:samples.duration,opening})
   src.onended=()=>{if(voiceSource===src){voiceSource=null;steadyMusic();report('voice-ended')}src.disconnect();gain.disconnect()}
   src.start();return true
  }catch{return false}
  finally{if(voiceController===controller)voiceController=null}
 }
 function setArrangement(next){
  if(id!=='passenger'||!Number.isInteger(next)||next<0||next>2)return false
  if(next===arrangement)return true
  arrangement=next
  if(loop?.adaptive){
   for(const [i,row] of loop.sources.entries())if(row)setEnv(row.mix.gain,warehouseMix[next][i],ctx.currentTime,.27)
  }
  report('warehouse-arrangement',{arrangement:next,weights:[...warehouseMix[next]],live:!!loop})
  return true
 }
 function stopLoop({save=false,abort=true,instant=false}={}){
  if(abort&&loopRequest){loopRequest.controller.abort();loopRequest=null}
  if(!loop)return
  const row=loop;loop=null;const t=ctx.currentTime
  if(save)offset=(row.offset+t-row.started)%row.duration
  if(!instant)setEnv(row.env.gain,0,t,.026)
  for(const s of row.sources)if(s){
   try{
    if(instant){s.src.stop();s.src.disconnect();s.mix.disconnect()}
    else s.src.stop(t+.14)
   }catch{}
  }
  report('music-stop',{instant})
 }
 function runLoop(){
  if(!lit()||loop||loopRequest||!desired())return
  const key=id,token=nonce,adaptive=key==='passenger'
  const make=buffers=>{
   if(!lit()||key!==id||token!==nonce||loop||!desired()||!buffers[0])return
   const env=ctx.createGain(),t=ctx.currentTime+.012,d=buffers[0].duration
   const pos=((offset%d)+d)%d
   env.gain.value=0;env.gain.setTargetAtTime(desired()*(voiceSource?.46:1),t,.15)
   env.connect(group.music)
   let active=0
   const sources=buffers.map((buffer,i)=>{
    if(!buffer||Math.abs(buffer.duration-d)>.003)return null
    const src=ctx.createBufferSource(),mix=ctx.createGain()
    src.buffer=buffer;src.loop=true
    // Identical start time, offset and loop period for every layer.
    src.loopStart=0;src.loopEnd=d
    mix.gain.value=adaptive?warehouseMix[arrangement][i]:1
    src.connect(mix);mix.connect(env);active++
    src.onended=()=>{src.disconnect();mix.disconnect();if(--active===0)env.disconnect()}
    return {src,mix}
   })
   loop={sources,env,started:t,offset:pos,duration:d,adaptive};for(const row of sources)row?.src.start(t,pos)
   report('music-start',{sources:active,adaptive,arrangement,offset:pos,when:t,duration:d})
  }
  if(cache.has(key)){
   const buffers=cache.get(key);cache.delete(key);cache.set(key,buffers);make(buffers);return
  }
  const controller=new AbortController(), request={controller}
  loopRequest=request
  const context=ctx
  const fitWarehouse=buffer=>{
   // Vorbis granule positions are exact, but decodeAudioData implementations
   // occasionally return trailing encoder frames. Use one sample-count grid.
   const length=Math.round(buffer.sampleRate*(1137778/32000))
   if(Math.abs(length-buffer.length)>buffer.sampleRate/8)return null
   if(length===buffer.length)return buffer
   const target=context.createBuffer(buffer.numberOfChannels,length,buffer.sampleRate)
   for(let c=0;c<buffer.numberOfChannels;c++){
    const from=buffer.getChannelData(c), to=target.getChannelData(c)
    to.set(from.subarray(0,length))
    if(from.length<length){
     const taper=Math.min(from.length,Math.round(buffer.sampleRate*.009))
     for(let i=0;i<taper;i++)to[from.length-taper+i]*=1-(i+1)/taper
    }
   }
   return target
  }
  const load=async path=>{
   const url=new URL(path,import.meta.url), response=await fetch(url,{signal:controller.signal})
   if(!response.ok||+(response.headers.get('content-length')??0)>450000)return null
   const bytes=await response.arrayBuffer()
   if(bytes.byteLength>450000||controller.signal.aborted)return null
   const buffer=await context.decodeAudioData(bytes)
   return buffer.duration>=8&&buffer.duration<=40?(adaptive?fitWarehouse(buffer):buffer):null
  }
  const paths=adaptive?warehouseScore.map(t=>'./assets/soundscape/'+t+'.ogg'):['./assets/sound69/'+key+'.ogg']
  void (async()=>{
   try{
    const buffers=await Promise.all(paths.map(p=>load(p).catch(()=>null)))
    if(controller.signal.aborted||dead||context!==ctx||!buffers[0])return
    cache.set(key,buffers)
    if(cache.size>2)cache.delete(cache.keys().next().value)
    make(buffers)
   }catch{/* Missing optional score must not interrupt play or SFX. */}
   finally{if(loopRequest===request)loopRequest=null}
  })()
 }
 function hardStop(){
  for(const s of [...live]){
   try{s.src.stop();s.src.disconnect();s.env.disconnect()}catch{}
   live.delete(s)
  }
 }
 const ungroup=()=>{if(group){for(const node of Object.values(group))try{node.disconnect()}catch{}group=null}}
 const apply=()=>{
  if(!group||!ctx)return
  const t=ctx.currentTime
  for(const key of ['master','music','sfx','voice','ui']){
   const v=clamp(settings[key],volumes[key])
   const val=key==='master'?(muted||suspended?0:v):v*(host?(muted||suspended?0:clamp(settings.master,volumes.master)):1)
   setEnv(group[key].gain,val,t,.024)
  }
 }
 async function ready(){
  if(dead)return false
  if(muted)return true // deliberate silence does not block the countdown
  if(ctx?.state==='running'&&group){runLoop();return true}
  if(pending)return pending
  pending=(async()=>{
   try{
    if(!ctx){
     if(host){
      if(host.unlock&&await host.unlock()===false)return false
      if(dead)return false
      const port=await host.getAudioPorts?.()
      if(!port?.context||!port.music||!port.sfx||dead)return false
      ctx=port.context
      group={master:ctx.createGain(),music:ctx.createGain(),sfx:ctx.createGain(),voice:ctx.createGain(),ui:ctx.createGain(),musicPort:ctx.createGain(),sfxPort:ctx.createGain()}
      group.music.connect(group.musicPort);group.sfx.connect(group.sfxPort)
      group.musicPort.connect(port.music);group.sfxPort.connect(port.sfx)
      group.voice.connect(port.voice??port.sfx);group.ui.connect(port.ui??port.sfx)
     }else{
      const C=opts.AudioContext??globalThis.AudioContext??globalThis.webkitAudioContext
      if(!C)return false
      owned=true;ctx=new C()
      const guard=ctx.createDynamicsCompressor()
      guard.threshold.value=-16;guard.knee.value=12;guard.ratio.value=8
      group={master:ctx.createGain(),music:ctx.createGain(),sfx:ctx.createGain(),voice:ctx.createGain(),ui:ctx.createGain(),guard}
      group.music.connect(group.master);group.sfx.connect(group.master);group.voice.connect(group.master);group.ui.connect(group.master)
      group.master.connect(guard);guard.connect(ctx.destination)
     }
     group.master.gain.value=muted||suspended?0:clamp(settings.master,volumes.master)
     group.music.gain.value=clamp(settings.music,volumes.music)*(host?group.master.gain.value:1)
     group.sfx.gain.value=clamp(settings.sfx,volumes.sfx)*(host?group.master.gain.value:1)
     for(const k of ['voice','ui'])group[k].gain.value=clamp(settings[k],volumes[k])*(host?group.master.gain.value:1)
    }
    if(ctx.state!=='running')await ctx.resume()
    if(dead||ctx?.state!=='running')return false
    runLoop();return true
   }catch{
    hardStop();ungroup();cache.clear();oneShots.clear()
    if(owned&&ctx?.state!=='closed')try{await ctx.close()}catch{}
    ctx=null;owned=false;return false
   }
  })()
  try{return await pending}finally{pending=null}
 }
 function setPhase(next){
  phase=phases.has(next)?next:'ready'
  if(desired()){steadyMusic();runLoop()}
  else stopLoop({save:true,instant:next==='countdown'||next==='review'})
 }
 function note(midi,when,duration,amount,tone='soft',attack=.029,bank='sfx'){
  if(!lit()||live.size>=25)return
  const env=ctx.createGain(),src=ctx.createOscillator(),finish=when+duration
  const vol=Math.max(.001,amount)
  src.type=tone==='felt'?'triangle':'sine';src.frequency.setValueAtTime(hz(midi),when)
  attack=Math.min(attack,duration*.43)
  env.gain.setValueAtTime(.00012,when);env.gain.exponentialRampToValueAtTime(vol,when+attack)
  env.gain.exponentialRampToValueAtTime(.00012,finish)
  src.connect(env);env.connect(group[bank]??group.sfx)
  const s={src,env};live.add(s)
  src.onended=()=>{live.delete(s);try{src.disconnect();env.disconnect()}catch{}}
  try{src.start(when);src.stop(finish+.018)}catch{src.onended()}
 }
 function material(role, when){
  if(live.size>=18)return false
  // Cycling instead of random reroll guarantees no immediate duplicate sample.
  const variant=((priorVariant.get(role)??-1)+1)%3
  const key=role+variant
  let buffer=oneShots.get(key)
  if(!buffer){
   const foley=renderMaterial(role,variant)
   if(!foley)return false
   buffer=ctx.createBuffer(1,foley.length,materialSampleRate);buffer.copyToChannel(foley,0)
   oneShots.set(key,buffer)
   if(oneShots.size>30)oneShots.delete(oneShots.keys().next().value)
  }
  priorVariant.set(role,variant)
  const src=ctx.createBufferSource(),env=ctx.createGain(), snapshotBank=group.sfx
  src.buffer=buffer
  // Action textures are intentionally subordinate to cue and voice intelligibility.
  env.gain.value=(voiceSource?.42:1)*.28
  src.connect(env);env.connect(snapshotBank)
  const row={src,env};live.add(row)
  src.onended=()=>{live.delete(row);src.disconnect();env.disconnect()}
  try{src.start(when)}catch{src.onended();return false}
  report('material',{role,variant})
  return true
 }
 function close(){
  nonce++;id=null;phase='ready';offset=0;duckUntil=0;lastVoice=-Infinity;arrangement=0;musicChoice=null;focusQuiet=false;trail.clear()
  stopLoop();stopVoice();introFetch?.controller.abort();introFetch=null;introBytes=null
  try{hardStop()}finally{
   const release=releaseDuck;releaseDuck=null
   try{release?.()}catch{}
  }
 }
 function open(next,{deferUnlock=false,music=null}={}){
  close()
  if(dead||!known(next))return false
  id=next;phase='loading';musicChoice=typeof music==='boolean'?music:null
  try{const release=host?.acquireCityDuck?.(.36)
   if(typeof release==='function')releaseDuck=release
  }catch{}
  const token=++nonce
  if(lit())runLoop()
  else if(!muted&&!deferUnlock)void ready().then(ok=>{if(ok&&token===nonce&&id===next)runLoop()})
  return true
 }
 function sound(kind,value){
  if(kind==='start')setPhase('playing')
  if(kind==='win'||kind==='lose')setPhase('result')
  if(!lit())return false
  // Hover/focus are not necessary to understand any trial.
  if(kind==='hover'||kind==='focus')return false
  const now=ctx.currentTime+.012
  if(materialRoles.has(kind)){
   if(now-(trail.get(kind)??-Infinity)<(materialGap[kind]??.22))return false
   if((kind==='wh-urgent'||kind==='wh-ship')&&!voiceSource)accentMusic(.37,.56)
   if(!material(kind,now))return false
   trail.set(kind,now);return true
  }
  const role=Object.hasOwn(roles,kind)?roles[kind]:'contact'
  if(role==='time-count'&&(!Number.isInteger(value)||value<1||value>4))return false
  if(now-(trail.get(role)??-Infinity)<(cooldowns[role]??.45))return false
  if((role==='contact'||role==='move'||role==='hover')&&now-(trail.get('quiet')??-Infinity)<.076)return false
  if(role==='contact'||role==='move'||role==='hover')trail.set('quiet',now)
  const row=notes[id], n=row[1], h=row[2], q=row[0]
  const motif=(pitches,{gap=.17,level=.10,length=.43}={})=>{
   for(const [i,p] of pitches.entries())note(p,now+i*gap,length,level*(1-i*.11),i===0?'felt':'soft',.037)
  }
  if(role==='ui-click'){note(n,now,.13,.048,'felt',.032,'ui')}
  else if(role==='rune'){
   const i=Number(value)
   if(!Number.isInteger(i)||i<0||i>5)return false
   const x=notes.magic[i]
   // Stable, distinct pitch identities. Warm fifth at low level, no HF alert.
   accentMusic(.37,.42);note(x,now,.53,.133,'soft',.048);note(x+7,now+.017,.41,.026,'soft',.061)
  }else if(role==='tick'){
   const i=Number(value)
   note(i===1?h:n,now,.19,.037,'soft',.035)
  }else if(role==='win'){accentMusic(.95,.50);motif([q,h,row[4],row[5]],{level:.105,gap:.19,length:.57})}
  else if(role==='lose'){accentMusic(.78,.56);motif([h,n,q],{level:.082,gap:.19,length:.51})}
  else if(role==='reveal'||role==='round'){motif([q,h,row[4]],{level:.055,gap:.12,length:.37})}
  else if(role==='start'){accentMusic(.47,.67);motif([q,h,n+12],{level:.072,gap:.14,length:.35})}
  else if(role==='open'){motif([q,h],{level:.039,gap:.12,length:.31})}
  else if(role==='success'){motif([n,h],{level:.071,gap:.086,length:.29})}
  else if(role==='fault'){accentMusic(.32,.68);motif([n,q-5],{level:.063,gap:.095,length:.30})}
  else if(role==='time-low'){
   // An easily separated descending pair. One cue, not a second countdown.
   accentMusic(.58,.42)
   note(row[4],now,.26,.092,'felt',.046)
   note(h,now+.19,.36,.078,'soft',.049)
  }
  else if(role==='time-count'){
   note(value===1?q:h,now,.16,.042,'soft',.037)
  }
  else if(role==='warning'){accentMusic(.44,.55);note(n,now,.28,.073);note(h,now+.093,.37,.056)}
  else if(role==='motor'){note(37,now,.34,.026,'felt',.070);note(49,now+.042,.27,.019,'soft',.075)}
  else if(role==='grip'){note(46,now,.20,.060,'felt',.030);note(58,now+.028,.11,.016)}
  else if(role==='impact'){note(41,now,.25,.075,'soft',.042);note(53,now+.018,.17,.020,'felt')}
  else if(role==='scan'){note(68,now,.17,.041);note(75,now+.079,.19,.036)}
  else if(role==='hit'){note(h,now,.25,.079,'soft',.033);note(q-12,now+.014,.21,.028,'felt',.04)}
  else if(role==='dodge'){note(q,now,.17,.033);note(n,now+.052,.20,.030)}
  else if(role==='hover'){note(h,now,.10,.018,'soft',.036)}
  else if(role==='move'){note(q,now,.17,.043,'felt',.026)}
  else {
   const x=Number.isInteger(value)&&value>=0&&value<6?row[value]:n
   note(x,now,.145,.045,'soft',.027)
  }
  trail.set(role,now);report('cue',{role,...(role==='rune'||role==='tick'||role==='time-count'?{value}:{})})
  return true
 }
 function muteState(){
  apply()
  if(muted||suspended){stopLoop({save:true});hardStop();stopVoice()}
  else {runLoop();steadyMusic()}
 }
 return {ready,open,warmWarehouseIntro,setPhase,setArrangement,setMusicChoice,setFocusQuiet,globalMusicEnabled,refreshMusicGate,setCapture(fn){capture=typeof fn==='function'?fn:null},sound,playVoice,stopVoice,close,
  setSuspended(on){suspended=!!on;muteState()},
  setMute(on){muted=!!on;muteState()},
  setVolumes(values){for(const k of Object.keys(volumes))if(Number.isFinite(values?.[k]))settings[k]=clamp(values[k]);apply();refreshMusicGate()},
  async dispose(){
   if(dead)return
   dead=true;stopLoop({instant:true});close();ungroup();cache.clear();oneShots.clear();priorVariant.clear()
   const c=ctx;ctx=null
   if(owned&&c?.state!=='closed')try{await c.close()}catch{}
  },debug(){return{active:id,muted,suspended,phase,owned,arrangement,musicLayers:loop?.sources?.filter(Boolean).length??0,musicChoice,focusQuiet,musicGlobal:globalMusicEnabled(),scoreGain:desired(),scheduled:live.size,ready:ctx?.state==='running',loop:!!loop,pendingLoop:!!loopRequest,cache:cache.size,disposed:dead}}
 }
}
