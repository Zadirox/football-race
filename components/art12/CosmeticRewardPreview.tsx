'use client';
import {Component,lazy,Suspense,useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {getCosmeticRewardAsset,type CosmeticRewardAsset} from './cosmetic-reward-assets';
import styles from './cosmetic-reward-preview.module.css';

const loadModels=()=>import('@/components/winter-cosmetics/ModelStage');
const loadEffects=()=>import('@/components/winter-cosmetics/EffectStage');
const ModelStage=lazy(loadModels);
const EffectStage=lazy(loadEffects);
const preloadPromises=new Map<string,Promise<ArrayBuffer>>();
type Capability='hardware'|'software'|'unavailable';
let capability:Capability|undefined;
/** One short-lived browser-only probe. Unknown renderer is not automatically
 * treated as software: some browsers intentionally hide its name. */
function previewCapability():Capability{
 if(capability)return capability;
 const canvas=document.createElement('canvas');
 try{
  const gl=canvas.getContext('webgl2',{antialias:false,powerPreference:'low-power'});
  if(!gl)return capability='unavailable';
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=String(debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER));
  capability=/swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render driver/i.test(renderer)?'software':'hardware';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return capability;
 }catch{return capability='unavailable'}
}
function onLowMotion(){
 return typeof window==='undefined'||window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 767px)').matches;
}
/** Called only with a server-confirmed result. Warm the original model bytes
 * without creating WebGL contexts, assigning prizes or opening other items.
 * The cache is bounded by the maximum simultaneous confirmed gift contents. */
export function preloadCosmeticReward(itemId:string){
 const item=getCosmeticRewardAsset(itemId);
 if(!item||typeof window==='undefined')return;
 const image=new Image();image.src=item.poster;
 if(onLowMotion()||previewCapability()!=='hardware')return;
 if(item.kind==='effect'){void loadEffects().catch(()=>{});return;}
 void loadModels().catch(()=>{});
 if(!preloadPromises.has(item.url)&&preloadPromises.size<12){
  const task=fetch(item.url).then(res=>{if(!res.ok)throw Error('Model '+res.status);return res.arrayBuffer()});
  preloadPromises.set(item.url,task);
  void task.catch(()=>{preloadPromises.delete(item.url)});
  window.setTimeout(()=>{if(preloadPromises.get(item.url)===task)preloadPromises.delete(item.url)},30_000);
 }
}
async function loadModelBytes(url:string,signal:AbortSignal){
 const old=preloadPromises.get(url);
 if(old){preloadPromises.delete(url);const data=await old;if(signal.aborted)throw new DOMException('Aborted','AbortError');return data;}
 const res=await fetch(url,{signal});if(!res.ok)throw Error('Model '+res.status);return res.arrayBuffer();
}
class PreviewBoundary extends Component<{children:ReactNode;onError:()=>void},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(){this.props.onError()}
 render(){return this.state.failed?null:this.props.children}
}
function IndividualPreview({item,mode,className,diagnosticForceLive}:{item:CosmeticRewardAsset;mode:'hero'|'thumbnail';className?:string;diagnosticForceLive:boolean}){
 const [usable,setUsable]=useState(false),[phase,setPhase]=useState<'poster'|'loading'|'ready'|'error'>('poster'),[posterFailed,setPosterFailed]=useState(false);
 const host=useRef<HTMLSpanElement>(null),alive=useRef(false),readyFrames=useRef<number[]>([]);
 useEffect(()=>{
  if(mode==='thumbnail')return;
  const query=window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 767px)');
  const sync=()=>{const live=!query.matches&&(diagnosticForceLive?previewCapability()!=='unavailable':previewCapability()==='hardware');setUsable(live);setPhase(live?'loading':'poster')};
  sync();query.addEventListener('change',sync);return()=>query.removeEventListener('change',sync);
 },[mode,diagnosticForceLive]);
 const ready=useCallback(()=>{
  if(!alive.current||readyFrames.current.length)return;
  const frame=requestAnimationFrame(()=>{const second=requestAnimationFrame(()=>{
    readyFrames.current=[];if(alive.current)setPhase(old=>old==='error'?old:'ready');
  });readyFrames.current=[second]});readyFrames.current=[frame];
 },[]);
 const fail=useCallback(()=>{if(alive.current)setPhase('error')},[]);
 useEffect(()=>{
  if(!usable)return;
  alive.current=true;
  const node=host.current;node?.addEventListener('webglcontextlost',fail,true);
  const timeout=window.setTimeout(()=>setPhase(old=>old==='loading'?'error':old),10_000);
  return()=>{alive.current=false;node?.removeEventListener('webglcontextlost',fail,true);window.clearTimeout(timeout);readyFrames.current.forEach(cancelAnimationFrame);readyFrames.current=[]};
 },[usable,fail]);
 return <span ref={host} className={[styles.preview,className].filter(Boolean).join(' ')} data-cosmetic-reward-id={item.id} data-cosmetic-preview={mode} data-cosmetic-family={item.kind==='effect'?item.family:'models'} data-cosmetic-render={phase}>
   {phase!=='ready'&&!posterFailed&&<img className={styles.poster} src={item.poster} alt="" draggable={false} decoding="async" onError={()=>setPosterFailed(true)} />}
   {phase!=='ready'&&posterFailed&&<span className={styles.unavailable}>Предпросмотр недоступен</span>}
   {mode==='hero'&&usable&&phase!=='error'&&<span className={styles.stage} data-drawable={phase==='ready'}>
    <PreviewBoundary onError={fail}><Suspense fallback={null}>
      {item.kind==='model'?<ModelStage url={item.url} pose="studio" stamp={0} request={0} ink={item.ink} onReady={ready} onError={fail} niche trophyFinish={false} waitForPaint loadModelBytes={loadModelBytes} demoStamp={item.dice?1:0}/>:<EffectStage family={item.family} id={item.effect} moving={item.family==='trails'} onReady={ready} onError={fail} niche auraCloseUp={item.family==='auras'}/>}
    </Suspense></PreviewBoundary>
   </span>}
 </span>
}
/** A single active hero; previous and final results never allocate WebGL. */
export function CosmeticRewardPreview({itemId,className,mode='hero',diagnosticForceLive=false}:{itemId:string;className?:string;mode?:'hero'|'thumbnail';/** Only isolated developer QA may explicitly bypass software fallback. */diagnosticForceLive?:boolean}){
 const item=getCosmeticRewardAsset(itemId);
 return item?<IndividualPreview key={item.id+':'+mode} item={item} mode={mode} className={className} diagnosticForceLive={diagnosticForceLive}/>:<span className={[styles.preview,className].filter(Boolean).join(' ')} data-cosmetic-render="unavailable"><span className={styles.unavailable}>Предпросмотр недоступен</span></span>;
}
