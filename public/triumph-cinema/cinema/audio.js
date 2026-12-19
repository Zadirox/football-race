/** Phase C.1 original audio transport. No audio context or request is created by import. */
const CUES=Object.freeze({
 professional:['gate','latch','open','settle','field'],
 master:['rail-left','rail-right','open','crowd','settle'],
 elite:['rotor','bolt','detent','open','settle'],
 legend:['rotor','petals','open','fanfare','crowd','settle'],
 santa:['lamp-1','lamp-2','lamp-3','lamp-4','lamp-5','ribbon','rotor','latch','open','snow','settle','winter-reflection'],
});
// Levels are fractions of the unchanged Phase C bus ceilings. Depth comes
// from dynamic contrast, not a louder master or borrowed crowd recording.
const MIX=Object.freeze({
 professional:{
  ambience:[[0,.82],[.83,.82],[1.41,.30],[1.71,.23],[2.12,.91],[3.58,.81],[4.12,.64]],
  score:[[0,.85],[.98,.65],[1.38,.22],[1.78,.21],[2.22,.71],[3.30,.51],[4.12,.34]]},
 master:{
  ambience:[[0,.76],[1.34,.66],[1.58,.18],[1.75,.24],[2.40,.77],[3.27,.91],[4.62,.65]],
  score:[[0,.85],[1.35,.76],[1.60,.31],[1.83,.43],[2.54,.92],[3.52,.72],[4.62,.48]]},
 elite:{
  ambience:[[0,.81],[1.25,.78],[1.61,.39],[2.03,.22],[2.109,.12],[2.20,.12],[2.76,.73],[4.10,.66],[5.13,.53]],
  score:[[0,.82],[1.50,.62],[1.85,.32],[2.109,.095],[2.20,.095],[2.57,.70],[4.16,.52],[5.13,.42]]},
 legend:{
  ambience:[[0,.72],[1.76,.72],[2.35,.51],[2.81,.16],[2.997,.15],[3.37,.60],[3.93,.99],[5.25,.87],[5.68,.64]],
  score:[[0,.91],[1.83,.84],[2.48,.46],[2.86,.19],[3.12,.57],[3.43,.30],[3.48,.10],[5.37,.10],[5.68,.12]]},
 santa:{
  ambience:[[0,.66],[1.29,.66],[2.90,.30],[3.22,.27],[3.68,.82],[4.73,.65],[5.55,.60],[6.48,.67]],
  score:[[0,.74],[1.38,.68],[2.34,.47],[3.12,.25],[3.65,.71],[4.60,.60],[5.30,.30],[6.14,.35],[6.48,.24]]}
});
const TARGET_UPGRADE=new Set(['master','elite','legend']);
const clip=(n,lo,hi)=>Math.min(hi,Math.max(lo,Number.isFinite(+n)?+n:lo));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export function createAudio({
 tier,volume=1,muted=false,adapter,baseURL=new URL('../audio/',import.meta.url),upgrade=false,context:commonContext
}={}){
 const safeTier=Object.hasOwn(CUES,tier)?tier:'professional';
 const addr=new URL(baseURL,import.meta.url).href.replace(/\/?$/,'/');
 const acCtor=globalThis.AudioContext||globalThis.webkitAudioContext;
 const controller=new AbortController();
 const cache=new Map(),fetches=new Map(),running=new Map(),once=new Set();
 const caps={ambience:.67,score:.77,mechanics:.78,accent:.79,upgrade:.83};
 const factory=new Set, retiring=new Set;const bus={};
 let ctx=null,master=null,resumePending=null,preparePending=null,restore=null,disposed=false,blocked=false;
 let armed=false,ready=false,loading=false,failed=0,mode='idle',origin=0,offset=0;
 let capDest=null, script=null, mixArmed=false;
 const scheduled=new Map();
 volume=clip(volume,0,1);muted=!!muted;
 const role=id=>id==='ambience'?'ambience':id==='music'?'score':id==='upgrade'?'upgrade':/^(crowd|field|fanfare|lamp-|winter-reflection)/.test(id)?'accent':'mechanics';
 const captureAddr=id=>new URL((id==='upgrade'&&!TARGET_UPGRADE.has(safeTier)?id:safeTier+'/'+id)+'.ogg',addr);
 function gain(param,value,tc=.024){
   if(!ctx)return;
   try{param.cancelScheduledValues(ctx.currentTime);param.setTargetAtTime(value,ctx.currentTime,tc);}catch{}
 }
 function init(){
   if(ctx)return true;
   if(disposed||(!acCtor&&!commonContext))return false;
   try{
    ctx=commonContext||new acCtor({latencyHint:'interactive'});
    master=ctx.createGain();master.gain.value=muted?0:volume;
    const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-11;limiter.knee.value=9;limiter.ratio.value=5;limiter.attack.value=.007;limiter.release.value=.14;
    master.connect(limiter);limiter.connect(ctx.destination);
    factory.add(master);factory.add(limiter);
    for(const [id,value] of Object.entries(caps)){
     const g=ctx.createGain();g.gain.value=value;g.connect(master);factory.add(g);bus[id]=g;
    }
    return true;
   }catch{return false;}
 }
 function playing(){return mode==='playing'||mode==='selection'||mode==='upgrade';}
 function audible(horizon=0){
  if(ctx?.state!=='running'||volume<=0||muted||!playing())return false;
  const now=ctx.currentTime;
  for(const rec of running.values())if(rec.at<=now+horizon+.001)return true;
  return false;
 }
 const detach=()=>{
   if(!restore)return;
   const fn=restore;restore=null;try{fn({seconds:.30});}catch{}
 };
 function duck(){
   if(restore||!audible(.28)||mode==='selection'||!adapter?.duck)return;
   try{
    const token=adapter.duck({gain:.32,seconds:.22});
    restore=typeof token==='function'?token: typeof token?.restore==='function'?(opt)=>token.restore(opt):((opt)=>adapter?.restore?.(opt));
   }catch{}
 }
 function unlock(){
   if(disposed||!init())return Promise.resolve(false);
   if(ctx.state==='running'){armed=true;blocked=false;refresh();return Promise.resolve(true);}
   if(resumePending)return resumePending;
   // Call resume synchronously in the gesture. Some browsers don't reject while blocked:
   // resolve our caller promptly, while still observing late success safely.
   let resume;
   try{resume=ctx.resume();}catch {blocked=true;return Promise.resolve(false);}
   resumePending=Promise.race([
     Promise.resolve(resume).then(()=>{
      if(disposed||ctx.state!=='running')return false;
      armed=true;blocked=false;refresh();return true;
     },()=>{blocked=true;return false;}),
     wait(550).then(()=>{if(!disposed&&ctx.state!=='running')blocked=true;return !disposed&&ctx.state==='running';}),
   ]).finally(()=>{resumePending=null;});
   return resumePending;
 }
 function load(id){
   if(fetches.has(id))return fetches.get(id);
   const p=(async()=>{
    try{
     const r=await fetch(captureAddr(id),{signal:controller.signal});
     if(!r.ok)throw new Error('Audio HTTP '+r.status);
     const data=await r.arrayBuffer();
     if(disposed||!ctx)return null;
     const b=await ctx.decodeAudioData(data);
     if(!disposed){cache.set(id,b);if(id==='ambience'||id==='music')refresh();else armScript();}
     return b;
    }catch{if(!disposed)failed++;return null;}
   })();
   fetches.set(id,p);return p;
 }
 function prepare(){
   if(disposed)return Promise.resolve(false);
   if(preparePending)return preparePending;
   if(!init())return Promise.resolve(false);
   loading=true;
   // Current tier only. Upgrade accent is fetched only for prepared upgrade paths
   // (or on cue when unprepared, without late playback).
   preparePending=Promise.all(['ambience','music',...CUES[safeTier],...(upgrade?['upgrade']:[])].map(load))
    .then(()=>{loading=false;ready=!disposed&&cache.size>0;return ready;});
   return preparePending;
 }
 function end(id,rec){
    if(running.get(id)===rec)running.delete(id);retiring.delete(rec);
    try{rec.source.disconnect();rec.gain.disconnect();}catch{}
 }
 function kill(id,fade=.045){
    const rec=running.get(id);
    if(!rec)return;
    running.delete(id);retiring.add(rec);
    try{
     if(!fade){rec.source.stop();end(id,rec);return;}
     gain(rec.gain.gain,0,fade*.23);
     rec.source.stop(ctx.currentTime+fade);
    }catch{end(id,rec);}
 }
 function stopFades(){
   for(const r of [...retiring]){try{r.source.stop();}catch{};end('',r);}
 }
 function play(id,atOffset=0,delay=0){
   const b=cache.get(id);if(disposed||!armed||ctx?.state!=='running'||!b||running.has(id))return false;
   const source=ctx.createBufferSource(),g=ctx.createGain();
   source.buffer=b;source.loop=id==='ambience';g.gain.value=id==='ambience'||id==='music'?0:1;
   let from=source.loop?atOffset%b.duration:atOffset;
   if(from>=b.duration-.002){source.disconnect();g.disconnect();return false;}
   source.connect(g);g.connect(bus[role(id)]);
   const rec={source,gain:g,at:ctx.currentTime+delay};running.set(id,rec);
   source.onended=()=>end(id,rec);
   try{
    source.start(rec.at,Math.max(0,from));
    if(id==='ambience'||id==='music')gain(g.gain,1,id==='ambience'?.07:.038);
    return true;
   }catch{end(id,rec);return false;}
 }
 function elapsed(){return playing()?Math.max(0,ctx?ctx.currentTime-origin:offset):offset;}
 function refresh(){
   if(!playing()||!ctx||!armed||ctx.state!=='running')return;
   if(mode==='upgrade'){armScript();return;}
   const t=elapsed();
   play('ambience',t);if(mode!=='selection'){applyMix(t);play('music',t);armScript();}
   duck();
 }
 // Continuous musical envelopes are resumed at the current score offset.
 // gain ramps are already inside the audio clock; render stalls cannot queue them late.
 function applyMix(t){
  if(mixArmed||!ctx||mode!=='playing')return;
  mixArmed=true;const now=ctx.currentTime;
  for(const name of ['ambience','score']){
   const points=MIX[safeTier][name],p=bus[name].gain;
   const i=points.findIndex(e=>e[0]>t);
   let v=points.at(-1)[1];
   if(i===0)v=points[0][1];
   else if(i>0){const [s,a]=points[i-1],[u,b]=points[i];v=a+(b-a)*clip((t-s)/(u-s),0,1);}
   p.cancelScheduledValues(now);
   p.setValueAtTime(v*caps[name],now);
   if(i>=0)for(const [at,value] of points.slice(i))p.linearRampToValueAtTime(value*caps[name],now+at-t);
  }
 }
 // The same shot plan drives visuals. Schedule against AudioContext's clock, not
 // slow RAF callbacks. Time-offset resumes never replay cues in the past.
 function armScript(){
  if(!script||disposed||!armed||ctx?.state!=='running'||volume<=0||muted||!['playing','upgrade'].includes(mode))return;
  const now=ctx.currentTime;
  for(const entry of script){
   if(scheduled.has(entry.id)||!cache.has(entry.id))continue;
   const stamp=origin+entry.at, d=stamp-now;
   if(d<-.095){scheduled.set(entry.id,stamp);continue;}
   if(!play(entry.id,Math.max(0,-d),Math.max(0,d)))continue;
   scheduled.set(entry.id,Math.max(now,stamp));

  }
  duck();
 }
 function unschedule(rewind=false){
  if(!ctx)return;
  for(const [id,stamp] of scheduled){
   const future=stamp>ctx.currentTime+.002;
   if(future&&rewind)scheduled.delete(id);
   if(!future)once.add(id);
   kill(id,future?0:.095);
  }

 }
 function schedule(cues){
  if(disposed||!Array.isArray(cues))return false;
  script=cues.filter(e=>Number.isFinite(e.at)&&e.at>=0&&(e.id==='upgrade'||CUES[safeTier].includes(e.id)));
  armScript();return true;
 }
 function start(time=0){
   if(disposed)return false;
   if(playing())return false;
   script=null;scheduled.clear();mixArmed=false;stopFades();if(!ctx)init();mode='playing';offset=Math.max(0,+time||0);origin=(ctx?.currentTime||0)-offset;
   if(ctx)for(const [id,v] of Object.entries(caps))gain(bus[id].gain,v,.027);
   prepare();refresh();return true;
 }
 function startUpgrade(){
   if(disposed||playing())return false;
   if(!ctx)init();script=null;scheduled.clear();origin=ctx?.currentTime||0;mode='upgrade';return true;
 }
 function cue(id){
   if(disposed||(mode!=='playing'&&!(mode==='upgrade'&&id==='upgrade'))||once.has(id)||scheduled.has(id)||(!CUES[safeTier].includes(id)&&id!=='upgrade'))return false;
   once.add(id);
   if(!cache.has(id)){if(id==='upgrade'&&ctx)load(id);return false;}
   if(muted||!volume)return false;
   const ok=play(id,0);
   if(ok)duck();
   // An authored short hold precedes Elite's opening. It's a foley-space breath,
   // not a transport pause: score and ambience briefly dim, then recover.
   if(ok&&safeTier==='elite'&&id==='detent'){
    for(const k of ['ambience','score']){
      const p=bus[k].gain;gain(p,caps[k]*.13,.011);p.setTargetAtTime(caps[k],ctx.currentTime+.09,.07);
    }
   }
   if(ok&&safeTier==='legend'&&id==='fanfare')gain(bus.score.gain,.08,.05);
   return ok;
 }
 function stop({keepDucking=false}={}){
   if(disposed)return;
   unschedule();scheduled.clear();script=null;mode='idle';offset=0;once.clear();
   for(const id of [...running.keys()])kill(id);
   if(!keepDucking)detach();
 }
 function handoff(time=0){
   if(disposed)return false;
   stop({keepDucking:true});return start(time);
 }
 let pausedMode=null;
 function pause(){
   if(disposed||!playing())return false;
   offset=elapsed();pausedMode=mode;unschedule(true);mixArmed=false;mode='paused';
   for(const id of [...running.keys()])kill(id);
   detach();return true;
 }
 function resume(){
   if(disposed||mode!=='paused')return false;
   stopFades();mode=pausedMode||'playing';origin=(ctx?.currentTime||0)-offset;pausedMode=null;
   refresh();return true;
 }
 function settle(){
   if(disposed||mode==='selection')return false;
   if(mode==='idle'&&ctx)origin=ctx.currentTime;
   unschedule();scheduled.clear();script=null;mode='selection';
   for(const id of [...running.keys()])if(id!=='ambience')kill(id,.19);
   if(ctx)gain(bus.ambience.gain,.045,.080);
   refresh();detach();return true;
 }
 function setMuted(v){
   muted=!!v;if(ctx)gain(master.gain,muted?0:volume,.017);
   if(muted){unschedule(true);for(const id of [...running.keys()])if(id!=='ambience'&&id!=='music')kill(id);detach();}
   else {refresh();armScript();duck();}
 }
 function setVolume(v){
   volume=clip(v,0,1);if(ctx)gain(master.gain,muted?0:volume,.024);
   if(!volume){unschedule(true);detach();}else {armScript();duck();}
 }
 function status(){
   const state=disposed?'disposed': mode==='paused'?'paused':audible()?'playing':blocked?'blocked':
    !ctx||(!loading&&!cache.size&&preparePending)?(preparePending?'unavailable':'idle'):loading?'loading':ready?'ready':'idle';
   return{state,muted,volume,playing:audible(),ready,cues:[...new Set([...once,...[...scheduled].filter(([,at])=>at<=(ctx?.currentTime??0)).map(([id])=>id)])],scheduled:[...scheduled.keys()],failed,context:ctx?.state||'none'};
 }
 function createCaptureStream(){
   if(!init()||!ctx.createMediaStreamDestination)return null;
   if(!capDest){capDest=ctx.createMediaStreamDestination();[...factory][1].connect(capDest);factory.add(capDest);}
   return capDest.stream;
 }
 function dispose(){
   if(disposed)return;
   detach();disposed=true;controller.abort();stopFades();
   for(const id of [...running.keys()])kill(id,0);
   for(const n of factory){try{n.disconnect();}catch{}}
   for(const t of capDest?.stream.getTracks()||[])t.stop();
   factory.clear();cache.clear();fetches.clear();once.clear();
   if(ctx&&!commonContext&&ctx.state!=='closed')try{ctx.close().catch(()=>{});}catch{}
 }
 return {prepare,unlock,start,startUpgrade,handoff,schedule,cue,settle,stop,pause,resume,setVolume,setMuted,status,createCaptureStream,dispose};
}
