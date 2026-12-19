'use client'
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {useFrame} from '@react-three/fiber'
import {BoxGeometry,Color,Euler,Float32BufferAttribute,Group,Matrix4,Quaternion,SphereGeometry,Vector3,type MeshStandardMaterial} from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {SoftShadow} from '../easter-eggs/CameoHumanoid'
import type {ResidentsRuntime} from './runtime'
import {roleById,type ResidentRole} from './catalog'

type Vec=[number,number,number]
type Prop=NonNullable<ReturnType<ResidentsRuntime['sceneProp']>>
const palette={gold:'#f1cf75',ink:'#11283a',metal:'#9ab3c0',cream:'#ffe2ae',mint:'#8effbd',ice:'#aeeeff',cardboard:'#cc9362',red:'#f24a52',green:'#50bf61',violet:'#cf7cff'}
const noninteractive=()=>null
const B=({p,s,c,r,shine=0}:{p:Vec;s:Vec;c:string;r?:Vec;shine?:number})=>
 <mesh position={p} rotation={r} raycast={noninteractive}><boxGeometry args={s}/><meshStandardMaterial color={c} roughness={.71} metalness={shine} emissive={c} emissiveIntensity={.29}/></mesh>
const O=({p,s,c,r}:{p:Vec;s:Vec;c:string;r?:Vec})=>
 <mesh position={p} scale={s} rotation={r} raycast={noninteractive}><sphereGeometry args={[1,14,9]}/><meshStandardMaterial color={c} roughness={.64} emissive={c} emissiveIntensity={.27}/></mesh>
const Ring=({p,radius,w,c,r}:{p:Vec;radius:number;w:number;c:string;r?:Vec})=>
 <mesh position={p} rotation={r} raycast={noninteractive}><torusGeometry args={[radius,w,6,36]}/><meshStandardMaterial color={c} emissive={c} emissiveIntensity={.72}/></mesh>

const segment:readonly [Vec,Vec][]=[
 [[0,.085,0],[.071,.015,.008]],[[.041,.048,0],[.015,.057,.008]],[[.041,-.027,0],[.015,.057,.008]],
 [[0,-.065,0],[.071,.015,.008]],[[-.041,-.027,0],[.015,.057,.008]],[[-.041,.048,0],[.015,.057,.008]],[[0,.01,0],[.071,.015,.008]]
]
const numerals:Record<'0'|'1'|'2'|'7',number[]>={'0':[0,1,2,3,4,5],'1':[1,2],'2':[0,1,6,4,3],'7':[0,1,2]}
function Digit({v,x,c}:{v:keyof typeof numerals;x:number;c:string}){
 return <group position={[x,0,.068]}>{numerals[v].map(i=><B key={i} p={segment[i][0]} s={segment[i][1]} c={c}/>)}</group>
}
function Score({rematch}:{rematch:boolean}){
 return <>
  <B p={[0,.041,0]} s={[.38,.074,.21]} c="#15263e" shine={.4}/>
  <group position={[0,.194,0]} rotation-x={-.55}>
   <B p={[0,0,0]} s={[.56,.248,.085]} c={palette.gold} shine={.45}/>
   <B p={[0,0,.048]} s={[.534,.219,.02]} c="#0d2735"/>
   {rematch?<><Digit v="1" x={-.197} c={palette.cream}/><Digit v="0" x={-.083} c={palette.cream}/></>:<Digit v="2" x={-.13} c={palette.mint}/>}
   <Digit v={rematch?'0':'1'} x={.145} c={palette.ice}/>
   {[-.035,.035].map(y=><O key={y} p={[.032,y,.065]} s={[.009,.009,.009]} c={palette.gold}/>)}
  </group>
 </>
}
function Mannequin(){
 const silicone='#dca482'
 return <>
  {[-.14,.14].flatMap(x=>[-.12,.12].map(z=><B key={x+':'+z} p={[x,.057,z]} s={[.029,.11,.029]} c={palette.metal} shine={.35}/>))}
  <B p={[0,.112,0]} s={[.397,.047,.30]} c="#3a918d"/>
  <B p={[.04,.138,0]} s={[.267,.018,.27]} c="#7fc9ba"/>
  <O p={[-.015,.176,0]} s={[.124,.049,.091]} c={silicone}/>
  <O p={[-.124,.188,0]} s={[.062,.056,.055]} c={silicone}/>
  <O p={[-.147,.228,.003]} s={[.022,.018,.018]} c="#e5b093"/>
  {[-.09,.09].map(z=><O key={z} p={[.012,.171,z]} s={[.087,.031,.023]} r={[0,z<0?-.2:.2,0]} c={silicone}/>)}
  <B p={[.121,.177,0]} s={[.113,.069,.154]} c="#9acca6"/>
  <B p={[.115,.216,0]} s={[.06,.006,.02]} c="#edfba9"/><B p={[.115,.217,0]} s={[.019,.005,.06]} c="#edfba9"/>
 </>
}
function Jersey(){
 return <>
  <B p={[0,.02,0]} s={[.34,.039,.155]} c="#292c36"/>
  <B p={[0,.152,0]} s={[.024,.29,.024]} c={palette.metal} shine={.54}/>
  <group position={[0,.27,.03]} rotation-x={-.32}>
   <B p={[0,0,0]} s={[.224,.246,.029]} c="#2864df"/>
   {[-1,1].map(x=><B key={x} p={[x*.141,.06,0]} s={[.087,.098,.027]} c="#306adf" r={[0,0,-x*.38]}/>)}
   <B p={[0,-.078,.017]} s={[.222,.045,.009]} c="#f8f6e5"/>
   <B p={[0,-.08,.025]} s={[.222,.014,.006]} c="#eb343b"/>
   {[0,1,2,3,4].map(i=><O key={i} p={[-.073+i*.025,-.075+.018*Math.sin(i*Math.PI/4),.034]} s={[.005,.005,.004]} c={palette.gold}/>)}
   <Ring p={[0,.122,.016]} radius={.047} w={.009} c="#e5edfc"/>
  </group>
 </>
}
function Scarf(){
 return <>
  <B p={[0,.033,0]} s={[.291,.055,.16]} c="#252638"/>
  <B p={[0,.118,0]} s={[.026,.218,.026]} c={palette.metal}/>
  <group position={[0,.188,.02]} rotation-x={-.45}>
   {Array.from({length:11},(_,i)=><B key={i} p={[(i-5)*.032,.015*Math.cos(i*1.6),.012*Math.sin(i*1.6)]} s={[.034,.117,.018]} c={i===5||i===0||i===10?palette.cream:i%3===0?'#97182a':'#d53138'}/>)}
   {[-1,1].map(x=><group key={x} position={[x*.187,0,0]}>
    {[-.033,-.011,.011,.033].map(y=><B key={y} p={[x*.012,y,0]} s={[.032,.008,.012]} c={palette.gold} r={[0,0,y*5]}/>)}
   </group>)}
   <group position={[0,-.001,.032]} scale={.58}><Digit v="1" x={-.058} c="#fff3ba"/><Digit v="0" x={.058} c="#fff3ba"/></group>
  </group>
 </>
}
function Bag({cake}:{cake:boolean}){
 return cake?<group>
  <B p={[0,.019,0]} s={[.35,.034,.22]} c="#ece0cc"/>
  <O p={[0,.047,0]} s={[.138,.025,.089]} c="#8e4a4b"/>
  <B p={[0,.083,0]} s={[.196,.079,.119]} c="#f4b47e"/>
  <B p={[0,.122,0]} s={[.205,.019,.123]} c="#ffd0db"/>
  {[-.057,.008,.064].map(x=><O key={x} p={[x,.147,.012]} s={[.026,.021,.022]} c="#db384a"/>)}
 </group>:<>
  <B p={[0,.119,0]} s={[.297,.213,.185]} c={palette.cardboard}/>
  <B p={[0,.222,0]} s={[.307,.028,.196]} c="#e1ae78"/>
  <Ring p={[-.012,.231,.0]} radius={.07} w={.012} c="#ffdd9c"/>
  <B p={[0,.15,.097]} s={[.092,.036,.009]} c="#f7e4c1"/>
  <B p={[0,.095,.098]} s={[.152,.018,.011]} c="#b9594d"/>
 </>
}
function Resources({kind}:{kind:string}){
 if(kind==='tarragon-bottle')return <>
  <O p={[0,.092,0]} s={[.082,.091,.081]} c="#25854a"/>
  <B p={[0,.171,0]} s={[.075,.154,.075]} c="#47b662"/>
  <B p={[0,.252,0]} s={[.085,.024,.083]} c={palette.gold}/>
  <B p={[0,.137,.042]} s={[.077,.059,.009]} c="#dcef9a"/>
 </>;
 if(kind==='potato-crate')return <>
  <B p={[0,.053,0]} s={[.315,.096,.23]} c="#a5673e"/>
  {[-1,0,1].map(i=>[-1,1].map(j=><O key={i+':'+j} p={[i*.087,.104+Math.abs(i)*.005,j*.058]} s={[.05,.035,.041]} c={j>0?'#c89557':'#d8ac65'}/>))}
 </>;
 return <>
  <O p={[0,.06,0]} s={[.146,.053,.138]} c="#68b795"/>
  <O p={[0,.092,0]} s={[.129,.018,.127]} c={kind==='empty-dumplings-bowl'?'#355a49':'#765235'}/>
  {kind!=='empty-dumplings-bowl'&&Array.from({length:6},(_,i)=><O key={i} p={[Math.sin(i*Math.PI/3)*.07,.119,Math.cos(i*Math.PI/3)*.07]} s={[.034,.023,.024]} r={[0,i*Math.PI/3,0]} c="#eacfa4"/>)}
 </>
}
type Part={shape:'box'|'round';p:Vec;s:Vec;c:string;r?:Vec;glow?:number;rough?:number;metal?:number}
const part=(shape:Part['shape'],p:Vec,s:Vec,c:string,r?:Vec,rough=shape==='box'?.71:.64,metal=0,glow=shape==='box'?.29:.27):Part=>({shape,p,s,c,r,rough,metal,glow})
const boxPart=(p:Vec,s:Vec,c:string,r?:Vec,rough?:number,metal?:number,glow?:number)=>part('box',p,s,c,r,rough,metal,glow)
const roundPart=(p:Vec,s:Vec,c:string,r?:Vec)=>part('round',p,s,c,r)
const placed=(p:Vec,scale:number,items:readonly Part[])=>items.map(item=>({...item,p:p.map((x,i)=>x+item.p[i]*scale) as Vec,s:item.s.map(x=>x*scale) as Vec}))
const tableParts:readonly Part[]=[
 ...[-.126,.126].flatMap(x=>[-.068,.068].map(z=>boxPart([x,.078,z],[.026,.155,.026],'#493a38',[0,0,x*.30]))),
 boxPart([0,.13,0],[.30,.041,.19],'#6b4c37'),
 ...[-.06,0,.06].map(z=>boxPart([0,.159,z],[.338,.027,.056],z===0?'#ab7d53':'#895c44')),
 ...placed([-.047,.17,.015],.54,[
  roundPart([0,.06,0],[.146,.053,.138],'#68b795'),
  roundPart([0,.092,0],[.129,.018,.127],'#765235'),
  ...Array.from({length:6},(_,i)=>roundPart([Math.sin(i*Math.PI/3)*.07,.119,Math.cos(i*Math.PI/3)*.07],[.034,.023,.024],'#eacfa4',[0,i*Math.PI/3,0])),
 ]),
 ...placed([.104,.169,-.044],.54,[
  roundPart([0,.092,0],[.082,.091,.081],'#25854a'),
  boxPart([0,.171,0],[.075,.154,.075],'#47b662'),
  boxPart([0,.252,0],[.085,.024,.083],palette.gold),
  boxPart([0,.137,.042],[.077,.059,.009],'#dcef9a'),
 ]),
 boxPart([-.125,.177,-.022],[.034,.009,.071],'#dda69b',[0,.33,0]),
 boxPart([-.13,.185,-.018],[.008,.005,.056],'#c8d8dd',[0,.47,0],.71,.5),
]
const benchParts:readonly Part[]=[
 ...[-.053,0,.053].map(z=>boxPart([0,.147,z],[.425,.024,.044],'#88684a',undefined,.83,0,0)),
 ...[.200,.227].map((y,i)=>boxPart([0,y,-.088-i*.006],[.425,.037,.021],'#9f7753',[.11,0,0],.88,0,0)),
 ...[-.16,.16].flatMap(x=>[
  boxPart([x,.075,.022],[.027,.148,.126],'#263448',undefined,.75,.23,0),
  boxPart([x,.185,-.074],[.023,.115,.025],'#263448',[.12,0,0],.75,.23,0),
 ]),
]
const withLocalPbr:MeshStandardMaterial['onBeforeCompile']=shader=>{
 shader.vertexShader='attribute vec3 setPbr; varying vec3 vSetPbr;\n'+shader.vertexShader
  .replace('#include <color_vertex>','#include <color_vertex>\nvSetPbr = setPbr;')
 shader.fragmentShader='varying vec3 vSetPbr;\n'+shader.fragmentShader
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor = vSetPbr.x;')
  .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor = vSetPbr.y;')
  .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vSetPbr.z;')
}
const localPbrKey=()=>'resident-static-v53-vertex-pbr'
function StaticSet({parts}:{parts:readonly Part[]}){
 const geometry=useMemo(()=>{
  const pieces=parts.map(spec=>{
   const geo=spec.shape==='box'?new BoxGeometry(1,1,1):new SphereGeometry(1,14,9)
   const {p,s,r,c}=spec
   geo.applyMatrix4(new Matrix4().compose(new Vector3(...p),new Quaternion().setFromEuler(new Euler(...(r??[0,0,0]))),new Vector3(...s)))
   const color=new Color(c)
   const count=geo.getAttribute('position').count
   const values=new Float32Array(count*3),pbr=new Float32Array(count*3)
   for(let i=0;i<values.length;i+=3){
    values[i]=color.r;values[i+1]=color.g;values[i+2]=color.b
    pbr[i]=spec.rough??.71;pbr[i+1]=spec.metal??0;pbr[i+2]=spec.glow??0
   }
   geo.setAttribute('color',new Float32BufferAttribute(values,3))
   geo.setAttribute('setPbr',new Float32BufferAttribute(pbr,3))
   return geo
  })
  const mesh=mergeGeometries(pieces)
  for(const g of pieces)g.dispose()
  mesh.computeBoundingSphere()
  return mesh
 },[parts])
 useEffect(()=>()=>geometry.dispose(),[geometry])
 return <mesh geometry={geometry} raycast={noninteractive}>
  <meshStandardMaterial vertexColors onBeforeCompile={withLocalPbr} customProgramCacheKey={localPbrKey}/>
 </mesh>
}
/** Fixed market set: one shaded mesh + contact shadow. */
export function FazzyMarketTable({r}:{r:ResidentRole}){
 return <group name="Fazzy / west market dumplings and tarragon"
  position={[(r.home[0]-.5)*20+.234,.109,(r.home[1]-.5)*10-.112]} rotation-y={.29}>
  <SoftShadow s={[.42,.27]} o={.62} p={[0,.002,0]}/>
  <StaticSet parts={tableParts}/>
 </group>
}
export function RiverBench({r}:{r:ResidentRole}){
 return <group name="Malder / riverside bench" position={[(r.home[0]-.5)*20,.109,(r.home[1]-.5)*10]} rotation-y={r.yaw}>
  <group position={[0,0,-.125]}>
   <SoftShadow s={[.50,.24]} o={.59} p={[0,.002,0]}/>
   <StaticSet parts={benchParts}/>
  </group>
 </group>
}
function DeskTile({kind}:{kind:string}){
 const map=kind==='campaign-war-map', phone=kind==='mute-icon'||kind==='phone-ring', cal=kind==='tomorrow-calendar', way=kind==='wayfinding-sign'
 return <group rotation-x={-.48} position={[0,.11,0]} scale={phone?.86:1}>
  <B p={[0,0,0]} s={[phone?.132:.364,.215,.034]} c={map?'#a16a38':'#26384d'} shine={.29}/>
  <B p={[0,0,.02]} s={[phone?.113:.336,.183,.009]} c={map?'#436460':cal?'#d95251':'#223a50'}/>
  {phone?<>
   <Ring p={[0,.022,.03]} radius={.03} w={.008} c={kind==='mute-icon'?'#ff6469':palette.mint}/>
   <B p={[0,-.032,.033]} s={[kind==='mute-icon'?.074:.036,.012,.008]} c="#e7fff8" r={[0,0,kind==='mute-icon'?.65:0]}/>
  </>:cal?<Digit v="7" x={0} c={palette.cream}/>:way?<>
   <B p={[.027,0,.028]} s={[.175,.026,.008]} c={palette.cream}/>
   {[-1,1].map(i=><B key={i} p={[.102,i*.022,.028]} s={[.067,.019,.008]} c={palette.cream} r={[0,0,-i*.63]}/>)}
  </>:<>
   {[[-.11,.011],[.105,.037],[-.006,-.049],[.051,.071]].map(([x,y],i)=><B key={i} p={[x,y,.028]} s={[map?.062:.077,.016+i*.006,.006]} c={[palette.gold,palette.mint,palette.ice,palette.red][i]} r={[0,0,map?.3*(i-1):0]}/>)}
  </>}
 </group>
}
function ObjectFor({kind}:{kind:string}):ReactNode{
 switch(kind){
  case 'rematch-score':case 'match-panel':return <Score rematch={kind==='rematch-score'}/>
  case 'training-mannequin':return <Mannequin/>
  case 'cape-verde-shirt':return <Jersey/>
  case 'rashford-scarf':return <Scarf/>
  case 'delivery-bag':case 'dessert':return <Bag cake={kind==='dessert'}/>
  case 'tarragon-bottle':case 'potato-crate':case 'dumplings-bowl':case 'empty-dumplings-bowl':return <Resources kind={kind}/>
  case 'campaign-war-map':case 'open-tablet':case 'tomorrow-calendar':case 'wayfinding-sign':case 'mute-icon':case 'phone-ring':return <DeskTile kind={kind}/>
  default:return null // Guitar and dumbbell are already carried by the approved actors.
 }
}
const carriedKinds=new Set(['guitar','dumbbell','reaction-pause'])
export function FriendsProps({runtime}:{runtime:ResidentsRuntime}){
 const root=useRef<Group>(null)
 const key=useRef(''),started=useRef(0)
 const [current,select]=useState<Prop|null>(null)
 useFrame(()=>{
  const o=root.current
  if(!o)return
  const p=runtime.sceneProp(),b=runtime.view
  const a=p?runtime.actors[p.id]:null
  const fazzyHome=roleById.fazzy.home
  const onMarketTable=p?.id==='fazzy'&&a&&Math.abs(a.u-fazzyHome[0])<.014&&Math.abs(a.v-fazzyHome[1])<.026
   &&(p.kind==='dumplings-bowl'||p.kind==='tarragon-bottle')
  const show=p&&b&&a&&!onMarketTable&&runtime.enabled&&!runtime.paused&&!carriedKinds.has(p.kind)&&a.visibility>.50&&a.u>b[0]-.009&&a.u<b[2]+.009&&a.v>b[1]-.018&&a.v<b[3]+.018
  const next=show?p.id+'/'+p.kind:''
  if(next!==key.current){key.current=next;started.current=runtime.time;select(show?p:null)}
  o.visible=!!(show&&current?.id===p.id&&current?.kind===p.kind)
  if(!show||!o.visible)return
  const age=Math.max(0,runtime.time-started.current)
  const offset=.33
  o.position.set((a.u-.5)*20+Math.cos(a.yaw)*offset,.114,(a.v-.5)*10-Math.sin(a.yaw)*offset-.04)
  o.rotation.y=a.yaw*.45
  const s=runtime.reduced?1:Math.min(1,.82+age*.64)
  o.scale.setScalar(s*.82)
 },-1)
 return <group ref={root} visible={false} name="V5.1 / Resident scene props">
  {current&&<group name={'V5.1 prop: '+current.kind}>
   <SoftShadow s={[.33,.23]} o={.42} p={[0,.002,0]}/>
   <ObjectFor kind={current.kind}/>
  </group>}
 </group>
}
