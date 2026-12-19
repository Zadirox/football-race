import {useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Vector2,Vector3} from 'three'
import type {Group,Mesh} from 'three'
import type {EggVisualProps} from './types'
import {PassengerPortal} from './PassengerPortal'
import {Bead,Box,CameoBatch,Rod,SoftShadow,poseRod,settle,useWardrobe} from './CameoHumanoid'

const colors={
  nightCoat:'#25414c',rearCoat:'#1a2636',sleeveCoat:'#304652',trimCloth:'#60786a',
  goldCloth:'#d09a49',clothTassel:'#916748',pants:'#232b34',boot:'#231b21',sole:'#867971',
  skin:'#d1a183',ear:'#c08775',grayHat:'#343541',ribbonHat:'#69434b',grayMoustache:'#504044',
  pale:'#e6d9bb',eye:'#120e14',gloveCloth:'#2a232c',caseLeather:'#5c3231',caseBorder:'#946041',
  caseInner:'#59445b',brass:'#d6a86a',caseHandle:'#340e10',innerPillow:'#c79b6d',
  warmGold:'#fdd48a', stitch:'#b0aa97',nightPepper:'#1e3640', lapelThread:'#537581',
}
const profile=[
 [.17,0],[.236,.014],[.285,.071],[.271,.22],[.227,.401],[.219,.472],[.244,.552],
 [.208,.617],[.110,.642],[.074,.64],
]
export function Passenger({state}:EggVisualProps) {
 const m=useWardrobe(colors)
 const body=useRef<Group>(null),head=useRef<Group>(null),caseRig=useRef<Group>(null)
 const caseShadow=useRef<Group>(null)
 const lid=useRef<Group>(null),cuffL=useRef<Group>(null),cuffR=useRef<Group>(null)
 const leftUpper=useRef<Mesh>(null),rightUpper=useRef<Mesh>(null),leftFore=useRef<Mesh>(null),rightFore=useRef<Mesh>(null)
 const pts=useMemo(()=>Array.from({length:6},()=>new Vector3()),[])
 const curve=useMemo(()=>profile.map(([x,y])=>new Vector2(x,y)),[])
 const interest=useRef(0),glance=useRef(0)
 useFrame((_,d)=>{
   const f=state.current,t=f.time,hover=f.phase==='hover',live=f.phase==='active',e=f.elapsed
   const reduced=f.reduced?.26:1
   const reveal=live?settle((e-.93)/.76)*(1-settle((e-8.67)/.66)):0
   const lowers=live?settle((e-.39)/.59)*(1-settle((e-9.17)/.71)):0
   const bracing=live?settle((e-1.6)/.49)*(1-settle((e-4.1)/.83)):0
   const coda=live?settle((e-9.51)/.22)*(1-settle((e-10.12)/.51)):0
   const hide=hover?.89:0
   const k=1-Math.exp(-Math.min(.10,d)*11)
   interest.current+=(hide-interest.current)*k
   const crouch=lowers*.17
   const aim=Math.atan2(f.aimX,(f.aimX||f.aimZ)?f.aimZ:1)
   const sneaky=hover?(-.47+Math.max(-1.3,Math.min(1.3,aim))*.44):
     live?(e<.93?.69*Math.sin(e*10.4-1.1):.16+bracing*-.44+settle((e-2.7)/2.07)*.71-coda*.83):Math.sin(t*.73+1.4)*.31
   glance.current+=(sneaky-glance.current)*k
   if(body.current){
     body.current.rotation.x=-.38-crouch+bracing*.21
     body.current.rotation.y=(glance.current*.25-interest.current*.23)*reduced
     body.current.rotation.z=.015*Math.sin(t*1.1)*reduced+interest.current*.044-bracing*.11+coda*.047
     body.current.position.y=.018+crouch*.06
   }
   if(head.current){
     head.current.rotation.y=glance.current*reduced
     head.current.rotation.x=hover? .022*reduced:live?lowers*.141:.026*Math.sin(t*1.19)*reduced
   }
   const z=.23-interest.current*.14+lowers*.21
   const x=.358+interest.current*.048+lowers*.035
   const carryY=.243-lowers*.229+Math.sin(t*1.24)*.014*(1-lowers)*reduced
   if(caseRig.current){
     caseRig.current.position.set(x,carryY,z)
     caseRig.current.rotation.set(-.04+lowers*.04,interest.current*-.38,interest.current*.066)
   }
   if(lid.current)lid.current.rotation.x=-1.70*reveal
   if(caseShadow.current){
     caseShadow.current.position.set(x,.004,z)
     caseShadow.current.visible=lowers>.28
     caseShadow.current.scale.setScalar(.68+.32*lowers)
   }
   const [sl,sr,el,er,hl,hr]=pts
   sl.set(-.216,1.08,-.013);sr.set(.221,1.08,-.012)
   el.set(-.316-bracing*.10,.926+bracing*.21,.108-bracing*.13);er.set(.309,.919-crouch*.27,.087+crouch*.9)
   hl.set(-.306-bracing*.18,.794+interest.current*.091+bracing*.42+coda*.15,.281+interest.current*.05-bracing*.14)
   hr.set(.331+lowers*.05+bracing*.055,.639+interest.current*.024-.194*lowers+.162*reveal+coda*.042,.231+lowers*.27-bracing*.050)
   poseRod(leftUpper.current,sl,el);poseRod(rightUpper.current,sr,er)
   poseRod(leftFore.current,el,hl);poseRod(rightFore.current,er,hr)
   if(cuffL.current)cuffL.current.position.copy(hl)
   if(cuffR.current)cuffR.current.position.copy(hr)
 })
 return <group name="Midnight conductor · concealed luggage">
   <PassengerPortal state={state}/>
   <SoftShadow s={[.62,.76]} o={.52} p={[.04,.008,.12]}/>
   <SoftShadow s={[.29,.40]} o={.38} p={[.005,.009,.12]}/>
   <group ref={caseShadow} visible={false}><SoftShadow s={[.57,.44]} o={.49}/></group>
   <group ref={body} rotation={[-.38,0,0]}>
      <CameoBatch>
      {([-1,1]).map((a,i)=><group position={[a*.115,0,i===0?-.029:.024]} rotation={[0,a*-.14,a*.035]} key={a}>
       <Bead p={[0,.136,.047]} s={[.110,.116,.176]} m={m.boot}/>
       <Bead p={[0,.043,.095]} s={[.116,.034,.185]} m={m.sole}/>
       <Bead p={[0,.062,.098]} s={[.114,.024,.185]} m={m.boot}/>
       <Bead p={[0,.348,-.012]} s={[.089,.266,.105]} m={m.pants}/>
       <Box p={[.01,.167,.126]} s={[.045,.031,.023]} m={m.brass} r={[.08,0,0]}/>
      </group>)}
      <mesh position={[0,.546,0]} scale={[1,1,.75]} material={m.nightCoat}>
        <latheGeometry args={[curve,28]}/>
      </mesh>
      <Bead p={[0,.595,-.002]} s={[.250,.054,.181]} m={m.rearCoat}/>
      {[-1,1].map(a=><group key={a} rotation={[0,a*.29,0]}>
       <Box p={[a*.129,1.018,.133]} s={[.081,.202,.028]} m={m.trimCloth} r={[0,a*.12,-a*.30]}/>
       <Box p={[a*.100,.801,.179]} s={[.099,.028,.021]} m={m.rearCoat} r={[0,0,a*.22]}/>
       <Box p={[a*.121,.809,.185]} s={[.075,.008,.009]} m={m.trimCloth} r={[0,0,a*.22]}/>
       <Box p={[a*.149,1.015,.145]} s={[.014,.197,.010]} m={m.lapelThread} r={[0,a*.12,-a*.30]}/>
       {[.631,.663,.695,.727].map((y,j)=><Box key={y} p={[a*(.202-j*.005),y,.065+j*.007]} s={[.009,.017,.007]} m={m.stitch} r={[0,a*.31,a*.2]}/>)}
       <Box p={[a*.146,.750,.158]} s={[.075,.132,.013]} m={m.nightPepper} r={[0,a*.2,a*.04]}/>
      </group>)}
      {[.772,.849,.925,.993].map((y,i)=><Bead key={y} p={[.017+i*.002,y,.184+(i>1?-.012:0)]} s={[.021,.021,.015]} m={m.brass}/>)}
      <Bead p={[0,1.154,.031]} s={[.167,.065,.150]} m={m.goldCloth}/>
      <Bead p={[0,1.175,.031]} s={[.164,.030,.151]} m={m.clothTassel}/>
      <Box p={[-.069,1.023,.197]} s={[.087,.209,.029]} m={m.goldCloth} r={[-.08,-.28,-.11]}/>
      <Box p={[-.083,.926,.211]} s={[.084,.055,.028]} m={m.clothTassel} r={[-.09,-.27,-.11]}/>
      {[-1,0,1].map((a)=><Box key={a} p={[-.085+a*.023,.896,.226]} s={[.011,.036,.012]} m={m.goldCloth} r={[-.12,0,-.10]}/>)}
      </CameoBatch>
      <group ref={head} position={[0,1.151,.016]}>
       <CameoBatch>
       <Bead p={[0,.159,.031]} s={[.147,.165,.141]} m={m.skin}/>
       <Bead p={[0,.103,.086]} s={[.104,.092,.090]} m={m.ear}/>
       {[-1,1].map(a=><group key={a}>
        <Bead p={[a*.142,.156,.036]} s={[.027,.049,.028]} m={m.ear}/>
        <Bead p={[a*.053,.193,.153]} s={[.024,.016,.009]} m={m.pale}/>
        <Bead p={[a*.050,.193,.158]} s={[.010,.012,.007]} m={m.eye}/>
        <Box p={[a*.057,.211,.152]} s={[.048,.013,.013]} m={m.grayMoustache} r={[0,0,-a*.19]}/>
        <Bead p={[a*.026,.126,.160]} s={[.033,.017,.021]} m={m.grayMoustache} rotate={[0,a*.25,a*.21]}/>
       </group>)}
       <Bead p={[0,.166,.171]} s={[.027,.028,.035]} m={m.skin}/>
       <Bead p={[0,.247,.046]} s={[.229,.028,.180]} m={m.grayHat} rotate={[.03,.12,-.06]}/>
       <Bead p={[0,.265,.043]} s={[.222,.018,.175]} m={m.rearCoat} rotate={[.03,.12,-.06]}/>
       <Bead p={[0,.313,.031]} s={[.155,.109,.131]} m={m.grayHat} rotate={[-.13,.14,-.07]}/>
       <Bead p={[0,.282,.043]} s={[.163,.029,.141]} m={m.ribbonHat} rotate={[-.13,.14,-.07]}/>
       <Box p={[-.119,.292,.134]} s={[.053,.033,.011]} m={m.brass} r={[0,-.51,-.14]}/>
       </CameoBatch>
      </group>
      <Rod rod={leftUpper} m={m.sleeveCoat} r0={.077} r1={.100}/>
      <Rod rod={rightUpper} m={m.sleeveCoat} r0={.077} r1={.100}/>
      <Rod rod={leftFore} m={m.nightCoat} r0={.053} r1={.082}/>
      <Rod rod={rightFore} m={m.nightCoat} r0={.053} r1={.082}/>
      <group ref={cuffL}>
       <Bead s={[.065,.070,.050]} m={m.gloveCloth}/>
       <Bead p={[.045,.008,.023]} s={[.026,.038,.025]} m={m.gloveCloth}/>
      </group>
      <group ref={cuffR}>
       <Bead s={[.065,.070,.050]} m={m.gloveCloth}/>
       <Bead p={[-.045,.008,.023]} s={[.026,.038,.025]} m={m.gloveCloth}/>
      </group>
   </group>
   <group ref={caseRig} name="Case · hinged lid and reveal">
      <CameoBatch>
      <Box p={[0,.094,0]} s={[.404,.168,.270]} m={m.caseLeather}/>
      <Bead p={[0,.031,0]} s={[.211,.045,.141]} m={m.caseBorder}/>
      <Box p={[0,.169,0]} s={[.384,.024,.250]} m={m.caseInner}/>
      <Box p={[0,.197,-.117]} s={[.408,.022,.028]} m={m.caseBorder}/>
      <Box p={[0,.197,.117]} s={[.408,.022,.028]} m={m.caseBorder}/>
      <Box p={[-.190,.197,0]} s={[.027,.024,.255]} m={m.caseBorder}/>
      <Box p={[ .190,.197,0]} s={[.027,.024,.255]} m={m.caseBorder}/>
      <Box p={[0,.183,0]} s={[.34,.010,.218]} m={m.innerPillow}/>
      {Array.from({length:11},(_,i)=><Bead key={i} p={[(i-5)*.032,.128,.139]} s={[.004,.003,.003]} m={m.stitch}/>)}
      <Box p={[-.132,.124,.144]} s={[.071,.046,.008]} m={m.warmGold} r={[0,0,-.17]}/>
      <Box p={[-.132,.125,.150]} s={[.047,.023,.003]} m={m.caseInner} r={[0,0,-.17]}/>
      {[-1,1].map(a=><group key={a}>
       <Box p={[a*.117,.119,.137]} s={[.046,.164,.015]} m={m.caseBorder}/>
       <Box p={[a*.117,.164,.145]} s={[.044,.045,.012]} m={m.brass}/>
       <Box p={[a*.117,.159,.155]} s={[.016,.028,.009]} m={m.caseHandle}/>
       <Box p={[a*.191,.051,.137]} s={[.045,.038,.016]} m={m.brass}/>
       <Box p={[a*.110,.188,-.133]} s={[.045,.062,.021]} m={m.brass}/>
      </group>)}
      </CameoBatch>
      <group ref={lid} position={[0,.203,-.128]} name="Suitcase lid">
       <CameoBatch>
       <Box p={[0,.020,.128]} s={[.407,.055,.271]} m={m.caseBorder}/>
       <Bead p={[0,.039,.127]} s={[.217,.040,.143]} m={m.caseLeather}/>
       <Box p={[0,-.015,.128]} s={[.369,.012,.233]} m={m.caseInner}/>
       <Box p={[0,-.023,.132]} s={[.159,.006,.140]} m={m.innerPillow} r={[0,.16,0]}/>
       {[-1,1].map(a=><group key={a}>
        <Box p={[a*.115,.061,.129]} s={[.041,.014,.268]} m={m.caseBorder}/>
        <Box p={[a*.116,.045,.265]} s={[.049,.030,.019]} m={m.brass}/>
       </group>)}
       </CameoBatch>
      </group>
      <mesh position={[0,.142,.152]} rotation={[-Math.PI*.48,0,0]} material={m.caseHandle}>
       <torusGeometry args={[.054,.012,8,18,Math.PI]}/>
      </mesh>
   </group>
 </group>
}
