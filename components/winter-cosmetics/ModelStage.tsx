'use client';

// Final Master trophy studio: original camera, light rig, artifact materials and
// Meshopt loader, with integration-only boundaries and no Workbench switches.
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { addAfterEffect, Canvas, useFrame, useThree } from '@react-three/fiber';
import { AnimationMixer, LoopOnce, Box3, BufferGeometry, CylinderGeometry, LoadingManager, Material, Mesh, type Object3D, Group, MeshPhysicalMaterial, MeshStandardMaterial, PMREMGenerator, Texture, Vector3 } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { ModelClip, ModelPlayback } from './game-models';
import { ClubRoom } from './ClubRoom';
import { usePreviewWebGL } from './preview-webgl';


export type Pose='front'|'top'|'studio'
const poses:Record<Pose,readonly [number,number,number]>={front:[0,1.10,4.7],top:[0,5.25,.04],studio:[2.78,2.38,4.38]}
const clubStudio = [1.32, 1.92, 4.36] as const;
class ModelBoundary extends Component<{children:ReactNode;error:()=>void},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(){this.props.error()}
 render(){return this.state.failed?null:this.props.children}
}
function Camera({pose,stamp,club}:{pose:Pose;stamp:number;club:boolean}){
 const {camera,gl,invalidate}=useThree(), ref=useRef<OrbitControls|null>(null)
 useEffect(()=>{
  const controls=new OrbitControls(camera,gl.domElement);ref.current=controls
  controls.target.set(0,.77,0);controls.minDistance=2;controls.maxDistance=8
  controls.enablePan=false;controls.enableDamping=false;controls.update();invalidate()
  const refresh=()=>invalidate();controls.addEventListener('change',refresh)
  return ()=>{controls.removeEventListener('change',refresh);controls.dispose();ref.current=null}
 },[camera,gl,invalidate])
 useLayoutEffect(()=>{
  const goal = new Vector3(...(club && pose === 'studio' ? clubStudio : poses[pose]));
  const controls = ref.current;
  if (!club || !controls || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    camera.position.copy(goal);camera.lookAt(0,.77,0);controls?.update();invalidate();return;
  }
  const start = camera.position.clone(), began = performance.now();
  let frame = 0;
  const cancel = () => cancelAnimationFrame(frame);
  function step(now:number) {
    const p = Math.min(1,(now-began)/360);
    camera.position.lerpVectors(start,goal,1-(1-p)**3);
    controls?.update();invalidate();
    if (p < 1) frame = requestAnimationFrame(step);
  }
  controls.addEventListener('start',cancel);frame=requestAnimationFrame(step);
  return ()=>{cancel(); controls.removeEventListener('start',cancel);};
 },[camera,invalidate,pose,stamp,club])
 return null
}
function Studio({club,ink,niche}:{club:boolean;ink:string;niche:boolean}){
 const {gl,scene,invalidate}=useThree()
 useEffect(()=>{
  const room=new RoomEnvironment(),pmrem=new PMREMGenerator(gl)
  const target=pmrem.fromScene(room,.05,.1,18,{size:96})
  room.dispose();pmrem.dispose()
  const original=scene.environment,exposure=scene.environmentIntensity
  scene.environment=target.texture;scene.environmentIntensity=.75;invalidate()
  return ()=>{scene.environment=original;scene.environmentIntensity=exposure;target.dispose()}
 },[gl,scene,invalidate])
 return <>
  {!niche && <color attach="background" args={['#101c28']}/>}
  <ambientLight color="#9abecf" intensity={.82}/>
  <directionalLight color="#ffdead" intensity={2.25} position={[2.8,4,3.8]}/>
  <directionalLight color="#95ceff" intensity={1.4} position={[-3,3,-2.5]}/>
  <directionalLight color="#dbeaf3" intensity={.5} position={[-1,1,3]}/>
  {!niche && (club ? <ClubRoom accent={ink} /> : <mesh rotation-x={-Math.PI/2} position-y={-.152}><planeGeometry args={[80,80]}/><meshStandardMaterial color="#14202c" roughness={.94} metalness={.12}/></mesh>)}
 </>
}
function Plinth({ink}:{ink:string}){
 const cyl=useMemo(()=>new CylinderGeometry(.94,1.004,.088,60),[])
 useEffect(()=>()=>cyl.dispose(),[cyl])
 return <>
  <mesh geometry={cyl} position-y={-.079}><meshStandardMaterial color="#233445" roughness={.43} metalness={.54}/></mesh>
  <>
   <mesh position-y={-.128}><cylinderGeometry args={[1.015,1.035,.035,60]}/><meshStandardMaterial color="#8f7043" roughness={.39} metalness={.67}/></mesh>
   <mesh position-y={-.031} rotation-x={-Math.PI/2}><ringGeometry args={[.853,.866,64]}/><meshBasicMaterial color={ink} toneMapped={false}/></mesh>
   <mesh position-y={-.030} rotation-x={-Math.PI/2}><ringGeometry args={[.786,.795,8]}/><meshStandardMaterial color="#ba9e70" roughness={.42} metalness={.55}/></mesh>
  </>
 </>
}
function PreviewContextWatch({ onError }: { onError: () => void }) {
  const { gl, invalidate } = useThree();
  useEffect(() => {
    const canvas=gl.domElement;
    const visible=()=>{ if(!document.hidden) invalidate(); };
    canvas.addEventListener('webglcontextlost',onError);
    document.addEventListener('visibilitychange',visible);
    return ()=>{canvas.removeEventListener('webglcontextlost',onError);document.removeEventListener('visibilitychange',visible);};
  }, [gl,invalidate,onError]);
  return null;
}
function NicheContact() {
  return <mesh position-y={-.027} rotation-x={-Math.PI/2} renderOrder={1} aria-hidden="true">
    <planeGeometry args={[1.58,1.58]}/>
    <shaderMaterial transparent depthWrite={false} toneMapped={false}
      vertexShader="varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
      fragmentShader="varying vec2 vUv; void main(){float r=distance(vUv,vec2(.5));gl_FragColor=vec4(.013,.023,.035,.68*(1.-smoothstep(.15,.5,r)));}"/>
  </mesh>;
}
function disposeCosmetic(gltf:GLTF){
 const gs=new Set<BufferGeometry>(),ms=new Set<Material>(),ts=new Set<Texture>(),bitmaps=new Set<ImageBitmap>()
 const collect=(object:Object3D)=>{if(object instanceof Mesh){gs.add(object.geometry);for(const mat of Array.isArray(object.material)?object.material:[object.material])ms.add(mat)}}
 for(const scene of new Set([gltf.scene,...gltf.scenes]))scene.traverse(collect)
 for(const mat of ms){for(const x of Object.values(mat))if(x instanceof Texture)ts.add(x);mat.dispose()}
 for(const tex of ts){const src:unknown=tex.source.data;if(typeof ImageBitmap!=='undefined'&&src instanceof ImageBitmap)bitmaps.add(src);tex.dispose()}
 for(const geo of gs)geo.dispose()
 for(const bmp of bitmaps)bmp.close()
}
type LoadModelBytes = (url: string, signal: AbortSignal) => Promise<ArrayBuffer>;
function useCosmeticModel(url:string,loadModelBytes?:LoadModelBytes){
 const [state,setState]=useState<{asset?:GLTF;error?:Error}>({})
 useEffect(()=>{
  const aborter=new AbortController(),loader=new GLTFLoader(new LoadingManager()).setMeshoptDecoder(MeshoptDecoder)
  const requestUrl=new URL(url,location.href),textureBase=new URL('.',requestUrl).href
  let live=true,owned:GLTF|null=null
  async function load(){
   try{
    const data=loadModelBytes?await loadModelBytes(url,aborter.signal):await fetch(requestUrl,{signal:aborter.signal}).then(response=>{
     if(!response.ok)throw new Error('Model '+response.status);
     return response.arrayBuffer();
    });if(!live)return
    const asset=await loader.parseAsync(data,textureBase)
    if(!live){disposeCosmetic(asset);return}
    owned=asset
    setState({asset})
   }catch(error){if(live)setState({error:error instanceof Error?error:new Error(String(error))})}
  }
  void load()
  return ()=>{live=false;aborter.abort();if(owned)disposeCosmetic(owned)}
 },[url,loadModelBytes])
 return state
}
type ArtifactOptions = {
  onReady: () => void;
  onClips?: (clips: readonly ModelClip[]) => void;
  playback?: ModelPlayback;
  trophyFinish: boolean;
  waitForPaint?: boolean;
};
function Artifact({ url, onError, loadModelBytes, ...visual }: ArtifactOptions & { url: string; onError: () => void; loadModelBytes?: LoadModelBytes }) {
  const { asset, error } = useCosmeticModel(url,loadModelBytes);
  useEffect(() => { if (error) onError(); }, [error, onError]);
  return asset ? <ArtifactObject gltf={asset} {...visual} /> : null;
}
function ArtifactObject({ gltf, trophyFinish, onReady, onClips, playback, waitForPaint }: ArtifactOptions & { gltf: GLTF }) {
  const { invalidate, gl } = useThree();
  const model = useMemo(() => {
    const object = gltf.scene.clone(true); // Verified inputs contain no skinned skeletons.
    object.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const make = (original: Material) => {
        const mat = original.clone();
        if (trophyFinish && mat instanceof MeshStandardMaterial && !mat.transparent) {
          mat.roughness = Math.min(1, mat.roughness * .91 + .018);
          if (mat instanceof MeshPhysicalMaterial && mat.clearcoat > 0) mat.clearcoatRoughness = Math.max(.12, mat.clearcoatRoughness * .91);
          if (mat.emissiveMap instanceof Texture) mat.emissiveIntensity *= 1.08;
        }
        return mat;
      };
      node.material = Array.isArray(node.material) ? node.material.map(make) : make(node.material);
    });
    const box = new Box3().setFromObject(object), size = box.getSize(new Vector3()), center = box.getCenter(new Vector3());
    const scale = 1.62 / Math.max(.001, size.x, size.y, size.z);
    const position: [number, number, number] = [-center.x * scale, -box.min.y * scale, -center.z * scale];
    return { object, scale, position };
  }, [gltf, trophyFinish]);
  const mixer = useMemo(() => new AnimationMixer(model.object), [model]);
  const running = useRef(false);
  const witness = useRef({ armed: false, rendered: false });
  useEffect(() => {
    if (!waitForPaint) { onReady(); return; }
    // A parse/mount is not a drawn frame. Gate this opt-in handover on
    // this Canvas's render followed by Fiber's post-render callback.
    witness.current = { armed: true, rendered: false };
    const off = addAfterEffect(() => {
      if (!witness.current.rendered || gl.getContext().isContextLost()) return;
      witness.current.armed = false;
      off();
      onReady();
    });
    invalidate();
    return () => { witness.current.armed = false; off(); };
  }, [model, gl, invalidate, onReady, waitForPaint]);
  useEffect(() => {
    onClips?.(gltf.animations.map(({ name, duration }) => ({ name, duration }))); invalidate();
    return () => model.object.traverse((node) => {
      if (node instanceof Mesh) for (const mat of Array.isArray(node.material) ? node.material : [node.material]) mat.dispose();
    });
  }, [model, gltf, onClips, invalidate]);
  useEffect(() => {
    const finish = () => { running.current = false; invalidate(); };
    const resume = () => { if (!document.hidden && running.current) invalidate(); };
    document.addEventListener('visibilitychange', resume);
    mixer.addEventListener('finished', finish);
    return () => { document.removeEventListener('visibilitychange', resume); mixer.removeEventListener('finished', finish); mixer.stopAllAction(); mixer.uncacheRoot(model.object); running.current = false; };
  }, [mixer, model, invalidate]);
  useEffect(() => {
    if (!playback) return;
    const clip = gltf.animations.find((candidate) => candidate.name === playback.name);
    if (!clip) return;
    mixer.stopAllAction();
    const action = mixer.clipAction(clip).reset().setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      mixer.update(Math.max(0, clip.duration));
      invalidate();
      return;
    }
    running.current = true;
    invalidate();
  }, [gltf, mixer, playback, invalidate]);
  useFrame((_, dt) => {
    if (witness.current.armed && !document.hidden) witness.current.rendered = true;
    if (!running.current || document.hidden) return;
    mixer.update(Math.min(.05, dt));
    if (running.current) invalidate();
  });
  return <group position={model.position} scale={model.scale}><primitive object={model.object} dispose={null} /></group>;
}

export function FittingArtifact({url, onError, onReady}: {url:string;onError:()=>void;onReady:()=>void}) {
 return <group scale={.145}><Artifact url={url} onError={onError} onReady={onReady} trophyFinish={false} /></group>;
}

function AuditionToss({children, stamp}:{children:ReactNode;stamp:number}) {
 const group=useRef<Group>(null), elapsed=useRef(0), rolling=useRef(false);
 const {invalidate}=useThree();
 useEffect(()=>{
  if(!stamp || !group.current) return;
  elapsed.current=0;
  rolling.current=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  group.current.position.set(0,0,0);group.current.rotation.set(0,0,0);
  invalidate();
 },[stamp,invalidate]);
 useFrame((_,dt)=>{
  const o=group.current;
  if(!rolling.current || !o) return;
  elapsed.current+=Math.min(.055,dt);
  // Damped two-bounce audition; it never creates or interprets a game roll.
  const t=Math.min(1,elapsed.current/1.53);
  const a=t < .68 ? t/.68 : (t-.68)/.32;
  o.position.y=Math.sin(Math.PI*a)*(t < .68 ? .49 : .12);
  o.rotation.y=4*Math.PI*(1-(1-t)**2);
  o.rotation.z=.51*Math.sin(2*Math.PI*t)*(1-t);
  if(t===1){rolling.current=false;o.position.y=0;o.rotation.set(0,0,0);}
  else invalidate();
 });
 return <group ref={group}>{children}</group>;
}

export default function ModelStage({ url, pose, stamp, request, ink, onReady, onError, onClips, playback, trophyFinish = true, club = false, demoStamp = 0, niche = false, waitForPaint, loadModelBytes }: {
  url: string; pose: Pose; stamp: number; request: number; ink: string;
  onReady: () => void; onError: () => void;
  onClips?: (clips: readonly ModelClip[]) => void; playback?: ModelPlayback; trophyFinish?: boolean; club?: boolean; demoStamp?: number; niche?: boolean;
  waitForPaint?: boolean; loadModelBytes?: LoadModelBytes;
}) {
  const capable = usePreviewWebGL(onError);
  if (!capable) return null;
  return (
    <ModelBoundary error={onError}>
      <Canvas frameloop="demand" dpr={[1, 1.5]}
        camera={{ position: [2.78, 2.38, 4.38], near: .05, far: 90, fov: 39 }}
        fallback={null}>
        <Camera pose={pose} stamp={stamp} club={club} />
        {waitForPaint && <PreviewContextWatch onError={onError} />}
        <Studio club={club} ink={ink} niche={niche} />
        <Plinth ink={ink} />
        {niche && <NicheContact />}
        <ModelBoundary key={`${request}:${url}`} error={onError}>
          <Suspense fallback={null}><AuditionToss stamp={demoStamp}><Artifact url={url} {...{ onReady, onError, onClips, playback, trophyFinish, waitForPaint, loadModelBytes }} /></AuditionToss></Suspense>
        </ModelBoundary>
      </Canvas>
    </ModelBoundary>
  );
}
