import {useMemo,useRef,type RefObject} from 'react'
import {useFrame} from '@react-three/fiber'
import {Mesh,Object3D,ShaderMaterial} from 'three'
import type {MovePhase} from './motion-phase'
const vertex=`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const fragment=`
varying vec2 p;uniform float age,landing;
void main(){
 float r=length(p);
 vec2 a=abs(p);
 float q=abs(a.x-a.y);
 float radius=mix(.66,.38+.56*age,landing);
 float stroke=1.-smoothstep(.021,.055,abs(r-radius));
 float corners=1.-smoothstep(.11,.29,q);
 float brace=stroke*corners*smoothstep(.22,.38,r);
 float line=stroke*(1.-smoothstep(.04,.095, min(a.x,a.y)))*.32;
 float core=(brace+line)*.82*(1.-age);
 float edge=(1.-smoothstep(.034,.091,abs(r-radius)))*corners*.44*(1.-age);
 if(core+edge<.005)discard;
 vec3 c=mix(vec3(.045,.126,.19),mix(vec3(.58,.85,.98),vec3(.99,.78,.39),landing),smoothstep(.05,.4,core));
 gl_FragColor=vec4(c,clamp(core+edge,0.,.77));
}`
export function RouteContact({target,phase,reduced,paused}:{target:RefObject<Object3D|null>;phase:RefObject<MovePhase>;reduced:boolean;paused:boolean}){
 const ref=useRef<Mesh>(null)
 const shader=useRef<ShaderMaterial>(null)
 const store=useRef<{last:MovePhase;at:number;land:boolean}>({last:'idle',at:10,land:false})
 const uniforms=useMemo(()=>({age:{value:1},landing:{value:0}}),[])
 useFrame((_,step)=>{
  const o=ref.current,t=target.current,s=store.current;if(!o||!t)return
  const p=phase.current
  if(p!==s.last){if(p==='prepare'||p==='settle'){s.at=0;s.land=p==='settle'}s.last=p}
  if(!paused&&!document.hidden)s.at+=Math.min(.06,step)
  const span=s.land?.46:.39
  o.visible=!reduced&&!paused&&s.at<span
  if(!o.visible)return
  o.position.set(t.position.x,.146,t.position.z)
  uniforms.age.value=s.at/span;uniforms.landing.value=Number(s.land)
  if(shader.current)shader.current.uniformsNeedUpdate=true
 },-9)
 return <mesh ref={ref} visible={false} rotation-x={-Math.PI/2} renderOrder={94} raycast={()=>null}>
  <planeGeometry args={[.45,.45]}/><shaderMaterial ref={shader} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} toneMapped={false}/>
 </mesh>
}
