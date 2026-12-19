import {useEffect,useMemo,useRef,useState} from 'react'
import {createPortal,useFrame,useThree} from '@react-three/fiber'
import {ACESFilmicToneMapping,AdditiveBlending,BufferAttribute,BufferGeometry,CanvasTexture,Color,DoubleSide,ExtrudeGeometry,Group,Mesh,MeshStandardMaterial,PerspectiveCamera,PointLight,Shape,PMREMGenerator,Scene,ShaderMaterial,SRGBColorSpace,Vector3,WebGLRenderer} from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {PrizeEngraving} from '../../visual-v6/cinema/PrizeEngraving'
import {ChristmasThiefAura} from '../Aura'
import {Crown} from '../Crown'
import {CHRISTMAS_THIEF_TIMES as T,THIEF_SIGILS,type ChristmasThiefSession,type ThiefQuality} from './session'

type Shared={session:ChristmasThiefSession;reduced:boolean;quality:ThiefQuality;creative?:boolean}
type Props={session:ChristmasThiefSession;reduced?:boolean;quality?:ThiefQuality;creative?:boolean}
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const rise=(x:number,a:number,b:number)=>{const s=clamp((x-a)/(b-a));return s*s*(3-2*s)}
const damp=(a:number,b:number,dt:number)=>a+(b-a)*(1-Math.exp(-dt*5))
const v3=new Vector3()
function usePaintedTexture(draw:(ctx:CanvasRenderingContext2D,s:number)=>void,size=256){
 const map=useMemo(()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d');if(ctx)draw(ctx,size)
  const tex=new CanvasTexture(canvas);tex.colorSpace=SRGBColorSpace;return tex
 },[draw,size])
 useEffect(()=>()=>map.dispose(),[map])
 return map
}
const filigree=(ctx:CanvasRenderingContext2D,s:number)=>{
 const n=s/256;ctx.scale(n,n)
 const velvet=ctx.createRadialGradient(122,103,7,128,128,154)
 velvet.addColorStop(0,'#2c694a');velvet.addColorStop(.52,'#133f2e');velvet.addColorStop(1,'#0b211a')
 ctx.fillStyle=velvet;ctx.fillRect(0,0,256,256)
 ctx.strokeStyle='#bd9a57';ctx.lineWidth=1.05
 for(const x of [8,14,24,222,239,247]){ctx.strokeRect(x,x,256-x*2,256-x*2);if(x>100)break}
 ctx.save();ctx.translate(128,128)
 for(let i=0;i<8;i++){
  ctx.rotate(Math.PI/4);ctx.beginPath()
  ctx.moveTo(0,4);ctx.bezierCurveTo(35,21,24,52,0,91);ctx.bezierCurveTo(-24,52,-35,21,0,4)
  ctx.stroke()
  ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(0,95);ctx.moveTo(0,48);ctx.quadraticCurveTo(4,23,17,34);ctx.moveTo(0,62);ctx.quadraticCurveTo(-8,34,-21,48);ctx.stroke()
  for(let k=0;k<8;k++){ctx.globalAlpha=.12+.08*(k%3);ctx.fillStyle='#ffdb75';ctx.fillRect((k*17)%31-15,11+(k*29)%80,1.4,1.4)}
  ctx.globalAlpha=1
 }
 ctx.restore()
 for(let i=0;i<80;i++){let x=(i*89)%242+7,y=(i*47)%242+7;ctx.globalAlpha=.10+.04*(i%4);ctx.fillStyle='#ead69b';ctx.fillRect(x,y,1,1)}
}
const sigilTexture=(idx:number)=>(ctx:CanvasRenderingContext2D,s:number)=>{
 ctx.scale(s/128,s/128)
 const p=ctx.createRadialGradient(62,54,10,64,64,61);p.addColorStop(0,'#235b49');p.addColorStop(1,'#0a1c16')
 ctx.fillStyle=p;ctx.fillRect(0,0,128,128)
 ctx.strokeStyle='#b59559';ctx.lineWidth=1.2
 for(const r of [47,53,58]){ctx.beginPath();ctx.arc(64,64,r,0,Math.PI*2);ctx.stroke()}
 ctx.fillStyle='#f9dd96';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.font='bold 54px "Segoe UI Symbol", Georgia, serif';ctx.fillText(THIEF_SIGILS[idx]![0],64,65)
 for(let k=0;k<8;k++){let a=k*Math.PI/4;ctx.fillRect(63+Math.sin(a)*52,63+Math.cos(a)*52,2,2)}
}
function Medallion({i,session,reduced}:Shared&{i:number}){
 const ref=useRef<Group>(null),line=useRef<Mesh>(null)
 const paint=useMemo(()=>sigilTexture(i),[i]),map=usePaintedTexture(paint,128)
 useFrame((state,dt)=>{
  const o=ref.current,m=line.current;if(!o||!m)return
  const t=session.read(),open=rise(t,T.symbols[i]!,T.symbols[i]!+.37),gather=rise(t,T.gather+.017*i,T.gift+.42)
  o.visible=open>0&&gather<.998
  m.visible=o.visible&&t>T.symbols[i]!+.17
  if(!o.visible)return
  const a=(i%4-1.5)*.81,side=i<4?-1:1
  const x=side*(1.02+((i%4===0||i%4===3)?.26:0)), y=1.47+a*.50
  const z=Math.cos(a)*.35-.16
  o.position.set(x*(1-gather),y+(1.17-y)*gather,z*(1-gather))
  const s=open*(1-.82*gather);o.scale.setScalar(s)
  o.rotation.y=(reduced?0:Math.sin(t*1.3+i)*.15)+side*.17
  o.quaternion.slerp(state.camera.quaternion,.07)
  v3.set(-o.position.x,1.03-o.position.y,-o.position.z)
  m.position.copy(o.position).addScaledVector(v3,.5)
  m.scale.set(.008+.018*gather,v3.length(),.008+.018*gather)
  if(v3.lengthSq()>.00001)m.quaternion.setFromUnitVectors(UP,v3.normalize())
  void dt
 })
 return <>
  <group ref={ref} visible={false}>
   <mesh rotation-x={Math.PI/2}><cylinderGeometry args={[.188,.202,.055,32]}/><meshStandardMaterial color="#b69245" metalness={.78} roughness={.28}/></mesh>
   <mesh position-z={.033}><circleGeometry args={[.172,42]}/><meshBasicMaterial map={map}/></mesh>
   <mesh position-z={.038}><torusGeometry args={[.178,.008,8,42]}/><meshStandardMaterial color="#f0c66f" emissive="#74461b" emissiveIntensity={.5} metalness={.64} roughness={.24}/></mesh>
  </group>
  <mesh ref={line} visible={false}><cylinderGeometry args={[1,1,1,7]}/><meshBasicMaterial color="#79dabb" transparent opacity={.5} blending={AdditiveBlending} depthWrite={false} toneMapped={false}/></mesh>
 </>
}
const UP=new Vector3(0,1,0)
const sideWalls=[[.553,.40,0,.065,.80,1.11],[-.553,.40,0,.065,.80,1.11],[0,.40,.553,1.11,.80,.065],[0,.40,-.553,1.11,.80,.065]] as const
function Gift({session,reduced,creative}:{session:ChristmasThiefSession;reduced:boolean;creative?:boolean}){
 const box=useRef<Group>(null),cap=useRef<Group>(null),light=useRef<Mesh>(null),weave=useRef<Group>(null)
 const map=usePaintedTexture(filigree)
 useFrame(()=>{
  const g=box.current,lid=cap.current,e=light.current;if(!g||!lid||!e)return
  const t=session.read(),intro=rise(t,T.gift-.22,T.gift+.62), charge=rise(t,6.65,10.22), lift=rise(t,T.seam,T.crack+.8), shutter=rise(t,T.crack+.96,T.aura+.02)
  g.visible=intro>.001&&shutter<.998
  if(!g.visible)return
  g.position.y=.12+intro*.22-shutter*.63
  g.scale.setScalar(intro*(1-.98*shutter))
  g.rotation.y=.27+intro*.12-(reduced?0:Math.sin(t*11)*charge*.006)
  g.rotation.z=reduced?0:charge*.007*Math.sin((t-T.gift)*25)
  lid.position.y=.84+lift*1.37;lid.position.x=lift*.40;lid.position.z=-lift*.27
  lid.rotation.x=-lift*.67;lid.rotation.z=-lift*.46;lid.rotation.y=lift*.33
  e.scale.set(1+.22*lift,.025+1.5*lift,1+.22*lift)
  const m=e.material as import('three').MeshBasicMaterial
  m.opacity=(.04+.31*lift+.28*charge)*(1-shutter)
  if(weave.current){
   weave.current.visible=charge>.1;weave.current.rotation.y=reduced?.88:t*(.42+.20*charge)
   weave.current.scale.setScalar(.85+charge*.26+lift*.36)
   for(const node of weave.current.children){
    const material=(node as Mesh).material as import('three').MeshBasicMaterial
    material.opacity=(.14+.52*charge)*(1-shutter)
   }
  }
 })
 return <group ref={box} visible={false}>
  <mesh position-y={.035}><boxGeometry args={[1.15,.075,1.15]}/><meshStandardMaterial color="#b48543" metalness={.72} roughness={.28}/></mesh>
  {sideWalls.map(([x,y,z,w,h,d],i)=><mesh key={i} position={[x,y,z]}><boxGeometry args={[w,h,d]}/><meshStandardMaterial map={map} metalness={creative?.18:.32} roughness={creative?.64:.52}/></mesh>)}
  {[-1,1].flatMap(x=>[-1,1].map(z=><mesh key={x+':'+z} position={[x*.57,.405,z*.57]}><boxGeometry args={[.037,.80,.037]}/><meshStandardMaterial color="#deb46e" metalness={.8} roughness={.3}/></mesh>))}
  {[-1,1].flatMap(s=>[
   <mesh key={'v'+s} position={[0,.42,s*.592]}><boxGeometry args={[.129,.80,.027]}/><meshStandardMaterial color="#d7a85a" metalness={.68} roughness={.27}/></mesh>,
   <mesh key={'h'+s} position={[s*.591,.42,0]}><boxGeometry args={[.026,.80,.128]}/><meshStandardMaterial color="#d7a85a" metalness={.68} roughness={.27}/></mesh>,
  ])}
  <mesh ref={light} position-y={.67}><sphereGeometry args={[.40,16,10]}/><meshBasicMaterial color="#4cffb5" transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false}/></mesh>
  <group ref={weave} visible={false} position-y={.52}>
   <mesh rotation={[-1.42,.59,.04]}><torusGeometry args={[.91,.013,8,90,Math.PI*1.65]}/><meshBasicMaterial color="#ffd97e" blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false}/></mesh>
   <mesh rotation={[-1.45,-.58,2.1]}><torusGeometry args={[.94,.008,8,90,Math.PI*1.55]}/><meshBasicMaterial color="#90fdd0" blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false}/></mesh>
  </group>
  <group ref={cap} position-y={.84}>
   <mesh><boxGeometry args={[1.21,.121,1.21]}/><meshStandardMaterial map={map} metalness={creative?.18:.32} roughness={creative?.64:.52}/></mesh>
   <mesh position-y={-.047}><boxGeometry args={[1.23,.035,1.23]}/><meshStandardMaterial color="#d9a95f" metalness={.72} roughness={.29}/></mesh>
   <mesh position-y={.067}><boxGeometry args={[1.21,.015,.15]}/><meshStandardMaterial color="#e1ae61" metalness={.74} roughness={.26}/></mesh>
   <mesh position-y={.068}><boxGeometry args={[.15,.015,1.21]}/><meshStandardMaterial color="#d39a55" metalness={.74} roughness={.25}/></mesh>
   {[-1,1].map(s=><mesh key={s} position={[s*.205,.21,0]} rotation={[1.31,s*.18,s*.15]} scale={[1.62,.63,.77]}><torusGeometry args={[.138,.048,10,34]}/><meshStandardMaterial color="#f2bc61" metalness={.72} roughness={.25}/></mesh>)}
   <mesh position-y={.151} scale={[1,.76,1]}><sphereGeometry args={[.081,18,12]}/><meshStandardMaterial color="#e2b269" metalness={.67} roughness={.27}/></mesh>
  </group>
 </group>
}
const vertex=`
attribute float seed;uniform float clock;uniform float ratio;uniform float fade;uniform float quiet;
varying float vSeed;varying float vAlpha;
void main(){
 float a=seed*90.498+clock*(.32+.17*fract(seed*129.))*quiet;
 float pulse=clamp((clock-10.25)*1.6,0.,1.);float wave=sin(pulse*1.57);
 float r=.50+1.65*fract(seed*56.)+.9*wave*(1.-pulse)*quiet;
 float h=(fract(seed*79.)-.15)*3.2;
 vec3 p=vec3(cos(a)*r,h+sin(a*.74)*.15,sin(a)*r);
 vec4 v=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*v;gl_PointSize=clamp((.9+3.1*pow(fract(seed*211.),5.))*ratio*(2.5/(-v.z)),.65,6.);
 vSeed=seed;vAlpha=fade*(.40+.60*pow(.5+.5*sin(clock*1.3+seed*179.),2.));
}`
const fragment=`
varying float vSeed;varying float vAlpha;
void main(){vec2 p=(gl_PointCoord-.5)*2.;float d=length(p);float c=1.-smoothstep(.04,1.,d);float s=pow(c,2.1);
 vec3 a=mix(vec3(.29,.92,.73),vec3(1.,.67,.33),step(.26,vSeed));gl_FragColor=vec4(a,s*vAlpha);}
`
function Glitter({session,reduced,quality}:Shared){
 const ratio=useThree(s=>s.gl.getPixelRatio())
 const [geometry,material]=useMemo(()=>{
  const len=quality==='low'?72:quality==='medium'?132:240
  const geo=new BufferGeometry(),p=new Float32Array(len*3),seeds=new Float32Array(len)
  for(let i=0;i<len;i++)seeds[i]=((i*611.1237)%1000)/1000
  geo.setAttribute('position',new BufferAttribute(p,3));geo.setAttribute('seed',new BufferAttribute(seeds,1))
  const mat=new ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{clock:{value:0},ratio:{value:Math.min(ratio,1.5)},fade:{value:.3},quiet:{value:reduced?.16:1}},
   blending:AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false})
  return [geo,mat]
 },[quality,reduced,ratio])
 useEffect(()=>()=>{geometry.dispose();material.dispose()},[geometry,material])
 useFrame(()=>{const t=session.read();material.uniforms.clock!.value=t>=T.final?t+performance.now()/9000:t;material.uniforms.fade!.value=.28+.38*rise(t,T.seam,T.crack)-.25*rise(t,T.crack,T.aura)})
 return <points geometry={geometry} material={material} frustumCulled={false}/>
}
function Halo({session,creative,reduced}: {session:ChristmasThiefSession;creative?:boolean;reduced?:boolean}){
 const pulse=useRef<Mesh>(null),panel=useRef<Mesh>(null),floor=useRef<Group>(null)
 useFrame(({camera})=>{
  const t=session.read(),r=rise(t,T.crack-.08,T.crack+1.3),p=pulse.current,b=panel.current
  if(p){
   p.visible=r>0&&r<.997;p.scale.setScalar(.3+r*2.35)
   ;(p.material as import('three').MeshBasicMaterial).opacity=.64*(1-r)
  }
  if(b){
   const m=b.material as ShaderMaterial;m.uniforms.power!.value=.7+.11*rise(t,T.gift,T.seam)+.33*Math.sin(r*Math.PI)
   v3.set(camera.position.x,0,camera.position.z).normalize()
   b.position.set(-v3.x*3.6,1.30,-v3.z*3.6);b.lookAt(0,1.30,0)
  }
  if(floor.current)floor.current.rotation.y=creative&&reduced?0:-t*.047
 })
 const glow=useMemo(()=>({power:{value:1}}),[])
 return <>
  <mesh position={[0,1.30,-3.6]} ref={panel}>
   <planeGeometry args={[19,12]}/><shaderMaterial uniforms={glow} depthWrite={false} toneMapped={false}
    vertexShader="varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
    fragmentShader="uniform float power;varying vec2 vUV;void main(){vec2 q=(vUV-.5)*vec2(4.,2.8);float d=length(q);vec3 c=vec3(.012,.035,.043)+exp(-d*d*3.)*vec3(.022,.194,.150)*power+exp(-d*5.)*vec3(.09,.16,.11);gl_FragColor=vec4(c,1.);}" />
  </mesh>
  <group ref={floor} rotation={[0,0,0]}>
   <mesh position-y={-.14}><cylinderGeometry args={[1.40,1.49,.22,72]}/><meshStandardMaterial color="#082b25" metalness={.48} roughness={.38}/></mesh>
   <mesh position-y={-.229}><cylinderGeometry args={[1.56,1.60,.045,72]}/><meshStandardMaterial color="#967345" metalness={.67} roughness={.31}/></mesh>
   {[1.37,1.30,1.17].map((r,i)=><mesh key={r} rotation-x={-Math.PI/2} position-y={-.021+i*.001}><torusGeometry args={[r,.006+i*.001,7,90]}/><meshStandardMaterial color="#deb971" emissive="#99652a" emissiveIntensity={1.05}/></mesh>)}
   {!creative&&Array.from({length:24},(_,i)=>{
    const a=2*Math.PI*i/24
    return <mesh key={i} position={[Math.cos(a)*1.245,-.018,Math.sin(a)*1.245]} rotation-y={-a}><boxGeometry args={[i%3===0?.077:.042,.006,.008]}/><meshBasicMaterial color={i%3===0?'#ead28b':'#9bc7a2'}/></mesh>
   })}
  </group>
  <mesh ref={pulse} visible={false} rotation-x={-Math.PI/2} position-y={.012}><torusGeometry args={[1,.011,7,96]}/><meshBasicMaterial color="#95ffd0" blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false}/></mesh>
 </>
}
function AuraBirth({session,reduced,quality}:Shared){
 const bridge=useRef<Group>(null),show=useRef<Group>(null),token=useRef<Group>(null)
 const visible=useStableVisibility(session)
 useFrame(()=>{
  const t=session.read(),a=rise(t,T.crown,T.aura+.26),b=rise(t,T.aura-.27,T.aura+.68)
  if(bridge.current){bridge.current.visible=a>.001&&b<.994;bridge.current.position.y=.32+a*1.25;bridge.current.scale.setScalar(.61+a*.60);bridge.current.rotation.y=.6+a*1.59;bridge.current.rotation.z=.20*(1-a)}
  if(show.current){show.current.visible=b>.001;show.current.scale.setScalar(b);show.current.rotation.y=reduced?0:.19*Math.sin(Math.min(t,T.final)*.6)}
  if(token.current)token.current.rotation.y=(t>=T.final?performance.now()/3500:t*.42)*(reduced?0:1)
 })
 return <>
  <group ref={bridge} visible={false}><Crown detail="close"/></group>
  {visible&&<group ref={show} position-y={.20}>
   <group ref={token} position={[0,.26,0]}>
    <mesh><icosahedronGeometry args={[.285,1]}/><meshStandardMaterial color="#daf7df" metalness={.56} roughness={.24} emissive="#2b9873" emissiveIntensity={.29} flatShading/></mesh>
    <mesh scale={.932}><dodecahedronGeometry args={[.265]}/><meshStandardMaterial color="#04292b" metalness={.55} roughness={.28} wireframe/></mesh>
    <mesh position-y={-.28}><cylinderGeometry args={[.26,.26,.026,40]}/><meshStandardMaterial color="#d8ab65" metalness={.72} roughness={.30}/></mesh>
   </group>
   <ChristmasThiefAura target={show} radius={.69} quality={quality==='ultra'?'high':quality} intensity={1.1} detail="close" reducedMotion={reduced}/>
  </group>}
 </>
}
function useStableVisibility(s:ChristmasThiefSession):boolean{
 // A single React update to lazily attach the actual aura when its phase is approaching.
 const [v,set]=useState(false)
 const fired=useRef(false)
 useFrame(()=>{if(!fired.current&&s.read()>=T.aura){fired.current=true;set(true)}})
 return v
}
/** Architectural proscenium behind the original gift and timed reveal. It never
 * competes with the centre: profile beams catch the icy rim light; their stepped
 * depth is visible on the moving camera without additional textures or passes. */
function ArchiveVault({ session, reduced }: Pick<Shared, 'session' | 'reduced'>) {
 const key=useRef<PointLight>(null), latch=useRef<PointLight>(null)
 const [stone,brass,frame,arch,trim]=useMemo(()=>{
  const outline=(w:number,h:number,thickness:number)=>{
   const shape=new Shape()
   const curve=(x:number,y:number,d:number)=>{
    shape.lineTo(x,y)
    shape.bezierCurveTo(x,y+h*.34,d,y+h*.62,0,y+h*.67)
    shape.bezierCurveTo(-d,y+h*.62,-x,y+h*.34,-x,y)
   }
   shape.moveTo(w,-.24)
   curve(w,h*.48,w*.65)
   shape.lineTo(-w,-.24);shape.lineTo(-w+thickness,-.24)
   const x=w-thickness,y=h*.48-thickness*.35
   shape.lineTo(-x,y)
   shape.bezierCurveTo(-x,y+h*.34,-x*.65,y+h*.62-thickness,0,y+h*.67-thickness)
   shape.bezierCurveTo(x*.65,y+h*.62-thickness,x,y+h*.34,x,y)
   shape.lineTo(x,-.24);shape.closePath()
   return shape
  }
  return [
   new MeshStandardMaterial({color:'#16282b',metalness:.20,roughness:.82}),
   new MeshStandardMaterial({color:'#5d4d37',metalness:.57,roughness:.53}),
   new MeshStandardMaterial({color:'#29413f',metalness:.30,roughness:.66}),
   new ExtrudeGeometry(outline(2.28,3.8,.22),{depth:.16,bevelThickness:.028,bevelSize:.034,bevelSegments:2,steps:1,curveSegments:18}),
   new ExtrudeGeometry(outline(2.05,3.48,.028),{depth:.024,bevelEnabled:false,steps:1,curveSegments:18}),
  ] as const
 },[])
 useEffect(()=>()=>{stone.dispose();brass.dispose();frame.dispose();arch.dispose();trim.dispose()},[stone,brass,frame,arch,trim])
 useFrame(()=>{
  const t=session.read()
  if(key.current)key.current.intensity=reduced?9:5+3*rise(t,T.gift,T.seam)+6*rise(t,T.aura,T.title)
  if(latch.current)latch.current.intensity=reduced?4:2+8*rise(t,T.seam,T.crack)-5*rise(t,T.crack,T.aura)
 })
 return <>
  <group position={[0,-.17,-2.62]}>
   {[-.62,.08,.56].map((z,i)=><mesh key={z} geometry={arch} material={i===2?frame:stone} scale={[1+i*.11,1+i*.12,1]} position-z={z} />)}
   <mesh geometry={trim} material={brass} position-z={.76} />
   {[-1,1].map(side=><group key={side} position={[side*2.7,.50,.53]}>
    <mesh><boxGeometry args={[.68,1.52,.40]} /><primitive object={stone} attach="material"/></mesh>
    <mesh position={[0,.80,.015]}><boxGeometry args={[.78,.09,.48]} /><primitive object={frame} attach="material"/></mesh>
    <mesh position={[0,-.58,.22]}><boxGeometry args={[.45,.025,.02]} /><primitive object={brass} attach="material"/></mesh>
   </group>)}
  </group>
  <pointLight ref={key} position={[-2.25,2.1,-1.25]} intensity={6} distance={7} color="#7ab6d3" decay={2}/>
  <pointLight ref={latch} position={[1.14,1.68,-.52]} intensity={3} distance={4.5} color="#f0bc78" decay={2}/>
 </>
}
function Theatre(props:Shared){
 return <>
  <ambientLight intensity={.31} color="#c7ebde"/>
  <directionalLight position={[2.8,4,3.8]} intensity={3.5} color="#ffdb9c"/>
  <directionalLight position={[-3.8,1.7,-2.5]} intensity={2.2} color="#6eecc7"/>
  <directionalLight position={[0,3,-4.8]} intensity={1.7} color="#abcbe4"/>
  <pointLight position={[0,.31,.7]} color="#8bffc6" intensity={3.3} distance={5}/>
  {props.creative&&<ArchiveVault session={props.session} reduced={props.reduced}/>}
  <Halo session={props.session} creative={props.creative} reduced={props.reduced}/>
  {props.creative&&<PrizeEngraving session={props.session} reduced={props.reduced}/>}
  <Glitter {...props}/>
  {THIEF_SIGILS.map((_,i)=><Medallion key={i} i={i} {...props}/>)}
  <Gift session={props.session} reduced={props.reduced} creative={props.creative}/>
  <AuraBirth {...props}/>
 </>
}
const setEnvironment=(gl:WebGLRenderer,sc:Scene)=>{
 const room=new RoomEnvironment(), pmrem=new PMREMGenerator(gl)
 let texture:ReturnType<PMREMGenerator['fromScene']>|null=null
 try{texture=pmrem.fromScene(room,.05,.1,24,{size:96});sc.environment=texture.texture;sc.environmentIntensity=.53}
 catch{/* Direct lights remain as fallback. */}
 room.dispose();pmrem.dispose()
 return ()=>{sc.environment=null;texture?.dispose()}
}
export function ChristmasThiefCinematicLayer({session,reduced=false,quality='high',creative=false}:Props){
 const {gl,size}=useThree(), scene=useMemo(()=>{const s=new Scene();s.background=new Color('#07141c');return s},[])
 const camera=useMemo(()=>new PerspectiveCamera(38,1,.05,30),[])
 const smooth=useRef({orbit:0,pitch:0,zoom:1})
 const warmed=useRef(false)
 useEffect(()=>setEnvironment(gl,scene),[gl,scene])
 useFrame((_,dt)=>{
  const t=session.read(),portrait=size.width<size.height*.92,y=ease(t),after=rise(t,T.crack,T.aura+.8),near=rise(t,T.gift,T.seam)
  const a=smooth.current
  a.orbit=reduced?session.orbit:damp(a.orbit,session.orbit,dt)
  a.pitch=reduced?session.pitch:damp(a.pitch,session.pitch,dt)
  a.zoom=reduced?session.scale:damp(a.zoom,session.scale,dt)
  const radius=(portrait?6.6:5.25)+.38*y-.86*near+.70*after
  const tilt=.22+after*.06+a.pitch, angle=.16-.13*near+.22*after+a.orbit
  camera.position.set(Math.sin(angle)*radius/a.zoom,1.40+Math.sin(tilt)*radius/a.zoom,Math.cos(angle)*radius/a.zoom)
  camera.lookAt(0,portrait?.82:.87,0)
  camera.aspect=Math.max(.31,size.width/Math.max(1,size.height))
  // Lift the active stage when the bottom title takes over. On landscape, give copy its own column.
  camera.setViewOffset(size.width,size.height,(!portrait?size.width*.15*rise(t,T.title,T.title+.65):0),size.height*(portrait?.10*rise(t,T.title,T.title+.55):.01),size.width,size.height)
  camera.updateProjectionMatrix()
  const tone=gl.toneMapping,exp=gl.toneMappingExposure
  gl.toneMapping=ACESFilmicToneMapping;gl.toneMappingExposure=1.18
  try{
   if(!warmed.current){
    warmed.current=true
    const hide:import('three').Object3D[]=[]
    scene.traverse(o=>{if(!o.visible){hide.push(o);o.visible=true}})
    try{gl.compile(scene,camera)}catch{/* first actual render is the fallback */}
    finally{for(const o of hide)o.visible=false}
   }
   gl.render(scene,camera)
   // Do not spend the opening symbol intervals on cold WebGL compilation.
   if(!document.hidden)session.start()
  }finally{gl.toneMapping=tone;gl.toneMappingExposure=exp}
 },100)
 return createPortal(<Theatre session={session} reduced={reduced} quality={quality} creative={creative}/>,scene,{camera})
}
const ease=(t:number)=>rise(t,.0,2.9)
