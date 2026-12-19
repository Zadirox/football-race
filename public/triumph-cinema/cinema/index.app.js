import * as T from '../vendor/three/build/three.module.js';
import {GLTFLoader} from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {createGate,normalizeRequest,TIERS,CHOICES} from './contract.js';
import {PLANS,shot,frameAt} from './director.js';
import {createFX} from './fx.js';
import {createSet} from './sets.js';
import {createUpgrade,createSceneryShift,UPGRADE_SECONDS,UPGRADE_TITLE} from './upgrade.js';
import {createAudio} from './audio.js';
import {createInterior} from './interior-c2.js';
export {TIERS,CHOICES,normalizeRequest};

const lerp=T.MathUtils.lerp, clamp=T.MathUtils.clamp;
const assetsHome=new URL('../',import.meta.url);
const systemReduce=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
const lightweight=()=>((navigator.deviceMemory??8)<=4 || (navigator.hardwareConcurrency??8)<=4 ||
                       globalThis.matchMedia?.('(max-width: 700px)').matches);
const makeURL=(base,part)=>new URL(part,base).href;
function freeObject(raw){
 const g=new Set(),m=new Set(),t=new Set(),images=new Set();
 raw.traverse(o=>{if(o.geometry)g.add(o.geometry);if(o.material)for(const d of Array.isArray(o.material)?o.material:[o.material])m.add(d);});
 for(const d of m){for(const x of Object.values(d))if(x?.isTexture)t.add(x);d.dispose();}
 for(const x of t){if(x.source?.data?.close)images.add(x.source.data);x.dispose();}
 for(const x of images)x.close();for(const x of g)x.dispose();
 raw.removeFromParent();
}
async function fetchModel(url,signal,priority='auto'){
 const r=await fetch(url,{signal,credentials:'same-origin',priority});
 if(!r.ok)throw Error('GLB HTTP '+r.status);
 return r.arrayBuffer();
}
// Caller owns abort and lifetime; no global model cache or second-tier prefetch.
export function preloadFinalChest(tier,signal){
 if(!Object.hasOwn(TIERS,tier))return Promise.reject(new Error('Unknown chest tier'));
 return fetchModel(makeURL(assetsHome,'models/'+tier+'.glb'),signal,'high');
}
async function loadChest(tier,base,signal,bytes,mark){
 const url=makeURL(base,'models/'+tier+'.glb');
 const a=await (bytes??fetchModel(url,signal));
 mark?.('bytes');
 if(signal.aborted)throw new DOMException('Показ закрыт','AbortError');
 const glb=await new GLTFLoader().parseAsync(a,new URL('.',url).href);
 mark?.('parsed');
 const raw=glb.scene, group=new T.Group();group.add(raw);
 function abandon(){freeObject(raw);group.removeFromParent();}
 if(signal.aborted){abandon();throw new DOMException('Показ закрыт','AbortError');}
 const open=glb.animations.find(c=>c.name.toLowerCase()==='open');
 const close=glb.animations.find(c=>c.name.toLowerCase()==='close');
 if(!open||!close){abandon();throw Error('Не найдены Open/Close');}
 const mixer=new T.AnimationMixer(raw);
 const action=mixer.clipAction(open).reset().setLoop(T.LoopOnce,1);
 action.clampWhenFinished=true;action.play();action.paused=true;
 function pose(t){action.time=clamp(t,0,open.duration);mixer.update(0);group.updateMatrixWorld(true);}
 pose(0);
 const box=new T.Box3().setFromObject(raw,true);
 const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
 if(box.isEmpty()||!Number.isFinite(size.x)||size.x<=0){mixer.stopAllAction();mixer.uncacheRoot(raw);abandon();throw Error('Пустая геометрия');}
 const k=3.25/size.x;group.scale.setScalar(k);group.position.set(-center.x*k,-box.min.y*k,-center.z*k);
 const nodes=new Map(),lights=new Map(),gems=new Map();
 raw.traverse(o=>{
  if(o.name)nodes.set(o.name,o);
  if(o.isMesh){o.castShadow=!o.material?.transparent;o.receiveShadow=true;}
  for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){
    const j=Number(m.userData.garlandIndex);
    if(tier==='santa'&&m.userData.garlandControlled&&j>=1&&j<=5&&!lights.has(j)){
     lights.set(j,{m,base:m.emissiveIntensity});m.emissiveIntensity=0;
    }
    if(tier==='elite'&&m.emissiveIntensity>0&&/amethyst.*controllable/i.test(m.name))gems.set(m,m.emissiveIntensity);
  }
 });
 const v=new Map();
 function anchor(name){
  const n=nodes.get(name);if(!n)return null;
  let p=v.get(name);if(!p)v.set(name,p=new T.Vector3());
  return n.getWorldPosition(p);
 }
 function lamps(count){for(const [i,{m,base}] of lights)m.emissiveIntensity= i<=count?base:0;}
 pose(open.duration);const openHeight=new T.Box3().setFromObject(raw,true).max.y;
 pose(0);
 const interior=createInterior({T,tier,raw,anchor,depth:size.z*k});
 return {tier,raw,group,open,pose,anchor,lamps,gems,interior,openHeight,dispose(){interior.dispose();mixer.stopAllAction();mixer.uncacheRoot(raw);abandon();}};
}

/**
 * One isolated cinematic. mount is a dedicated element; the caller owns reward state.
 * If renderer is supplied, use autoRender:false and call draw() during your own pass.
 * The caller remains responsible for attaching and sizing their renderer canvas.
 */
export function createTriumphScene(options={}){
 const {mount}=options;
 if(!mount?.append)throw new TypeError('Нужен DOM-контейнер сцены');
 const reduce=options.motion==='reduce'||(options.motion!=='full'&&systemReduce());
 const request=normalizeRequest({...options,motion:reduce?'reduce':'full'});
 const baseURL=new URL(options.assetURL||assetsHome,document.baseURI);
 const gate=createGate(request,options.onEvent);
 const poster=options.poster||document.createElement('img'), ownsPoster=!options.poster;
 if(ownsPoster){poster.className='fr-cinematic-poster';poster.hidden=true;poster.alt='';Object.assign(poster.style,{position:'absolute',inset:'0',width:'100%',height:'100%',objectFit:'contain'});mount.append(poster);}
 let quality=options.quality==='low'||(options.quality!=='high'&&lightweight())?'low':'high';
 const signal=new AbortController();
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.05,95);
 const models=new Map();let work, warmFrame=0, set, fx, wave, scenery, current, running=false, time=0, lastCued=-1, waveCue=false;
 let auto=options.autoRender!==false, handles=0, startedAt=0, hiddenAt=0, visibleTier=request.baseTier, fallback=null, finalAudioReady=false, lightCount=0, resize, metrics=null;
 const plan=PLANS[request.finalTier];
 const fast=options.presentationFastPath===true&&!request.upgrade&&auto&&options.renderer===undefined;
 const startedPreparing=performance.now(),prepareTimings={};
 const mark=(phase)=>{if(fast)prepareTimings[phase]=Math.round(performance.now()-startedPreparing);};
 let audio, unlockReady;
 const initialMuted=!!options.muted;
 let volume=clamp(options.volume??.85,0,1),muted=initialMuted;
 const ctxOwn=!options.renderer;
 let renderer=options.renderer;
 let destroyed=false, coldError=null, contextLost=false, pendingDraw=false, motionFrames=0, blurred=false;
 let hasUpgrade=request.upgrade&&!reduce;
 let cameraBlendFrom=null, manualFrame=null, captionCleared=true, cameraTarget=[0,1.08,0], reviewCamera=null;
 let readyMs=null,playMs=null,lightFade=0,lightFadeFrames=0,lightFadeProgress=0;
 const keepChoiceLight=options.choiceGlow===true&&request.mode==='normal';
 let choiceLightTimer=0,choiceLightAt=0,choiceLightSeconds=0,choiceLightFrames=0;
 const choiceDelay=()=>/SwiftShader|llvmpipe|softpipe|Software Rasterizer|Software Renderer/i.test(driverName??'')?240:125;
 let finalReady=Promise.resolve(false),driverName=null,prebuilt=null,prewarmMs=0,upgradeWallMs=null;
 const onStats=()=>options.onUpdate?.(stats());
 try{
  if(options.disableWebGL)throw Error('WebGL выключен для проверки');
  renderer??=new T.WebGLRenderer({antialias:quality==='high',alpha:false,powerPreference:quality==='low'?'low-power':'high-performance',preserveDrawingBuffer:!!options.capture});
  if(fast&&options.quality!=='high'){
   // Keep the existing authored low preset on software rasterizers even when
   // desktop width/core-count would otherwise select High. Hardware is unchanged.
   const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
   driverName=String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER));
   if(/SwiftShader|llvmpipe|softpipe|Software Rasterizer|Software Renderer/i.test(driverName))quality='low';
  }
  if(ctxOwn){
   renderer.domElement.className='fr-cinematic-canvas';Object.assign(renderer.domElement.style,{width:'100%',height:'100%',display:'block',position:'absolute',inset:'0'});
   renderer.domElement.hidden=true;renderer.domElement.style.visibility='hidden';
   mount.append(renderer.domElement);
  }
  renderer.domElement.addEventListener('webglcontextlost',onContextLost);
 }catch(e){coldError=e;renderer=null;}
 function onContextLost(e){
  e.preventDefault();
  if(destroyed)return;
  contextLost=true;
  if(gate.settled()){stopChoiceLight();posterFor(true);return;}
  setFallback('webgl-lost',true);
  if(running)finish('fallback');
  else if(gate.phase()==='loading'){hasUpgrade=false;signal.abort();readyMs=performance.now();gate.ready({fallback,hasUpgrade});onStats();}
 }
 function posterFor(open,tier=open?request.finalTier:visibleTier){
  poster.src=makeURL(baseURL,'posters/'+tier+(open?'-open.png':'-closed.png'));
  poster.alt=(open?'Открытый сундук: ':'Закрытый сундук: ')+TIERS[tier].name;
  poster.hidden=false;if(ctxOwn&&renderer){renderer.domElement.hidden=true;renderer.domElement.style.visibility='hidden';}
 }
 function hidePoster(){poster.hidden=true;if(ctxOwn&&renderer){renderer.domElement.hidden=false;renderer.domElement.style.visibility='';}}
 function setFallback(code,notify=false,detail){
  fallback=code;posterFor(gate.settled());
  if(notify)gate.error(code,detail);
 }
 function resizeRender(){
  const box=mount.getBoundingClientRect();const w=Math.max(1,box.width),h=Math.max(1,box.height);
  camera.aspect=w/h;
  if(ctxOwn&&renderer){
   const ratio=Math.min(devicePixelRatio||1,quality==='low'?1:(options.capture?1:1.55));
   if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
   renderer.setSize(w,h,false);
  }
  camera.updateProjectionMatrix();pendingDraw=true;
  if(!running&&!destroyed&&current&&!fallback&&(!fast||gate.phase()!=='loading')){const at=gate.settled()?plan.duration:0;paint(current.tier,at,gate.settled()&&reduce,gate.settled());if(auto)draw();}
 }
 resize=new ResizeObserver(resizeRender);resize.observe(mount);resizeRender();
 // This world is built only for a valid two-model upgrade. Warm the final
 // shader/material variant offscreen during loading so the cut never has to
 // synchronously build its PMREM, scenery or upload full-resolution textures.
 function prewarmFinal(){
  if(!renderer||contextLost||reduce||!hasUpgrade)return;
  const m=models.get(request.finalTier);if(!m)return;
  const started=performance.now(),staging=new T.Scene();
  let pack,warmFx,target;
  try{
   pack=createSet({T,tier:m.tier,renderer,scene:staging,quality});
   warmFx=createFX({T,tier:m.tier,scene:staging,quality,anchors:name=>m.anchor(name)});
   staging.add(m.group);m.group.visible=true;
   const r=renderer, prior={rt:r.getRenderTarget(),tone:r.toneMapping,e:r.toneMappingExposure,c:r.localClippingEnabled,shadow:r.shadowMap.enabled};
   if(ctxOwn){
   target=new T.WebGLRenderTarget(48,48,{depthBuffer:true});
   const cam=shot(m.tier,0,{aspect:camera.aspect,openHeight:m.openHeight});adjustCam(cam);
   try {
    r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.09;r.localClippingEnabled=false;r.shadowMap.enabled=false;
    r.setRenderTarget(target);r.render(staging,camera);
   }finally{
    r.setRenderTarget(prior.rt);r.toneMapping=prior.tone;r.toneMappingExposure=prior.e;
    r.localClippingEnabled=prior.c;r.shadowMap.enabled=prior.shadow;
   }
   }
   prebuilt={staging,pack,fx:warmFx};
  }catch{
   warmFx?.dispose();pack?.dispose();
  }finally{
   m.group.visible=false;scene.add(m.group);target?.dispose();prewarmMs=performance.now()-started;
  }
 }
 function changed(stage,tier){
  visibleTier=tier;
  fx?.dispose();fx=null;set?.dispose();set=null;
  current=models.get(tier)||null;
  if(!current||!renderer)return;
  if(prebuilt&&tier===request.finalTier){
   const {staging,pack,fx:fx0}=prebuilt;prebuilt=null;
   scene.environment=staging.environment;scene.environmentIntensity=staging.environmentIntensity;
   scene.background=staging.background;scene.fog=staging.fog;
   scene.add(pack.group);scene.add(fx0.group);
   set={group:pack.group,update:pack.update,dispose(){pack.dispose();scene.environment=null;scene.environmentIntensity=1;scene.background=null;scene.fog=null;}};
   fx=fx0;
  }else{
   set=createSet({T,tier,renderer,scene,quality});
   fx=createFX({T,tier,scene,quality,anchors:name=>current?.anchor(name)});
  }
  if(stage!=='upgrade')for(const [k,v] of models)v.group.visible=k===tier;
  pendingDraw=true;
 }
 function adjustCam(params,from=null,u=1){
  if(!params)return;
  const blend=(a,b)=>a.map((x,i)=>lerp(x,b[i],u));
  camera.fov=from?lerp(from.fov,params.fov,u):params.fov;
  camera.position.fromArray(from?blend(from.position,params.position):params.position);
  cameraTarget=from?blend(from.target,params.target):params.target.slice();camera.lookAt(...cameraTarget);camera.updateProjectionMatrix();
 }
 function posterFrame(tier,at,reduced){
  const o=models.get(tier);
  const plan=PLANS[tier], f=frameAt(tier,at);
  const c=shot(tier,at,{aspect:camera.aspect,reduced,openHeight:o?.openHeight??2.6});
  return {o,plan,f,c};
 }
 function paint(tier,at,reduced=false,settled=false){
  if(fallback||!renderer||contextLost)return;
  const {o,plan,f,c}=posterFrame(tier,at,reduced);
  if(!o)return;
  o.pose(f.clip);
  if(tier==='elite')for(const [m,intensity] of o.gems){
   const q=T.MathUtils.smoothstep(f.clip,.09,f.liftAt+.32);
   const fall=T.MathUtils.smoothstep(f.clip,f.liftAt+.34,f.liftAt+1.23);
   m.emissiveIntensity=intensity*(reduced?.87:.65+.62*q-.40*fall);
  }
  if(tier==='santa'){
   const cues=plan.cues;
   lightCount=settled||reduced?5:0;
   for(const cue of cues){const lamp=cue.lamp??(String(cue.id).match(/(?:lamp|bell)[_-]?0?([1-5])$/i)?.[1]);if(cue.at<=at&&lamp)lightCount=Math.max(lightCount,Number(lamp));}
   o.lamps(lightCount);
  }
  const frame={...f,reduced,settled,interiorControlled:true,phase:settled?'settle':f.phase};
  o.interior.update(frame);
  if(settled&&keepChoiceLight)o.interior.choice(choiceLightSeconds,!reduce);
  else if(settled&&lightFadeProgress>0)o.interior.fade(lightFadeProgress);
  set?.update(frame);fx?.update(frame);
  const blend=cameraBlendFrom?clamp(at/.44,0,1):1;
  adjustCam(c,cameraBlendFrom,blend*blend*(3-2*blend));
 }
 function waveCamera(){
  return posterFrame(request.finalTier,0,false).c;
 }
 function armWave(){
  const a=models.get(request.baseTier),b=models.get(request.finalTier);
  if(!a||!b||!prebuilt||!set?.group)return false;
  const p=a.anchor('VFX_Seam'),lock=a.anchor('VFX_Latch');
  a.pose(0);b.pose(0);a.interior.update({phase:'upgrade'});b.interior.update({phase:'upgrade'});
  wave=createUpgrade(T,scene,quality==='low',request.finalTier);
  wave.begin(a.group,b.group,p?.y,p?.z,lock);
  scenery=createSceneryShift(T,scene,set.group,prebuilt.pack.group,prebuilt.staging);
  return true;
 }
 function warmWave(){
  if(!ctxOwn||!auto||!hasUpgrade||!armWave())return;
  const r=renderer, rt=r.getRenderTarget(), t=r.toneMapping,e=r.toneMappingExposure,c=r.localClippingEnabled;
  const tile=new T.WebGLRenderTarget(55,40,{depthBuffer:true});
  const started=performance.now();
  try{
   r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.12;r.localClippingEnabled=false;
   r.setRenderTarget(tile);
   for(const at of [.89,1.08]){wavePaint(at);r.render(scene,camera);}
  }catch{releaseWave(false);}
  finally{
   r.setRenderTarget(rt);r.toneMapping=t;r.toneMappingExposure=e;r.localClippingEnabled=c;tile.dispose();prewarmMs+=performance.now()-started;
  }
  if(wave)wavePaint(0);
 }
 function releaseWave(final=true){
  if(wave){wave.end();wave.dispose();wave=null;}
  if(scenery){scenery.dispose(final);scenery=null;}
 }
 function wavePaint(at){
  if(fallback||!renderer||!wave)return;
  const a=posterFrame(request.baseTier,0,false).c;
  const b=waveCamera();
  const target=a.target.map((x,i)=>i===1?x-.09:x);
  const x={position:a.position.map((p,i)=>lerp(p,target[i],.065)),target,fov:a.fov};
  const toward=T.MathUtils.smoothstep(at,.13,.69);
  const reach=T.MathUtils.smoothstep(at,.77,1.40);
  if(reach>0)adjustCam(b,x,reach);
  else adjustCam(x,a,toward);
  if(at>=UPGRADE_SECONDS-.02)cameraBlendFrom=b;
  const f=wave.update(at,camera);
  if(f.title&&visibleTier!==request.finalTier){visibleTier=request.finalTier;captionCleared=false;options.onUpgradeTitle?.(TIERS[visibleTier]);}
  scenery?.before();
  set?.update({time:at,open:0,clip:0,phase:'upgrade',transition:f.transition});
  prebuilt?.pack.update({time:0,open:0,clip:0,phase:'upgrade',transition:f.transition});
  scenery?.mix(f.transition);
  fx?.update({time:at,open:0,clip:0,phase:'upgrade'});
 }
 function draw(){
  if(!renderer||!current||fallback||contextLost||destroyed||!pendingDraw)return false;
  const r=renderer;
  const old={tone:r.toneMapping,e:r.toneMappingExposure,cl:r.localClippingEnabled,shadow:r.shadowMap.enabled,rt:r.getRenderTarget(),output:r.outputColorSpace,alpha:r.getClearAlpha(),color:r.getClearColor(new T.Color()).clone()};
  try{
   r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.12;r.localClippingEnabled=false;
   r.shadowMap.enabled=false; // persistent contact is in set, independent of engine-owned shadow state
   r.render(scene,camera);
   metrics={...r.info.render};motionFrames++;
  }catch(e){
   setFallback('visual-error',true,e?.message);if(running)finish('fallback');
  }finally{if(!ctxOwn){r.toneMapping=old.tone;r.toneMappingExposure=old.e;r.localClippingEnabled=old.cl;r.shadowMap.enabled=old.shadow;r.outputColorSpace=old.output;if(r.getRenderTarget()!==old.rt)r.setRenderTarget(old.rt);if(!r.getClearColor(new T.Color()).equals(old.color)||r.getClearAlpha()!==old.alpha)r.setClearColor(old.color,old.alpha);}}
  pendingDraw=false;return true;
 }
 function schedule(){if(!handles&&running&&!destroyed&&!hiddenAt)handles=requestAnimationFrame(tick);}
 function stopTick(){if(handles)cancelAnimationFrame(handles);handles=0;}
 function cuePlayback(at){
  if(audio?.schedule)return;
  while(lastCued+1<plan.cues.length && plan.cues[lastCued+1].at<=at){
   const c=plan.cues[++lastCued];
   if(at-c.at<.33)audio?.cue(c.id);
  }
 }
 function beginOpening(now){
  releaseWave();
  const old=models.get(request.baseTier);
  if(old&&old.tier!==request.finalTier){old.dispose();models.delete(old.tier);}
  changed('opening',request.finalTier);
  gate.upgraded();
  startedAt=performance.now();upgradeWallMs=startedAt-playMs;time=0;lastCued=-1;if(audio?.handoff)audio.handoff(0);else{audio?.stop?.();audio?.start(0);}audio?.schedule?.(plan.cues);cuePlayback(0);
 }
 function tick(now){
  handles=0;if(!running||destroyed||hiddenAt)return;
  time=Math.max(0,(now-startedAt)/1000);
  // finish() paints the approved settled pose itself; don't submit a duplicate
  // final frame before that pose in the live single-tier path.
  if(fast&&gate.phase()==='opening'&&time>=plan.duration){finish('complete');return;}
  if(gate.phase()==='upgrade'){
   wavePaint(Math.min(time,UPGRADE_SECONDS));
   if(!waveCue&&time>=.055&&!audio?.schedule){waveCue=true;audio?.cue('upgrade');}
   if(time>=UPGRADE_SECONDS){
    if(!cameraBlendFrom)cameraBlendFrom=waveCamera();
    beginOpening(now);paint(request.finalTier,0);
   }
  }else{
   if(!captionCleared&&time>=.32){captionCleared=true;options.onUpgradeClear?.();}
   cuePlayback(Math.min(time,plan.duration));
   paint(request.finalTier,Math.min(time,plan.duration));
  }
  pendingDraw=true;if(auto)draw();
  if(gate.phase()==='opening'&&time>=plan.duration){finish('complete');return;}
  onStats();schedule();
 }
 // The retained choice shot only moves its model-local material lighting.
 // Low cadence, no particles/camera updates, no work in background or after teardown.
 function stopChoiceLight(){if(choiceLightTimer)clearTimeout(choiceLightTimer);choiceLightTimer=0;choiceLightAt=0;}
 // A software renderer may spend longer on one lighting-only frame than the
 // whole idle animation budget. Keep the approved open frame and return input.
 const canAnimateChoice=()=>!(fast&&/SwiftShader|llvmpipe|softpipe|Software Rasterizer|Software Renderer/i.test(driverName??''));
 function scheduleChoiceLight(){
  if(!canAnimateChoice()||!keepChoiceLight||reduce||!auto||destroyed||hiddenAt||fallback||contextLost||gate.phase()!=='choice'||!current||choiceLightTimer)return;
  choiceLightAt=performance.now();
  function frame(){
   choiceLightTimer=0;
   if(destroyed||hiddenAt||fallback||contextLost||gate.phase()!=='choice'||!current)return;
   const now=performance.now();
   choiceLightSeconds+=Math.min(.35,(now-choiceLightAt)/1000);choiceLightAt=now;
   current.interior.choice(choiceLightSeconds,true);
   choiceLightFrames++;pendingDraw=true;draw();
   if(!fallback)choiceLightTimer=setTimeout(frame,choiceDelay());
  }
  choiceLightTimer=setTimeout(frame,choiceDelay());
 }
 // The readiness event is synchronous. This finite lighting-only outro
 // paints over the retained final pose and cannot delay or duplicate choice.
 function fadeChoice(){
  if(!current||destroyed||reduce||fallback||request.mode!=='normal')return;
  const start=performance.now(), ref=current;
  function step(now){
   lightFade=0;
   if(destroyed||current!==ref)return;
   const asleep=document.hidden||blurred;
   const u=lightFadeProgress=asleep?1:clamp((now-start)/390,0,1);
   ref.interior.fade(u);pendingDraw=true;lightFadeFrames++;
   if(auto&&!asleep)draw();
   if(u<1)lightFade=requestAnimationFrame(step);
  }
  lightFade=requestAnimationFrame(step);
 }
 function finish(reason){
  if(destroyed||gate.dead()||gate.settled())return false;
  running=false;stopTick();options.onUpgradeClear?.();
  cameraBlendFrom=null;
  if(wave)releaseWave(!!models.get(request.finalTier));
  if(!models.get(request.finalTier)||fallback||contextLost){
    signal.abort();visibleTier=request.finalTier;posterFor(true);
  }else{
    if(current?.tier!==request.finalTier)changed('opening',request.finalTier);
    const old=models.get(request.baseTier);if(old&&old.tier!==request.finalTier){old.dispose();models.delete(old.tier);}
    if(gate.settled()||destroyed)return false;
    hidePoster();paint(request.finalTier,plan.duration,reduce||reason!=='complete',true);
    pendingDraw=true;if(auto)draw();
  }
  if(reason==='skip')signal.abort();
  if(reason==='complete'&&request.mode==='normal')audio?.settle();
  else audio?.stop?.();
  if(gate.complete(reason)){onStats();if(keepChoiceLight)scheduleChoiceLight();else if(reason==='complete')fadeChoice();return true;}return false;
 }
 function open(){
  if(destroyed||gate.phase()!=='ready')return false;
  if(!gate.play(hasUpgrade&&current&&!fallback?'upgrade':'opening'))return false;
  unlockReady=audio?.unlock();
  if(typeof unlockReady?.catch==='function')unlockReady.catch(()=>{});
  if(reduce||fallback||contextLost){finish(reduce?'reduced-motion':'fallback');return true;}
  running=true;playMs=performance.now();startedAt=playMs;time=0;lastCued=-1;waveCue=false;
  if(gate.phase()==='upgrade'){
   if(wave||armWave()){wavePaint(0);audio?.startUpgrade?.();audio?.schedule?.([{id:'upgrade',at:.055}]);}
   else{gate.error('upgrade-effect-unavailable');hasUpgrade=false;beginOpening(playMs);paint(request.finalTier,0);}
  } else{audio?.start(0);audio?.schedule?.(plan.cues);cuePlayback(0);paint(request.finalTier,0);}
  pendingDraw=true;
  // The host just presented this exact closed pose. Let the regular animation
  // tick perform the next draw instead of submitting another frame at t=0.
  if(auto&&!(fast&&gate.phase()==='opening'&&motionFrames>0))draw();
  onStats();schedule();return true;
 }
 function skip(){return finish('skip');}
 function close(){
  if(destroyed)return false;
  if(!gate.close())return false;
  destroy();return true;
 }
 function visibility(){
  if(destroyed)return;
  if(document.hidden||blurred){if(!hiddenAt)hiddenAt=performance.now();stopTick();stopChoiceLight();audio?.pause();}
  else if(hiddenAt){
   if(running)startedAt+=performance.now()-hiddenAt;
   hiddenAt=0;audio?.resume();if(!running&&pendingDraw&&auto)draw();schedule();scheduleChoiceLight();
  }
 }
 const onBlur=()=>{blurred=true;visibility();};
 const onFocus=()=>{blurred=false;visibility();};
 document.addEventListener('visibilitychange',visibility);
 window.addEventListener('blur',onBlur);window.addEventListener('focus',onFocus);
 function destroy(){
  if(destroyed)return false;destroyed=true;
  gate.dispose();signal.abort();stopTick();stopChoiceLight();if(lightFade){cancelAnimationFrame(lightFade);lightFade=0;}if(work)clearTimeout(work);if(warmFrame)cancelAnimationFrame(warmFrame);resize.disconnect();
  document.removeEventListener('visibilitychange',visibility);
  window.removeEventListener('blur',onBlur);window.removeEventListener('focus',onFocus);
  if(wave)releaseWave(false);fx?.dispose();set?.dispose();
  if(prebuilt){prebuilt.fx.dispose();prebuilt.pack.dispose();prebuilt=null;}
  for(const o of models.values())o.dispose();models.clear();
  audio?.dispose();
  if(renderer){
   renderer.domElement.removeEventListener('webglcontextlost',onContextLost);
   if(ctxOwn){renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
  }
  if(ownsPoster)poster.remove();else poster.hidden=true;
  pendingDraw=false;running=false;return true;
 }
 function stats(){
  if(driverName===null&&renderer&&!contextLost){const gl=renderer.getContext();const ext=gl.getExtension('WEBGL_debug_renderer_info');driverName=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);}
  return {phase:gate.phase(),tier:visibleTier,time,duration:plan.duration+(hasUpgrade?UPGRADE_SECONDS:0),localDuration:plan.duration,
          mode:request.mode,kind:request.kind,quality,reduced:reduce,hasUpgrade,fallback,readyMs,playMs,prewarmMs,upgradeWallMs,metrics,motionFrames,lightFadeFrames,choiceLightFrames,driver:driverName,
          audio:audio?.status()??{state:'unavailable',volume,muted,playing:false},
          audioPrepared:finalAudioReady,lightCount,models:[...models.keys()],
          ...(fast?{prepareTimings:{...prepareTimings}}:{}),
          camera:renderer?{position:camera.position.toArray(),target:cameraTarget,fov:camera.fov,aspect:camera.aspect}:null,three:T.REVISION,manual:manualFrame!==null};
 }
 // Test-only sample of the same scene graph and poses. It never schedules sound,
 // emits a gameplay event, or participates in the integration contract.
 function seekForReview(at){
  if(!options.capture||destroyed||!current||running||!Number.isFinite(at))return false;
  manualFrame=at;const b=models.get(request.baseTier), f=models.get(request.finalTier);
  const split=hasUpgrade&&b&&f&&at<UPGRADE_SECONDS;
  if(split){
   if(current!==b)changed('upgrade',b.tier);
   if(!wave&&!armWave())return false;
   wavePaint(Math.max(0,at));
   if(at<UPGRADE_TITLE)options.onUpgradeClear?.();
  }else{
   if(wave){releaseWave();options.onUpgradeClear?.();}
   if(f&&current!==f)changed('opening',f.tier);
   if(hasUpgrade&&f){
    cameraBlendFrom=waveCamera();
   } else cameraBlendFrom=null;
   const t=clamp(at-(hasUpgrade?UPGRADE_SECONDS:0),0,PLANS[current.tier].duration);
   paint(current.tier,t,false,t>=PLANS[current.tier].duration);
  }
  if(reviewCamera)adjustCam(reviewCamera);
  pendingDraw=true;draw();return true;
 }
 function setMuted(v){muted=!!v;audio?.setMuted(muted);onStats();}
 function setVolume(v){volume=clamp(Number(v)||0,0,1);audio?.setVolume(volume);onStats();}
 function initAudio(){
  audio=createAudio({tier:request.finalTier,volume,muted,adapter:options.audioAdapter,baseURL:new URL('audio/',baseURL),upgrade:hasUpgrade,context:options.audioContext});
  Promise.resolve(audio.prepare()).then(()=>{finalAudioReady=!!audio.status()?.ready;if(!destroyed)onStats();},()=>{});
 }
 // Same program inputs as draw(); let the driver link in parallel where
 // supported instead of pulling program readiness into the first onscreen draw.
 function warmLivePrograms(){
  const r=renderer;
  if(!r?.getContext().getExtension('KHR_parallel_shader_compile'))return null;
  const previous={tone:r.toneMapping,e:r.toneMappingExposure,cl:r.localClippingEnabled,shadow:r.shadowMap.enabled};
  try{
   r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.12;r.localClippingEnabled=false;r.shadowMap.enabled=false;
   const pending=r.compileAsync(scene,camera);
   mark('programsSubmitted');
   return pending;
  }catch{return null;}
  finally{r.toneMapping=previous.tone;r.toneMappingExposure=previous.e;r.localClippingEnabled=previous.cl;r.shadowMap.enabled=previous.shadow;}
 }
 function completeLoad(baseLoaded,finalLoaded){
  if(destroyed||gate.settled()||contextLost)return;
  if(work)clearTimeout(work);
  const ready=()=>{
   if(destroyed||gate.settled()||contextLost)return;
   readyMs=performance.now();gate.ready({fallback,hasUpgrade});onStats();
  };
  if(!finalLoaded||hasUpgrade&&!baseLoaded){
   hasUpgrade=false;setFallback(finalLoaded?'base-model-unavailable':'model-unavailable',true);ready();return;
  }
  // With reduced motion an upgraded chest goes straight from the closed base
  // poster to the opened final, without displaying the higher tier beforehand.
  if(request.upgrade&&reduce){posterFor(false,request.baseTier);ready();return;}
  changed('ready',hasUpgrade?request.baseTier:request.finalTier);
  mark('roomAndEffects');
  if(current)paint(current.tier,0);
  const firstFrame=()=>{
   if(destroyed||gate.settled()||contextLost)return;
   if(current){pendingDraw=true;if(auto)draw();if(!fallback)hidePoster();}
   mark('firstDraw');
  };
  if(fast&&current){
   const programs=warmLivePrograms();
   if(programs){
    const deadline=new Promise(resolve=>{
     work=setTimeout(()=>resolve(false),4000);
    });
    void Promise.race([Promise.resolve(programs).then(()=>true,()=>true),deadline]).then(linked=>{
     clearTimeout(work);work=0;
     if(destroyed||gate.settled()||contextLost)return;
     if(!linked){setFallback('shader-preparation-timeout',true);ready();return;}
     mark('programsReady');
     warmFrame=requestAnimationFrame(()=>{warmFrame=0;firstFrame();ready();});
    });
    return;
   }
  }
  firstFrame();
  if(hasUpgrade&&current&&!fallback){
   // Let the first base frame reach the compositor before the final world's
   // shader/texture preparation. The transition still waits for the warm cut.
   warmFrame=requestAnimationFrame(()=>{
    warmFrame=requestAnimationFrame(()=>{
     warmFrame=0;if(destroyed||gate.settled()||contextLost)return;
     prewarmFinal();warmWave();ready();
    });
   });
  }else ready();
 }
 // Artwork and audio prepare independently; a missing sound cannot block opening.
 queueMicrotask(()=>{
  if(destroyed||gate.settled())return;
  try{initAudio();}catch(e){gate.error('audio-unavailable',e?.message);}
  if(!renderer){hasUpgrade=false;setFallback('webgl-unavailable',true,coldError?.message);readyMs=performance.now();gate.ready({fallback,hasUpgrade});onStats();return;}
  function acquire(tier){
   return loadChest(tier,baseURL,signal.signal,fast?options.finalModelBytes:undefined,mark).then(o=>{
    if(destroyed||gate.settled()||signal.signal.aborted){o.dispose();return false;}
    o.group.visible=false;models.set(tier,o);scene.add(o.group);return true;
   },()=>false);
  }
  finalReady=acquire(request.finalTier);
  const first=hasUpgrade?acquire(request.baseTier):Promise.resolve(true);
  work=setTimeout(()=>{
   if(destroyed||gate.settled())return;
   const target=models.has(request.finalTier), source=models.has(request.baseTier);
   signal.abort();completeLoad(source,target);
  },options.loadTimeout??10000);
  Promise.all([first,finalReady]).then(([a,b])=>{if(gate.phase()==='loading')completeLoad(a,b);});
 });
 return Object.freeze({request,open,skip,close,dispose:destroy,setVolume,setMuted,draw,state:stats,
  unlockAudio(){return audio?.unlock();},
  captureAudio(){return options.capture?audio?.createCaptureStream():null;},seekForReview,
  setReviewCamera(p){if(!options.capture)return;reviewCamera=p??null;},
  inspectC2(){return options.capture?{inner:current?.interior.inspect(),particles:fx?.inspect?.()}:null;}});
}
