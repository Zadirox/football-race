'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { BufferAttribute, BufferGeometry, Color, MathUtils, Vector3 } from 'three';
import { usePreviewWebGL } from '@/components/winter-cosmetics/preview-webgl';
import styles from './final-reward-draft.module.css';

type Beat = 'intro' | 'choice' | 'exposure' | 'confirmed';
type Shot = { from: readonly [number, number, number]; to: readonly [number, number, number]; target: readonly [number, number, number]; duration: number };
const shots: Record<Beat, Shot> = {
  intro: { from: [-11.6, 8.3, 25.8], to: [-8.4, 6.35, 18.7], target: [5.1, 1.65, -12], duration: 4.12 },
  choice: { from: [-8.4, 6.35, 18.7], to: [-7.3, 6.08, 17.8], target: [5.1, 1.65, -12], duration: 1.3 },
  exposure: { from: [-7.3, 6.08, 17.8], to: [-4.3, 5.2, 15.6], target: [6.8, 1.45, -12], duration: 2.31 },
  confirmed: { from: [-4.3, 5.2, 15.6], to: [-4.3, 5.2, 15.6], target: [6.8, 1.45, -12], duration: .42 },
};
const paint = { pitch: '#153c31', stripe: '#203d30', apron: '#15292d', steel: '#223f46', seats: ['#486568','#3e5257','#263d42','#59736e'] };
const towers = [[-18, -18], [18, -18], [22, 7]] as const;
const field = [
  [0,-15,43,.07],[0,15,43,.07],[-21.5,0,.07,30],[21.5,0,.07,30],[0,0,.07,30],
  [-18.5,-7,6,.06],[-18.5,7,6,.06],[-15.5,0,.06,14],[18.5,-7,6,.06],[18.5,7,6,.06],[15.5,0,.06,14],
] as const;

function Lens({ beat, reduced, replay }: { beat: Beat; reduced: boolean; replay: number }) {
  const { camera, invalidate } = useThree();
  const elapsed = useRef(0);
  const from = useMemo(() => new Vector3(), []);
  const to = useMemo(() => new Vector3(), []);
  const target = useMemo(() => new Vector3(), []);
  const aimFrom = useMemo(() => new Vector3(), []);
  const aimTo = useMemo(() => new Vector3(), []);
  const previous = useRef<Beat | undefined>(undefined);
  const previousReplay = useRef(replay);
  useLayoutEffect(() => {
    const shot = shots[beat];
    // Only the establishing shot starts at a fixed mark. A viewer can skip
    // either cut at any time, so begin the next move at the live lens pose.
    const establishing = previous.current === undefined || (beat === 'intro' && previous.current !== 'intro') || previousReplay.current !== replay;
    previous.current = beat;
    previousReplay.current = replay;
    elapsed.current = 0;
    to.set(...shot.to);
    aimTo.set(...shot.target);
    if (establishing) {
      from.set(...shot.from);
      aimFrom.copy(aimTo);
    } else {
      from.copy(camera.position);
      aimFrom.copy(target);
    }
    camera.position.copy(reduced ? to : from);
    target.copy(reduced ? aimTo : aimFrom);
    camera.lookAt(target);
    invalidate();
  }, [beat, reduced, replay, from, to, target, aimFrom, aimTo, camera, invalidate]);
  useFrame((_, dt) => {
    if (reduced) return;
    elapsed.current = Math.min(shots[beat].duration, elapsed.current + Math.min(dt,.065));
    const t = elapsed.current / shots[beat].duration;
    const eased = MathUtils.smoothstep(t, 0, 1);
    camera.position.lerpVectors(from, to, eased);
    camera.lookAt(target.lerpVectors(aimFrom, aimTo, eased));
    if (t < 1) invalidate();
  });
  return null;
}

function Pitch() {
  return <group>
    <mesh rotation-x={-Math.PI/2}><planeGeometry args={[62,49]} /><meshStandardMaterial color={paint.apron} roughness={.96} /></mesh>
    {Array.from({ length: 14 }, (_, i) =>
      <mesh position={[-20+i*3.077,.018,0]} rotation-x={-Math.PI/2} key={i}>
        <planeGeometry args={[3.085,30]} /><meshStandardMaterial color={i % 2 ? paint.stripe : paint.pitch} roughness={.91} />
      </mesh>)}
    {field.map(([x,z,w,h],i) =>
      <mesh position={[x,.031,z]} rotation-x={-Math.PI/2} key={i}>
        <planeGeometry args={[w,h]} /><meshBasicMaterial color="#a6c4a4" />
      </mesh>)}
    <mesh position={[0,.034,0]} rotation-x={-Math.PI/2}>
      <ringGeometry args={[3.95,4.02,52]} /><meshBasicMaterial color="#a6c4a4" />
    </mesh>
    {[-21.55,21.55].map(x=><group position={[x,0,0]} key={x}>
      {[-2.8,2.8].map(z=><mesh key={z} position={[0,1.33,z]}><cylinderGeometry args={[.054,.054,2.66,8]} /><meshStandardMaterial color="#c0d3ca" /></mesh>)}
      <mesh position={[0,2.66,0]} rotation-x={Math.PI/2}><cylinderGeometry args={[.054,.054,5.64,8]} /><meshStandardMaterial color="#c0d3ca" /></mesh>
    </group>)}
  </group>;
}

function Grandstand() {
  return <group position={[0,0,-18]}>
    {Array.from({length:9},(_,i)=><group key={i} position={[0,.44+i*.52,-i*.66]}>
      <mesh position={[0,-.17,0]}><boxGeometry args={[54,.36,.72]} /><meshStandardMaterial color={paint.steel} roughness={.92} /></mesh>
      {[-20,-10,0,10,20].map((x,j)=><mesh key={x} position={[x,.17,0]}><boxGeometry args={[8.3,.25,.49]} />
        <meshStandardMaterial color={paint.seats[(i+j)%paint.seats.length]} roughness={.82} />
      </mesh>)}
      {i%3===0 && <mesh position={[0,.05,.38]}><boxGeometry args={[54,.045,.04]} /><meshBasicMaterial color="#63807c" /></mesh>}
    </group>)}
    <mesh position={[0,6.1,-4.65]} rotation-x={-.10}>
      <boxGeometry args={[56,.18,7.6]} /><meshStandardMaterial color="#375358" metalness={.42} roughness={.54} />
    </mesh>
    {[-26,-17,-8,0,8,17,26].map(x=><group key={x} position={[x,0,-4.7]}>
      <mesh position={[0,3,-.48]}><boxGeometry args={[.19,6,.22]} /><meshStandardMaterial color="#587471" metalness={.58} roughness={.46} /></mesh>
      <mesh position={[0,5.87,1.2]} rotation-x={.11}><boxGeometry args={[.12,.12,7.5]} /><meshBasicMaterial color="#718984" /></mesh>
      <mesh position={[0,3.8,.08]}><boxGeometry args={[.55,.09,.13]} /><meshBasicMaterial color="#b4a47f" /></mesh>
    </group>)}
  </group>;
}
/** F4 receipt stage: seats light in a wave across the existing 3D stand.
 * One draw call, stationary dots, no extra WebGL context or postprocess. */
function ReceiptStandLights({beat,reduced,replay}:{beat:Beat;reduced:boolean;replay:number}) {
  const geo=useMemo(()=>{
    const points:number[]=[],timing:number[]=[];
    for(let row=0;row<8;row++){
      for(let seat=0;seat<55;seat++){
        const pos=(seat*7+row*11)%59;
        if(pos%5===0||pos%7===0)continue;
        const x=(seat-27)*.94;
        points.push(x+Math.sin(pos*7.9)*.06,.673+row*.52+(pos%4)*.06,-17.83-row*.66);
        timing.push(seat/54*.50+row*.045+(pos%5)*.021);
      }
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new BufferAttribute(new Float32Array(points),3));
    geometry.setAttribute('seatTime',new BufferAttribute(new Float32Array(timing),1));
    return geometry;
  },[]);
  const uniforms=useMemo(()=>({epoch:{value:0},tint:{value:new Color('#ffce8d')}}),[]);
  const clock=useRef(0);
  const {invalidate}=useThree();
  useLayoutEffect(()=>{
    clock.current=beat==='exposure'?0:beat==='confirmed'?1.9:0;
    uniforms.epoch.value=clock.current;
    invalidate();
  },[beat,replay,uniforms,invalidate]);
  useFrame((_,dt)=>{
    if(reduced||beat!=='exposure'||clock.current>=1.9)return;
    clock.current=Math.min(1.9,clock.current+Math.min(dt,.065));
    uniforms.epoch.value=clock.current*.63;
    invalidate();
  });
  // JSX owns the geometry's lifetime; the shader only tints the authored seats.
  return <points geometry={geo}>
    <shaderMaterial transparent depthWrite={false} uniforms={uniforms}
      vertexShader={`uniform float epoch;attribute float seatTime;varying float lamp;
       void main(){vec4 view=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*view;
        float gain=smoothstep(seatTime,seatTime+.28,epoch); lamp=.11+gain*.66;
        gl_PointSize=clamp(72./max(4.,-view.z),1.2,3.8);}`}
      fragmentShader={`uniform vec3 tint;varying float lamp;
       void main(){float edge=1.-smoothstep(.15,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(tint,edge*lamp);
        #include <colorspace_fragment>
       }`}/>
  </points>;
}
function LightCone({ from, to, tint }: {from: [number, number, number]; to: [number, number, number]; tint:string}) {
  const shape = useMemo(() => {
    const a = new Vector3(...from), b = new Vector3(...to);
    const delta = a.clone().sub(b);
    return { center:a.clone().add(b).multiplyScalar(.5), height:delta.length(),
      rotation: new Vector3(0,1,0), aim:delta.normalize() };
    // These are static authored fixtures, represented as vectors for layout.
  }, [from, to]);
  const beam = useRef<import('three').Mesh>(null);
  useLayoutEffect(()=>{beam.current?.quaternion.setFromUnitVectors(shape.rotation,shape.aim);},[shape]);
  return <mesh ref={beam} position={shape.center}>
    <cylinderGeometry args={[.45,3.8,shape.height,28,1,true]} />
    <meshBasicMaterial color={tint} transparent opacity={.066} depthWrite={false} />
  </mesh>;
}
function Floodlights() {
  return <>{towers.map(([x,z],i)=><group key={x} position={[x,0,z]}>
    <mesh position={[0,5,0]}><cylinderGeometry args={[.09,.24,10.8,8]} /><meshStandardMaterial color="#638282" metalness={.7} roughness={.51} /></mesh>
    <group position={[0,10.4,0]} rotation-x={-.22}>
      <mesh><boxGeometry args={[3.28,1.13,.23]} /><meshStandardMaterial color="#203840" /></mesh>
      {Array.from({length:12},(_,k)=><mesh key={k} position={[-1.28+(k%6)*.51,k<6?-.24:.24,.17]}>
        <boxGeometry args={[.37,.28,.05]} /><meshBasicMaterial color={i===2?'#f0cc92':'#cfefff'} />
      </mesh>)}
    </group>
    <LightCone from={[0,10.05,.26]} to={[i === 0 ? 8 : -8,.06,8]} tint={i===2?'#ffcd95':'#c3eeff'} />
    <pointLight position={[0,8.5,2]} intensity={205} distance={31} decay={2} color={i===2?'#ffd3a1':'#c6ebff'} />
  </group>)}</>;
}
function PressGlass({ beat }: {beat:Beat}) {
  return <group position={[.5,0,12.6]}>
    <mesh position={[0,2.03,0]}><boxGeometry args={[44,.24,.46]} /><meshStandardMaterial color="#263934" metalness={.5} roughness={.6} /></mesh>
    <mesh position={[0,8.7,0]}><boxGeometry args={[44,.26,.38]} /><meshStandardMaterial color="#253630" /></mesh>
    {[-15,-6.8,5.65,14.4].map(x=><mesh key={x} position={[x,5.35,0]}><boxGeometry args={[.12,6.6,.24]} /><meshStandardMaterial color="#35463f" metalness={.5} roughness={.46} /></mesh>)}
    <mesh position={[1.8,1.66,2.15]}><boxGeometry args={[22,.16,3.65]} /><meshStandardMaterial color="#60523a" metalness={.26} roughness={.53} /></mesh>
    <pointLight position={[5,3.3,2.5]} color="#e9b875" intensity={beat==='exposure'?19:9} distance={12} decay={2} />
  </group>;
}

class KeepBackdrop extends Component<{ children: ReactNode }, {failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() { return this.state.failed ? null : this.props.children; }
}

const ignoreUnavailable = () => undefined;

export function ScoutingStadiumStage({ beat, reduced, receiptLighting=false, replay=0 }: {beat:Beat; reduced:boolean;receiptLighting?:boolean;replay?:number}) {
  const canRender = usePreviewWebGL(ignoreUnavailable);
  if (!canRender) return null;
  return <div className={styles.set} aria-hidden="true">
    <KeepBackdrop>
      <Canvas frameloop="demand" dpr={[1,1.35]} camera={{ position: [0,5,20], fov: 51, near: .1, far: 82 }}
        fallback={null} onCreated={({ gl })=>{ gl.domElement.dataset.scoutingStadium='ready'; }}>
        <color attach="background" args={['#152b36']} />
        <fog attach="fog" args={['#23424b', 14, 80]} />
        <hemisphereLight args={['#c3e3ed','#38504c', 1.38]} />
        <directionalLight color="#abdef3" intensity={2.45} position={[4,13,-13]} />
        <Lens beat={beat} reduced={reduced} replay={replay} />
        <Pitch /><Grandstand />{receiptLighting&&<ReceiptStandLights beat={beat} reduced={reduced} replay={replay}/>}<Floodlights /><PressGlass beat={beat} />
      </Canvas>
    </KeepBackdrop>
  </div>;
}
