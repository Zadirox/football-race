import {PLANS} from './director.js';
import {createSantaC2} from './santa-c2.js';
// Phase C owned, deterministic motion. No texture requests, post pass or global scene mutation.
const LOOK={
 professional:{color:0x50e4a4,light:0x35d394,geometry:'dust',count:30,dy:.25,life:2.55,gravity:.2},
 master:{color:0x77c9ff,light:0x3c88ff,geometry:'rails',count:0},
 elite:{color:0xba78ed,light:0x9b54ef,geometry:'crystal',count:14,dy:1.12,life:1.12,gravity:1.6},
 legend:{color:0xffcd6e,light:0xffa844,geometry:'foil',count:74,dy:2.8,life:2.35,gravity:2.9},
 santa:{color:0xd9e8ef,light:0xffa75a,geometry:'snow',count:28,dy:.05,life:1.34,gravity:2.5}
};
const sat=x=>Math.min(1,Math.max(0,x));
const smooth=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u)};
const rand=(i,s=0)=>{const f=Math.sin(91.345*(i+3)+32.501*s)*19344.577;return f-Math.floor(f)};
export function createFX({T,tier,scene,quality='high',anchors=()=>null}){
 const def=LOOK[tier]; if(!def)throw new TypeError('Unknown FX tier');
 const group=new T.Group();group.name='CinematicFX_'+tier;scene.add(group);
 const geo=new Set(),mats=new Set(),tmp=new T.Object3D();
 const santa=tier==='santa'?createSantaC2({T,group,quality,anchors}):null;
 const add=(g,m)=>{geo.add(g);mats.add(m);const o=new T.Mesh(g,m);group.add(o);return o};
 const y=new T.Vector3(0,1,0), a=new T.Vector3(), b=new T.Vector3(), axis=new T.Vector3();
 const light=new T.PointLight(def.light,0,3.8,2);light.castShadow=false;group.add(light);
 const beamG=new T.CylinderGeometry(tier==='elite'?.08:.72,1,1,tier==='elite'?10:tier==='master'?6:5,1,true);
 const lanes=[];
 const n=tier==='master'?5:tier==='elite'?4:tier==='professional'?1:0;
 const vShader=`varying vec2 uv0;varying vec3 nv,vv;
 void main(){uv0=uv;vec4 p=modelViewMatrix*vec4(position,1.);nv=normalMatrix*normal;vv=-p.xyz;gl_Position=projectionMatrix*p;}`;
 const fShader=`varying vec2 uv0;varying vec3 nv,vv;uniform vec3 tint;uniform float strength,airy;
 void main(){
  float face=abs(dot(normalize(nv),normalize(vv)));
  float edge=smoothstep(.04,.94,face);
  float tail=mix((1.-smoothstep(.76,1.,uv0.y))*smoothstep(0.,.20,uv0.y),
                 (1.-smoothstep(.10,.99,uv0.y))*smoothstep(0.,.10,uv0.y),airy);
  gl_FragColor=vec4(tint,edge*tail*strength);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
 for(let j=0;j<n;j++){
  const color=tier==='master'?0x2a88f5:def.color;
  const m=tier==='professional'?new T.MeshBasicMaterial({color:def.color,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}):new T.ShaderMaterial({vertexShader:vShader,fragmentShader:fShader,
   uniforms:{tint:{value:new T.Color(color)},strength:{value:0},airy:{value:tier==='elite'?1:0}},
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide});
  const o=add(beamG,m);o.visible=false;lanes.push(o);
 }
 if(!n)beamG.dispose();
 const banks=[];
 function bank(name,count,g,m){
  const n=Math.ceil(count*(quality==='low'?.55:1));
  const mesh=new T.InstancedMesh(g,m,n);mesh.count=0;mesh.name=name;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);geo.add(g);mats.add(m);group.add(mesh);
  const ids=new Uint16Array(n);banks.push({mesh,n,ids,name});return banks.at(-1);
 }
 const main=!santa&&def.count?bank(def.geometry,def.count,
  tier==='legend'?new T.BoxGeometry(.061,.004,.027):
  tier==='elite'?new T.OctahedronGeometry(.034):new T.IcosahedronGeometry(tier==='santa'?.022:.014,0),
  tier==='legend'?new T.MeshStandardMaterial({color:0xffe6a3,metalness:.64,roughness:.27,emissive:0xa96814,emissiveIntensity:.31}):
  tier==='elite'?new T.MeshStandardMaterial({color:def.color,metalness:.42,roughness:.24,emissive:0x761ac5,emissiveIntensity:.38}):new T.MeshBasicMaterial({color:def.color})):null;
 const embers=null;
 const bounce=tier==='legend'?new T.PointLight(0xffbb60,0,2.7,2):null;
 if(bounce)group.add(bounce);
 const lamp=null;
 const plan=PLANS[tier], liftAbsolute=plan.lead+plan.liftAt;
 let clock=0;
 const readMat=new T.Matrix4(), readP=new T.Vector3(), readQ=new T.Quaternion(), readS=new T.Vector3();
 function inspect(){return {clock,santa:santa?.inspect?.(),banks:banks.map(({mesh,ids,name})=>({name,particles:Array.from({length:mesh.count},(_,j)=>{
  mesh.getMatrixAt(j,readMat);readMat.decompose(readP,readQ,readS);
  return {id:ids[j],position:readP.toArray(),scale:readS.toArray(),quaternion:readQ.toArray()};
 })}))}}
 function write(bank,i){tmp.updateMatrix();bank.ids[bank.mesh.count]=i;bank.mesh.setMatrixAt(bank.mesh.count++,tmp.matrix);}
 function cylinder(mesh,from,to,r,opacity){
  mesh.visible=opacity>.004;
  if(!mesh.visible)return;
  axis.subVectors(to,from);const len=axis.length();
  if(len<.013){mesh.visible=false;return}
  mesh.quaternion.setFromUnitVectors(y,axis.multiplyScalar(1/len));
  mesh.position.copy(from).lerp(to,.5);mesh.scale.set(r,len,r);
  if(mesh.material.uniforms)mesh.material.uniforms.strength.value=opacity;else mesh.material.opacity=opacity;
 }
 function update(f){
  santa?.update(f);
  const reduced=f.reduced||f.reducedMotion;
  const time=Number.isFinite(f.time)?f.time:0;
  // Never use f.clip here: the mechanical action deliberately holds its final pose.
  const t=clock=time-liftAbsolute;
  for(const bank of banks)bank.mesh.count=0;
  if(lamp)lamp.intensity=0;if(bounce)bounce.intensity=0;
  const open=Number.isFinite(f.open)?sat(f.open):smooth(0,.95,t);
  const seam=anchors('VFX_Seam'), ctr=anchors('VFX_Interior');
  if(!seam||!ctr||f.phase==='upgrade'||f.phase==='loading'){
   light.intensity=0;for(const m of lanes)m.visible=false;return;
  }
  light.position.copy(ctr);
  light.position.y+=(seam.y-ctr.y)*.80+open*.12;
  light.intensity=(reduced?.38:1)*(tier==='santa'?3.25:tier==='elite'?2.65:2.0)*
   (reduced?.42:smooth(-.04,.62,t))*(1-.64*smooth(.42,1.56,t));
  if(tier==='legend'){
   light.intensity*=1.6;
   bounce.position.set(ctr.x,seam.y+.57,ctr.z+.14);
   const accent=smooth(3.12,3.54,time)*(1-.59*smooth(4.24,5.64,time));
   bounce.intensity=reduced?.30:.40*open+accent*2.35*open;
  }
  if(f.interiorControlled){light.intensity=0;if(bounce)bounce.intensity=0;}
  if(lamp&&!reduced&&!f.settled&&time<1.46){
   const j=Math.min(5,Math.floor((time+.0001)/.24)), u=time-j*.24;
   const bulb=j>0&&anchors('VFX_Light_0'+j);
   if(bulb){lamp.position.copy(bulb);lamp.position.z+=.05;lamp.intensity=(1-smooth(.015,.23,u))*1.65;}
  }
  for(let j=0;j<lanes.length;j++){
   const o=lanes[j];o.visible=false;if(reduced||f.settled||time>=plan.duration)continue;
   if(tier==='professional'){
    const p=smooth(-.23,.41,t), gain=smooth(-.23,-.10,t)*(1-smooth(.25,.68,t));
    a.copy(seam);a.x+=-1.11+p*2.08;a.z+=.022;a.y+=.018;
    b.copy(a);b.x+=.22+.24*Math.sin(p*Math.PI);cylinder(o,a,b,.012,gain*.87);
   } else if(tier==='master'){
    const off=(j-2)*.49,u=t-j*.073;
    a.set(seam.x+off,seam.y+.031,seam.z+.027);
    b.copy(a);b.x+=.27+.09*smooth(-.01,.36,u);b.z-=.022;
    cylinder(o,a,b,.017,smooth(-.19,-.02,u)*(1-smooth(.25,.67,u))*.69);
   }else{
    const j0=j-1.5,u=t-j*.046;
    a.set(ctr.x+j0*.31,seam.y+.012,ctr.z+.11);
    b.copy(a);b.x+=j0*.36;b.y+=.55+.25*rand(j);b.z-=.14+.24*rand(j,3);
    b.lerp(a,1-smooth(-.02,.37,u));
    cylinder(o,a,b,.066+Math.abs(j0)*.011,smooth(.02,.18,u)*(1-smooth(.28,.62,u))*.34);
   }
  }
  if(reduced||f.settled||time>=plan.duration||t<0)return;
  // Detached particles are ballistic in world space; none ride the lid. In
  // particular the two Legend launch lobes leave the center sightline open.
  const tail=1-smooth(plan.duration-(tier==='legend'?.36:.24),plan.duration-.015,time);
  if(main)for(let i=0;i<main.n;i++){
   const r0=rand(i),r1=rand(i,1),r2=rand(i,2), r3=rand(i,3);
   const snow=tier==='santa',dust=tier==='professional',foil=tier==='legend';
   const p=foil?time-3.46-.31*r0:snow?time-3.64-.30*r0:t-r0*(dust?.77:.42);
   if(p<0||p>=def.life)continue;
   const sign=i%2?1:-1;
   const qx=foil?ctr.x+sign*(1.07+.35*r1):seam.x+(r1-.5)*(snow?2.45:dust?2.18:1.48);
   const qy=seam.y+(snow?.32:foil?.03:.02)+r3*.095;
   const qz=snow?seam.z-.04:foil?ctr.z+(r2-.42)*.75:ctr.z+(r2-.5)*.51;
   const vy=def.dy*(.65+r2*.69),vx=foil?sign*(.34+.75*r1):(r1-.5)*(snow?.32:dust?.39:1.13),vz=snow?.32+r3*.44:(r3-.55)*.76;
   tmp.position.set(qx+vx*p,qy+vy*p-.5*def.gravity*p*p,qz+vz*p);
   if(tmp.position.y<.024)continue;
   tmp.rotation.set(r1*6+p*(3+r0*5),r2*6+p*(r1-.5)*8,r3*6-p*(1+r2*4));
   const size=(.38+r1*(foil?1.19:.76))*smooth(0,.09,p)*(1-smooth(def.life*.69,def.life,p))*tail;
   if(size<.005)continue;
   tmp.scale.setScalar(size);
   if(snow)tmp.scale.y*=.67;
   write(main,i);
  }
  if(embers)for(let i=0;i<embers.n;i++){
   const u=rand(i,12),v=rand(i,16),r=rand(i,18);
   const p=t-.12-u*1.52;
   if(p<0||p>1.45)continue;
   const k=smooth(0,.11,p)*(1-smooth(.69,1.45,p))*tail;
   if(k<.005)continue;
   tmp.position.set(ctr.x+(v-.5)*1.75+Math.sin(p*4+r*6)*.12,seam.y-.12+p*(.53+.68*u)-p*p*.13,ctr.z+(r-.5)*.65+Math.cos(p*3)*.10);
   tmp.rotation.set(p*4,v*4,p*2);
   tmp.scale.setScalar(k*(.43+.75*r));write(embers,i);
  }
  for(const bank of banks)bank.mesh.instanceMatrix.needsUpdate=true;

 }
 function dispose(){santa?.dispose();group.removeFromParent();for(const {mesh} of banks)mesh.dispose();for(const g of geo)g.dispose();for(const m of mats)m.dispose();geo.clear();mats.clear()}
 return {update,dispose,group,inspect};
}
