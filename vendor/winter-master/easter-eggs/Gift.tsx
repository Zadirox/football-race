'use client'
import {useFrame} from '@react-three/fiber'
import {useEffect,useMemo,useRef} from 'react'
import {
 AdditiveBlending, BufferGeometry, CatmullRomCurve3, DoubleSide, ExtrudeGeometry,
 Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
 Path, Shape, TubeGeometry, Vector3,
} from 'three'
import {GIFT_TIMING as T} from './gift-timing'
import type {EggVisualProps} from './types'

const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const ease=(lo:number,hi:number,x:number)=>{const a=clamp((x-lo)/(hi-lo));return a*a*(3-2*a)}
const hash=(n:number)=>{const x=Math.sin(n*72.281+.321)*43758.5453;return x-Math.floor(x)}
const red='#88203d', redEdge='#461e2f', gold='#dba35b', bright='#f5cb83'
const flatVert='varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const shadowFrag='varying vec2 vUV;void main(){vec2 p=vUV*2.-1.;float r2=dot(p,p);float a=exp(-r2*3.1)*(1.-smoothstep(.76,1.,r2));gl_FragColor=vec4(.047,.075,.126,a*.38);}'
const portalFrag=`
 varying vec2 vUV;uniform float uTime,uPower;
 void main(){
  vec2 p=vUV*2.-1.;float r=length(p);
  float a=atan(p.y,p.x)-uTime*.43;
  float wheel=.32+.68*pow(.5+.5*cos(a*7.+r*6.),4.);
  float b=exp(-r*r*5.7)*(.29+.29*wheel);
  float rim=exp(-(r-.52)*(r-.52)*38.)*.18*wheel;
  float alpha=(b+rim)*(1.-smoothstep(.65,1.,r))*uPower;
  gl_FragColor=vec4(mix(vec3(1.,.51,.13),vec3(1.,.84,.49),b+wheel*.46),alpha);
  #include <colorspace_fragment>
 }`
function rounded(p:Shape|Path,w:number,d:number,r:number){
 const x=w*.5,z=d*.5
 p.moveTo(-x+r,-z);p.lineTo(x-r,-z);p.quadraticCurveTo(x,-z,x,-z+r)
 p.lineTo(x,z-r);p.quadraticCurveTo(x,z,x-r,z);p.lineTo(-x+r,z)
 p.quadraticCurveTo(-x,z,-x,z-r);p.lineTo(-x,-z+r);p.quadraticCurveTo(-x,-z,-x+r,-z)
 p.closePath()
}
function extrude(w:number,d:number,r:number,h:number,b:number,hole=false){
 const drawing=new Shape();rounded(drawing,w,d,r)
 if(hole){const inset=new Path();rounded(inset,w-.058,d-.058,Math.max(.009,r*.55));drawing.holes.push(inset)}
 return new ExtrudeGeometry(drawing,{depth:h,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:2,steps:1,curveSegments:5})
}
function makeLoop(s:number){
 const path=[
  [0,0,0],[.071*s,.050,.014],[.174*s,.100,.017],[.214*s,.091,-.019],
  [.185*s,.040,-.051],[.135*s,.013,-.064],[.063*s,.004,-.047],[0,0,0],
 ].map(p=>new Vector3(...p as [number,number,number]))
 const c=new CatmullRomCurve3(path,false,'centripetal')
 const positions:number[]=[], indices:number[]=[]
 const count=26
 for(let i=0;i<=count;i++){
  const t=i/count,p=c.getPoint(t)
  const width=(.017+.018*Math.sin(Math.PI*t))*(.48+.52*Math.sin(Math.PI*t))
  // Cross section twists from tight center knot to wide, curled satin blade.
  const skew=Math.sin(Math.PI*t*1.35)*.27*s
  for(const z of [-1,1])positions.push(p.x+z*width*skew,p.y+z*width*Math.sin(t*5.2)*.62,p.z+z*width)
  if(i<count){const k=i*2;indices.push(k,k+1,k+3,k,k+3,k+2)}
 }
 const g=new BufferGeometry()
 g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals()
 return g
}
function tail(s:number){
 const g=new BufferGeometry()
 const positions:number[]=[],idx:number[]=[]
 for(let i=0;i<=16;i++){
  const q=i/16,x=s*(.008+.102*q+.015*q*q),z=.014+.163*q,y=.016+.032*Math.sin(q*2.7)-.006*q
  for(const side of [-1,1])positions.push(x+.019*side,y+.007*side*Math.sin(q*4.8),z+.009*side*q)
  if(i<16){const k=i*2;idx.push(k,k+1,k+3,k,k+3,k+2)}
 }
 g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setIndex(idx);g.computeVertexNormals()
 return g
}
const sigil=()=>new TubeGeometry(new CatmullRomCurve3([
 new Vector3(-.031,.028,0),new Vector3(-.014,.042,.005),new Vector3(.016,.043,.005),new Vector3(.033,.023,0),
 new Vector3(.020,.008,0),new Vector3(-.001,-.003,.005),new Vector3(-.006,-.022,0),
]),18,.006,5,false)

const blastFrag=`
 varying vec2 vUV; uniform float uTime,uPower;
 void main(){
  vec2 p=vUV*2.-1.; float r=length(p);
  float a=atan(p.y,p.x);
  float sp=pow(.5+.5*cos(a*9.+uTime*.75),20.)*.52+pow(.5+.5*sin(a*13.-uTime*.65),35.)*.32;
  float flare=sp*exp(-r*r*2.7)+exp(-r*r*28.)*.78;
  float wave=(uTime<1.6)?0.:exp(-pow((r-(uTime-1.6)*1.75)*23.,2.))*.45;
  gl_FragColor=vec4(mix(vec3(1.,.51,.055),vec3(1.,.85,.49),clamp(flare,0.,1.)),clamp((flare+wave)*(1.-smoothstep(.59,.99,r))*uPower,0.,.85));
  #include <colorspace_fragment>
 }`
function Lump({p,s,col}:{p:[number,number,number];s:[number,number,number];col:string}){
 return <mesh position={p} scale={s}><sphereGeometry args={[1,18,12]}/><meshStandardMaterial color={col} roughness={.5}/></mesh>
}
function Prize({variant}:{variant:number}){
 if(variant===0)return <group rotation={[.22,0,-.35]}>
  <mesh scale={[.156,.136,.152]}><icosahedronGeometry args={[1,4]}/><meshStandardMaterial color="#ee7b17" roughness={.63} metalness={.06}/></mesh>
  <mesh position={[0,.135,0]} rotation-z={-.25}><cylinderGeometry args={[.012,.013,.055,7]}/><meshStandardMaterial color="#584b2e"/></mesh>
  <Lump p={[.051,.15,0]} s={[.068,.011,.027]} col="#4f842c"/>
 </group>
 if(variant===1)return <group rotation-x={.26}>
  <Lump p={[0,.003,0]} s={[.149,.104,.186]} col="#eaa917"/>
  <Lump p={[0,.097,.083]} s={[.101,.103,.101]} col="#ffcd27"/>
  <Lump p={[0,.064,.180]} s={[.064,.023,.055]} col="#f0831c"/>
  {[-1,1].map(s=><group key={s}>
   <Lump p={[s*.055,.117,.154]} s={[.017,.02,.012]} col="#291e16"/>
   <Lump p={[s*.111,.015,-.027]} s={[.049,.057,.089]} col="#e29e1b"/>
  </group>)}
 </group>
 if(variant===2)return <group rotation={[.38,.21,-.28]}>
  <mesh position={[0,.061,-.053]} rotation-x={-.24}><capsuleGeometry args={[.052,.171,5,12]}/><meshStandardMaterial color="#b42a44" roughness={.9}/></mesh>
  <mesh position={[0,-.045,.055]} rotation-x={Math.PI/2}><capsuleGeometry args={[.055,.16,5,12]}/><meshStandardMaterial color="#b42a44" roughness={.9}/></mesh>
  <mesh position={[0,.156,-.077]} rotation-x={-.24}><cylinderGeometry args={[.057,.058,.043,18]}/><meshStandardMaterial color="#eae1c9" roughness={.92}/></mesh>
 </group>
 return <group rotation={[.12,.25,-.2]}>
  <mesh><boxGeometry args={[.236,.167,.198]}/><meshStandardMaterial color="#246b57" roughness={.64}/></mesh>
  <mesh><boxGeometry args={[.043,.171,.202]}/><meshStandardMaterial color="#deab55" roughness={.49} metalness={.32}/></mesh>
  <mesh position={[0,.087,0]}><boxGeometry args={[.245,.009,.038]}/><meshStandardMaterial color="#e3b863"/></mesh>
  <Lump p={[-.027,.111,0]} s={[.045,.018,.02]} col="#dab572"/>
  <Lump p={[.027,.111,0]} s={[.045,.018,.02]} col="#dab572"/>
  <mesh position={[.107,.018,.108]} rotation-z={-.22}><planeGeometry args={[.063,.093]}/><meshStandardMaterial color="#e4d7b3" side={DoubleSide}/></mesh>
 </group>
}
export function Gift({state}:EggVisualProps){
 const gift=useRef<Group>(null),hinge=useRef<Group>(null),knots=useRef<Group>(null)
 const inner=useRef<MeshBasicMaterial>(null),wisps=useRef<InstancedMesh>(null),prize=useRef<Group>(null)
 const slots=useRef<(Group|null)[]>([])
 const flash=useMemo(()=>({uTime:{value:0},uPower:{value:0}}),[])
 const attitude=useMemo(()=>({shake:0,turn:0}),[])
 const portal=useMemo(()=>({uTime:{value:0},uPower:{value:0}}),[])
 const shards=useMemo(()=>Array.from({length:18},(_,i)=>({a:hash(i+.3)*Math.PI*2,r:.15+hash(i*9.3)*.35,phase:hash(i*3.7+.61),size:.007+hash(i*7.9)*.010})),[])
 const temp=useMemo(()=>new Object3D(),[])
 const shapes=useMemo(()=>({
  floor:extrude(.544,.496,.051,.035,.009), wall:extrude(.542,.495,.050,.313,.009,true),
  bevel:extrude(.588,.537,.052,.066,.013), top:extrude(.552,.502,.041,.018,.006),
  ribbonX:extrude(.567,.067,.008,.008,.003),ribbonZ:extrude(.082,.519,.008,.008,.003),
  loop1:makeLoop(-1),loop2:makeLoop(1),tail1:tail(-1),tail2:tail(1),sigil:sigil(),
 }),[])
 useEffect(()=>()=>{for(const g of Object.values(shapes))g.dispose()},[shapes])
 useFrame((_,d)=>{
  const f=state.current,a=gift.current,l=hinge.current,k=knots.current,m=inner.current,w=wisps.current
  if(!a||!l||!k||!m||!w||!prize.current)return
  const t=f.time,e=f.elapsed,act=f.phase==='active',near=f.phase==='hover',reduced=f.reduced
  const shake=near?.78:act?(1-ease(4.04,T.open,e))*(.19+.58*ease(.10,T.charge,e)+.82*ease(T.charge,4.0,e)):.08+.13*Math.pow(.5+.5*Math.sin(t*1.21),6)
  attitude.shake+=(shake-attitude.shake)*(1-Math.exp(-Math.min(d,.052)*13))
  attitude.turn+=((near?.16:0)-attitude.turn)*(1-Math.exp(-Math.min(d,.052)*5))
  const pop=act?ease(T.open,4.81,e):0
  const rest=act?1-ease(T.settle,9.20,e):0
  const opening=pop*rest
  const overshoot=act&&!reduced?ease(T.open+.04,4.78,e)*(1-ease(4.80,5.16,e))*.16:0
  l.rotation.x=-opening*(reduced?1.05:1.55)-overshoot
  const wobble=Math.sin(t*(near?19.2:act?29.1:7.4))*attitude.shake*(reduced?.11:1)
  a.rotation.z=wobble*.048
  a.rotation.x=Math.sin(t*(near?20.2:act?35.6:8.1)+.65)*attitude.shake*.036*(reduced?.11:1)
  a.rotation.y=.245+Math.sin(t*5.6)*attitude.shake*.036+attitude.turn*(f.aimX||0)
  a.position.y=act&&!reduced?.065*ease(4.18,4.58,e)*(1-ease(4.61,4.98,e)):0
  k.rotation.z=.16+wobble*.19
  k.scale.setScalar(1+opening*.035+Math.sin(t*3.1)*.025)
  const charge=act?ease(T.charge,4.46,e)*(1-ease(T.burst,5.41,e)):0
  l.rotation.x-=.11*charge*(1-pop)
  const power=charge*.77+opening*(.44+.13*Math.sin(t*2.1))+(near?.18:.06+.14*Math.pow(.5+.5*Math.sin(t*2.2),8))
  flash.uTime.value=e
  flash.uPower.value=act?(charge*.84+ease(4.39,T.burst,e)*(1-ease(4.90,5.34,e))*.95)*(reduced?.31:1):0
  const lift=act?ease(T.burst,5.26,e)*(1-ease(8.00,8.94,e)):0
  const variant=f.giftVariant??0
  const index=Math.max(0,Math.floor(variant))%4
  prize.current.visible=lift>.002
  prize.current.position.set(0,.29+.49*lift+(!reduced?.032*Math.sin(t*5)*lift:0),.021+.075*lift)
  const pitch=index===2?-1.07:index===1?.20:.42
  prize.current.rotation.set(pitch+(reduced?0:.11*Math.sin(t*2.1)),reduced?0:Math.sin(t*1.27)*.62+e*.29,.09*Math.cos(t*2.8))
  prize.current.scale.setScalar(Math.max(.001,lift))
  for(let i=0;i<slots.current.length;i++) if(slots.current[i])slots.current[i]!.visible=i===index
  m.color.setRGB(1.,.31+power*.22,.066+power*.19)
  portal.uTime.value=t*(reduced?.29:1)
  portal.uPower.value=Math.min(.91,power)*(reduced?.43:1)
  const released=e-T.open
  w.visible=act&&!reduced&&released>0&&released<1.46
  if(w.visible){
   for(const [i,p] of shards.entries()){
    const s=clamp((released-p.phase*.16)/1.31)
    const r=p.r*s*(1-s*.14)
    temp.position.set(Math.cos(p.a)*r,.38+1.03*s-.71*s*s,.015+Math.sin(p.a)*r)
    temp.rotation.set(s*2.4,p.a+s*3.8,s*4.75)
    temp.scale.setScalar(p.size*ease(0,.15,s)*(1-ease(.49,1,s)))
    temp.updateMatrix();w.setMatrixAt(i,temp.matrix)
   }
   w.instanceMatrix.needsUpdate=true
  }
 })
 return <group name="Gift / mock mythic pack">
  <mesh rotation-x={-Math.PI/2} position={[0,.386,0]} renderOrder={29}>
   <planeGeometry args={[1.42,1.42]}/>
   <shaderMaterial vertexShader={flatVert} fragmentShader={blastFrag} uniforms={flash} transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false}/>
  </mesh>
  <group ref={prize} visible={false}>
   <pointLight color="#ffd37e" intensity={.44} distance={.82} position={[0,.09,.16]}/>
   {[0,1,2,3].map(variant=><group key={variant} visible={false} ref={o=>{slots.current[variant]=o}}><Prize variant={variant}/></group>)}
  </group>
  <mesh rotation-x={-Math.PI/2} position={[.025,.004,.024]} renderOrder={26}>
   <planeGeometry args={[.91,.79]}/>
   <shaderMaterial vertexShader={flatVert} fragmentShader={shadowFrag} transparent depthWrite={false} toneMapped={false}/>
  </mesh>
  <group ref={gift}>
   <mesh geometry={shapes.floor} rotation-x={-Math.PI/2} position={[0,.017,0]}><meshStandardMaterial color={redEdge} roughness={.63} metalness={.21}/></mesh>
   <mesh geometry={shapes.wall} rotation-x={-Math.PI/2} position={[0,.048,0]}><meshPhysicalMaterial color={red} roughness={.43} metalness={.19} clearcoat={.36} clearcoatRoughness={.31}/></mesh>
   <mesh position={[0,.063,0]}><boxGeometry args={[.421,.015,.384]}/><meshBasicMaterial ref={inner} color="#f0ab67"/></mesh>
   {[-1,1].map(side=><group key={side}>
    <mesh position={[0,.186,side*.251]}><boxGeometry args={[.079,.315,.014]}/><meshStandardMaterial color={gold} roughness={.37} metalness={.62}/></mesh>
    <mesh position={[side*.276,.186,0]}><boxGeometry args={[.013,.315,.064]}/><meshStandardMaterial color={gold} roughness={.37} metalness={.62}/></mesh>
    <mesh position={[0,.047,side*.252]}><boxGeometry args={[.472,.010,.008]}/><meshStandardMaterial color={bright} roughness={.35} metalness={.62}/></mesh>
   </group>)}
   <mesh rotation-x={Math.PI/2} position={[0,.197,.266]}><cylinderGeometry args={[.073,.073,.012,30]}/><meshStandardMaterial color={redEdge} roughness={.54}/></mesh>
   <group position={[0,.192,.273]}>
    <mesh><torusGeometry args={[.077,.007,6,36]}/><meshStandardMaterial color={bright} roughness={.30} metalness={.72}/></mesh>
    <mesh geometry={shapes.sigil}><meshStandardMaterial color={bright} roughness={.31} metalness={.66}/></mesh>
    <mesh position={[-.008,-.041,.010]} scale={.0084}><sphereGeometry args={[1,14,9]}/><meshStandardMaterial color={bright} roughness={.31} metalness={.66}/></mesh>
   </group>
   {[-1,1].map(s=><group key={s} position={[s*.181,.226,.255]}>
    <mesh rotation-z={Math.PI/4} position={[0,0,.002]}><boxGeometry args={[.027,.027,.005]}/><meshStandardMaterial color={gold} roughness={.42} metalness={.51}/></mesh>
    <mesh rotation-z={Math.PI/4} position={[0,-.076,.002]}><boxGeometry args={[.015,.015,.005]}/><meshStandardMaterial color={bright} roughness={.48} metalness={.48}/></mesh>
   </group>)}
   <group ref={hinge} position={[0,.355,-.255]}>
    <mesh geometry={shapes.bevel} rotation-x={-Math.PI/2} position={[0,.004,.255]}><meshPhysicalMaterial color="#a82a45" roughness={.43} metalness={.21} clearcoat={.39}/></mesh>
    <mesh geometry={shapes.top} rotation-x={-Math.PI/2} position={[0,.071,.255]}><meshStandardMaterial color="#be3352" roughness={.46} metalness={.17}/></mesh>
    <mesh geometry={shapes.ribbonX} rotation-x={-Math.PI/2} position={[0,.091,.255]}><meshStandardMaterial color={gold} roughness={.35} metalness={.53}/></mesh>
    <mesh geometry={shapes.ribbonZ} rotation-x={-Math.PI/2} position={[0,.091,.255]}><meshStandardMaterial color={gold} roughness={.35} metalness={.53}/></mesh>
    <group ref={knots} position={[.001,.102,.244]}>
     <mesh geometry={shapes.loop1}><meshPhysicalMaterial color="#edb46b" metalness={.53} roughness={.35} clearcoat={.22} side={DoubleSide}/></mesh>
     <mesh geometry={shapes.loop2}><meshPhysicalMaterial color="#d99953" metalness={.51} roughness={.37} clearcoat={.22} side={DoubleSide}/></mesh>
     <mesh geometry={shapes.tail1}><meshStandardMaterial color="#e3a65c" metalness={.51} roughness={.43} side={DoubleSide}/></mesh>
     <mesh geometry={shapes.tail2}><meshStandardMaterial color="#edb56e" metalness={.46} roughness={.39} side={DoubleSide}/></mesh>
     <mesh position={[0,.013,-.006]} scale={[.040,.033,.031]}><sphereGeometry args={[1,18,12]}/><meshStandardMaterial color={bright} metalness={.60} roughness={.37}/></mesh>
    </group>
   </group>
   <mesh rotation-x={-Math.PI/2} position={[0,.349,0]} renderOrder={29}>
    <planeGeometry args={[.75,.71]}/>
    <shaderMaterial vertexShader={flatVert} fragmentShader={portalFrag} uniforms={portal} transparent blending={AdditiveBlending} side={DoubleSide} depthWrite={false} toneMapped={false}/>
   </mesh>
  </group>
  <instancedMesh ref={wisps} args={[undefined,undefined,shards.length]} frustumCulled={false} visible={false}>
   <octahedronGeometry args={[1,0]}/><meshStandardMaterial color="#ffd28c" emissive="#d98944" emissiveIntensity={.67} roughness={.42}/>
  </instancedMesh>
 </group>
}
