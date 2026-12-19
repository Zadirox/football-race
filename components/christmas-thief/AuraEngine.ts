import {
 AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Euler, Group, InstancedMesh,
 Matrix4, Mesh, MeshStandardMaterial, NormalBlending, Object3D, PlaneGeometry, Points, ShaderMaterial,
 Sphere, Vector2, Vector3, type IUniform,
} from 'three';
import {createChristmasCrown,disposeChristmasCrown} from './Crown';
import {leaseGiftKit,iceGeometry,peekSculpture} from './aura-art';
import {ringV,ringF,ribbonV,ribbonF,moteV,moteF} from './aura-shaders';
import {createStolenStarlight} from './StolenStarlight';
import {getVfxReadability,type VfxReadability} from '../vfx-readability/profile';

export type ThiefQuality='low'|'medium'|'high';
export type ThiefDetail='map'|'close';
export interface ThiefAuraOptions{detail?:ThiefDetail;quality?:ThiefQuality;crown?:boolean;seed?:number}
export interface ThiefAuraFrame{
 dt:number;
 moving?:boolean;
 direction?:Vector3;
 cameraDirection?:Vector3;
 intensity?:number;
 reducedMotion?:boolean;
 quota?:number;
 rareSignal?:number;
 viewport?:number;
 maxSize?:number;
 readability?:VfxReadability;
}
const demandMap={low:31,medium:65,high:106};
const demandClose={low:56,medium:108,high:176};
const TAU=Math.PI*2;
const palette=['#039242','#c01037','#b88e3e','#087335','#a01425','#d6af57'].map(c=>new Color(c));
const satin=['#e3bf75','#fff3ad','#e2333e','#ffe290','#fdc35b','#ad1a26'].map(c=>new Color(c));
const iceColors=['#87e0ed','#adf0ff','#5681a7','#defff9','#89c3e3','#e5ffff'].map(c=>new Color(c));
const closeX=(close:boolean,a:number,b:number)=>close?b:a;
const u=(value:unknown):IUniform=>({value});
const clamp=(x:number,min=0,max=1)=>Math.min(max,Math.max(min,x));
const damping=(old:number,value:number,k:number,dt:number)=>old+(value-old)*(1-Math.exp(-dt*k));
const smooth=(e0:number,e1:number,x:number)=>{const a=clamp((x-e0)/(e1-e0));return a*a*(3-2*a)};
const strength=(age:number,span:number)=>age>=0&&age<span?(1-age/span)**1.37:0;
const noRaycast=()=>{};
function stripArc({r,width,y,angle,lean,arc,start,waves,vertical}:{r:number;width:number;y:number;angle:number;lean:number;arc:number;start:number;waves:number;vertical:number}){
 const geom=new BufferGeometry(),pos:number[]=[],uv:number[]=[],indices:number[]=[];
 const n=132;
 for(let i=0;i<=n;i++){
  const t=i/n,a=start+t*arc;
  const h=y+Math.sin(a+angle)*lean+Math.sin(a*waves+angle)*lean*.32;
  const rad=r+.055*Math.sin(a*2.+angle)+.022*Math.cos(a*4.+angle);
  const localW=width*(.72+.28*Math.sin(t*Math.PI));
  for(const s of [-1,1]){
   pos.push(Math.cos(a)*(rad+s*localW*.5),h+s*localW*vertical,Math.sin(a)*(rad+s*localW*.5));
   uv.push(t,(s+1)*.5);
  }
  if(i<n){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
 }
 geom.setAttribute('position',new BufferAttribute(new Float32Array(pos),3));
 geom.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));geom.setIndex(indices);geom.computeBoundingSphere();
 return geom;
}
function sparkField(count:number,seed:number,close:boolean){
 const g=new BufferGeometry(),pos=new Float32Array(count*3),values=new Float32Array(count*4);
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)|0)>>>0)/4294967296;
 // Mixing kinds throughout the buffer preserves spark/flake proportions at any quota.
 for(let i=0;i<count;i++){
  const t=i%9,style=t<4?.09+rand()*.28:t<7?.47+rand()*.22:.8+rand()*.16;
  const rad=close?1.13+rand()*.75:1.04+rand()*.50;
  values.set([rand()*TAU,rad,style,rand()],i*4);
 }
 g.setAttribute('position',new BufferAttribute(pos,3));
 g.setAttribute('seed',new BufferAttribute(values,4));
 g.boundingSphere=new Sphere(new Vector3(0,.67,0),close?2.45:1.88);
 return g;
}

/** All coordinates are local +Y-up and measured in token radii. */
export function createChristmasThiefAura(opts:ThiefAuraOptions={}){
 const detail=opts.detail??'map',close=detail==='close',quality=opts.quality??'medium';
 const group=new Group();group.name='ChristmasThief.Aura';
 const starlight=close?null:createStolenStarlight();
 if(starlight)group.add(starlight.group);
 const demand=(close?demandClose:demandMap)[quality], high=quality==='high', low=quality==='low';
 const kit=leaseGiftKit(detail), meshes=kit.mesh, materials=kit.material, count=low?3:close?6:5;
 const wrap=new InstancedMesh(meshes.body,materials.body,count);
 const ribbon=new InstancedMesh(meshes.ribbon,materials.ribbon,count);
 const lids=new InstancedMesh(meshes.lid,materials.body,count);
 const bow=new InstancedMesh(meshes.bow,materials.ribbon,count);
 const snow=new InstancedMesh(meshes.snow,materials.snow,count);
 const gifts=[wrap,ribbon,lids,bow,snow];
 for(const [i,obj] of gifts.entries()){
  obj.name='ChristmasThief.Gifts.'+['Shell','Wrap','Lid','Bow','Frost'][i];
  obj.boundingSphere=new Sphere(new Vector3(0,.68,0),close?2.54:1.92);
  obj.frustumCulled=true;group.add(obj);
 }
 for(let i=0;i<count;i++){
  wrap.setColorAt(i,palette[i]!);lids.setColorAt(i,palette[i]!);
  ribbon.setColorAt(i,satin[i]!);bow.setColorAt(i,satin[i]!);
 }
 const iceGeo=iceGeometry();
 const iceMaterial=new MeshStandardMaterial({color:'#e4ffff',metalness:.18,roughness:.27,emissive:'#5cb5c0',emissiveIntensity:.42,flatShading:true,side:DoubleSide});
 const icicles=new InstancedMesh(iceGeo,iceMaterial,low?3:6);
 icicles.name='ChristmasThief.Ice';icicles.boundingSphere=new Sphere(new Vector3(0,.31,0),close?2.10:1.72);
 for(let i=0;i<icicles.count;i++)icicles.setColorAt(i,iceColors[i]!);
 group.add(icicles);
 const ringGeo=new PlaneGeometry(4,4).rotateX(-Math.PI/2);
 const ringMat=new ShaderMaterial({transparent:true,depthWrite:false,side:DoubleSide,toneMapped:false,vertexShader:ringV,fragmentShader:ringF,uniforms:{
  clock:u(0),weight:u(1),impulse:u(0),impact:u(0),rare:u(0),speed:u(0),close:u(close?1:0),readable:u(0),distanceLod:u(0),heading:u(new Vector2(1,0)),
 }});
 const ring=new Mesh(ringGeo,ringMat);ring.name='ChristmasThief.GildedSigils';ring.position.y=.028;ring.renderOrder=15;group.add(ring);
 const arcs=[
  {r:closeX(close,1.30,1.55),width:closeX(close,.095,.15),y:closeX(close,.19,.40),lean:closeX(close,.103,.25),arc:4.84,start:.25,waves:2.1,vertical:.63,angle:.62,kind:0},
  {r:closeX(close,1.415,1.71),width:closeX(close,.096,.16),y:closeX(close,.30,.71),lean:closeX(close,.125,.33),arc:4.97,start:2.60,waves:3.1,vertical:.42,angle:3.7,kind:1},
  {r:closeX(close,1.21,1.40),width:closeX(close,.07,.111),y:closeX(close,.115,.23),lean:closeX(close,.054,.14),arc:4.6,start:3.21,waves:2.6,vertical:.53,angle:1.4,kind:1},
  {r:closeX(close,1.47,1.79),width:closeX(close,.052,.095),y:closeX(close,.14,.62),lean:closeX(close,.087,.33),arc:3.74,start:1.21,waves:2.1,vertical:.59,angle:2.1,kind:0},
 ].slice(0,low?2:high||close?4:3).map((a,i)=>{
  const geometry=stripArc(a),material=new ShaderMaterial({transparent:true,depthWrite:false,
   side:DoubleSide,blending:a.kind===1?AdditiveBlending:NormalBlending,toneMapped:false,
   vertexShader:ribbonV,fragmentShader:ribbonF,uniforms:{time:u(0),roll:u(0),lift:u(0),bloom:u(0),alpha:u(1),variant:u(a.kind),flow:u(1)}});
  const m=new Mesh(geometry,material);m.name='ChristmasThief.'+(a.kind?'EmeraldVortex':'GildedFabric')+'.'+i;m.renderOrder=17+i;group.add(m);
  return {geometry,material,mesh:m};
 });
 const sparkGeo=sparkField(demand,opts.seed??7315,close);
 const sparkMat=new ShaderMaterial({vertexShader:moteV,fragmentShader:moteF,depthWrite:false,transparent:true,blending:AdditiveBlending,
  uniforms:{phase:u(0),intensity:u(0),travel:u(0),burst:u(0),viewport:u(760),maxSize:u(48),reduced:u(0),budget:u(demand)}});
 const motes=new Points(sparkGeo,sparkMat);motes.name='ChristmasThief.GPUFlakesAndSparks';motes.renderOrder=22;group.add(motes);
 const crown=opts.crown===false?null:createChristmasCrown(detail);
 if(crown){crown.name='ChristmasThief.HoveringCrown';group.add(crown);}
 const peek=peekSculpture();
 group.add(peek.object);peek.object.visible=false;
 group.traverse(o=>{o.raycast=noRaycast});
 const temp=new Object3D(),transform=new Matrix4(),lidspace=new Matrix4(),pivotOut=new Matrix4().makeTranslation(0,.64,-.455),pivotBack=new Matrix4().makeTranslation(0,-.64,.455);
 const heading=new Vector2(1,0), orient=new Vector2();
 const yaw=new Euler();
 let elapsed=0,orbit=0,motion=0,activation=0,previousMoving=false,startAt=-1e9,stopAt=-1e9,lastRare=opts.seed===undefined?22:21+(opts.seed%18),
  nextRare=lastRare+14,previousRareSignal:number|undefined,rareAt=-1e9,disposed=false,particleCount=0,phase:'idle'|'start'|'move'|'stop'='idle';
 const activeRareIndex=count===3?1:2;
 function update(f:ThiefAuraFrame){
  if(disposed)return;
  const dt=clamp(Number.isFinite(f.dt)?f.dt:0,0,.066);
  const profile = !close && f.readability?.enabled ? getVfxReadability(f.readability.zoom) : null;
  const far = profile?.tier === 'far', gameplay = profile?.tier === 'play';
  const secondaryFactor = profile?.secondaryFactor ?? (far ? 0 : gameplay ? .55 : 1);
  // Keep the primary parcel silhouette at every zoom; extra parcels emerge smoothly.
  const shown = profile ? Math.min(3,count) : count;
  const iceCount = secondaryFactor < 0.35 ? 0 : (low ? 3 : 6);
  for (const [i, obj] of gifts.entries()) {
    obj.count = shown;
    obj.visible = shown > 0 && (i !== 4 || secondaryFactor > 0.45);
  }
  icicles.count = iceCount; icicles.visible = iceCount > 0;
  if (crown) crown.visible = secondaryFactor > 0.15;
  if (shown <= activeRareIndex) peek.object.visible = false;
  const reduced=f.reducedMotion===true,moving=f.moving===true,I=clamp(f.intensity??1,0,1.35);
  group.visible=I>.004;
  if(!group.visible){particleCount=0;sparkGeo.setDrawRange(0,0);return;}
  elapsed+=dt;
  const anim=reduced?elapsed*.20:elapsed;
  activation=damping(activation,I,17,dt);
  if(moving&&!previousMoving)startAt=elapsed;
  if(!moving&&previousMoving)stopAt=elapsed;
  previousMoving=moving;
  if(f.direction){
   orient.set(f.direction.x,f.direction.z);
   if(orient.lengthSq()>.000001)heading.lerp(orient.normalize(),1-Math.exp(-dt*7)).normalize();
  }
  if(f.rareSignal!==previousRareSignal&&previousRareSignal!==undefined)rareAt=elapsed;
  previousRareSignal=f.rareSignal===undefined?0:f.rareSignal;
  if(elapsed>=nextRare&&nextRare>rareAt+2.7){
   nextRare=elapsed+34+7*Math.sin(elapsed*.37);
   if(!moving&&!reduced)rareAt=elapsed;
  }
  const startup=strength(elapsed-startAt,.92),shutdown=strength(elapsed-stopAt,1.12);
  motion=damping(motion,moving?1:0,moving?3.7:4.5,dt);
  phase= moving?(startup>.0?'start':'move'):(shutdown>.0?'stop':'idle');
  orbit+=dt*(reduced?.085:.265+motion*.41);
  const rareTime=elapsed-rareAt,opening=rareTime>=0&&rareTime<2.35?smooth(.09,.46,rareTime)*(1-smooth(1.63,2.25,rareTime)):0;
  const glance=rareTime>=0&&rareTime<2.35?smooth(.29,.64,rareTime)*(1-smooth(1.45,1.94,rareTime)):0;
  const reduce=reduced?.42:1;
  const glowFactor = profile?.glowFactor ?? (close ? .97 : .81);
  const arcAlphaFactor = profile?.arcAlphaFactor ?? (close ? .92 : .72);
  ringMat.uniforms.clock!.value = anim;
  if(starlight){starlight.group.visible=Boolean(profile);if(profile)starlight.step(anim,profile.detail,activation,motion,reduced);}
  // Map silhouette comes from solids and split ribbons, not the ground decal.
  ring.visible=!profile || profile.far < .72;
  ringMat.uniforms.weight!.value = activation * glowFactor * (profile ? .36 * Math.max(0,1-profile.far/.72) : 1);
  ringMat.uniforms.readable!.value = profile ? 1 : 0;
  ringMat.uniforms.distanceLod!.value = profile?.far ?? 0;
  ringMat.uniforms.impulse!.value = startup * reduce;
  ringMat.uniforms.impact!.value = shutdown * reduce;
  ringMat.uniforms.speed!.value = motion * .89;
  ringMat.uniforms.rare!.value = opening;
  (ringMat.uniforms.heading!.value as Vector2).copy(heading);
  for (let i = 0; i < arcs.length; i++) {
    const arc = arcs[i]!;
    arc.mesh.visible = secondaryFactor > 0.01 && (!gameplay || i < 2 || secondaryFactor > 0.7);
    if (!arc.mesh.visible) continue;
    const u = arc.material.uniforms;
    u.time!.value = anim;
    u.roll!.value = (i % 2 ? -1 : 1) * orbit * (i % 2 ? .54 : .38) + i * .09;
    u.lift!.value = (.012 + i * .004) * (reduced ? .35 : 1);
    u.bloom!.value = startup * reduce * .66 + shutdown * .25;
    u.alpha!.value = activation * arcAlphaFactor * reduce * (profile ? secondaryFactor * .65 : 1);
    u.flow!.value = 1 + motion * .6;
  }
  for(let i=0;i<shown;i++){
   const peekHere=i===activeRareIndex,large=i%3===0;
   const a=profile ? (i===0 ? -.38 : i===1 ? 2.76 : 1.34)+.18*Math.sin(anim*.69+i) : TAU*(i/shown)+orbit+.31;
   const shift=(.80+.20*Math.cos(a- Math.atan2(heading.y,heading.x)))*motion*.033;
   const scaler=profile ? (i<2?.395:.33*secondaryFactor) : ((close?.44:.281)+(large?(close?.107:.028):0));
   const pastCrown=close?0:smooth(.81,1,-Math.sin(a));
   const r=closeX(close,gameplay?1.33:1.25,1.53)+.033*Math.sin(i*2.7+anim*.7)+startup*reduce*.068+shift+pastCrown*.117;
   const y=closeX(close,.19,.38)+(.10+.26*Number(close))*Math.sin(i*1.83+a*.81)+.035*Math.sin(anim*1.69+i);
   temp.position.set(Math.cos(a)*r,y,Math.sin(a)*r);
   // Rotating strongly tilted gifts stay readable, but the lid aligns while the mascot peeks.
   temp.rotation.set((.25*Math.sin(a+1.3)+.09)*(1-(peekHere?opening*.85:0)),a+TAU*i*.17,(-.22*Math.cos(a+.6)-.04)*(1-(peekHere?opening*.7:0)));
   temp.scale.setScalar(scaler*(.36+.64*Math.min(activation,1))*(1-pastCrown*.15));temp.updateMatrix();
   transform.copy(temp.matrix);wrap.setMatrixAt(i,transform);ribbon.setMatrixAt(i,transform);
   const angle=peekHere?-.95*opening*(reduced?.55:1):0;
   // Negative rotation around back edge lifts the lid towards the crown.
   lidspace.copy(transform).multiply(pivotOut).multiply(newMatrixRotation(angle)).multiply(pivotBack);
   lids.setMatrixAt(i,lidspace);bow.setMatrixAt(i,lidspace);snow.setMatrixAt(i,lidspace);
   if(peekHere){
    peek.object.visible=glance>.022 && (!profile || secondaryFactor > .48);
    if(peek.object.visible){
     mascotOffset.set(0,.28+.36*glance,.093).applyMatrix4(transform);
     peek.object.position.copy(mascotOffset);
     const v=f.cameraDirection;
     const pan=v?Math.atan2(v.x,v.z):0;
     const tilt=v?Math.atan2(v.y,Math.hypot(v.x,v.z)):.32;
     peek.object.rotation.set(0,0,0);
     peek.object.rotateY(pan+.17*Math.sin(rareTime*5.2));
     peek.object.rotateX(-clamp(tilt+.12,.25,1.39));
     peek.object.rotateZ(.09*Math.sin(rareTime*8));
     peek.object.scale.setScalar(scaler*(.47+.69*glance));
    }
   }
  }
  for(const it of gifts)it.instanceMatrix.needsUpdate=true;
  for(let i=0;i<icicles.count;i++){
   const a=TAU*(i/icicles.count)-orbit*.38;
   const r=closeX(close,1.45,1.83)+.025*Math.cos(i*3.1+anim);
   const y=closeX(close,.127,.29)+.077*Math.sin(anim*1.19+i*2.92);
   const m=closeX(close,.233,.317)*(.84+(i%3)*.10);
   temp.position.set(r*Math.cos(a),y,r*Math.sin(a));
   yaw.set(.27*Math.cos(a+i),a+i*.48,.25*Math.sin(a-i*.67));
   temp.rotation.copy(yaw);temp.scale.set(m*.90,m*(i%2?.77:1),m*.95);temp.updateMatrix();
   icicles.setMatrixAt(i,temp.matrix);
  }
  icicles.instanceMatrix.needsUpdate=true;
  if(crown?.visible){
   const hover=anim*.93;
   crown.position.set(closeX(close,.041,.08)+.085*Math.sin(hover*.70),closeX(close,.47,1.38)+.079*Math.sin(hover)+.048*startup,closeX(close,-1.24,-1.43));
   crown.rotation.set(closeX(close,-.17,-.092)+.058*Math.cos(hover*.66),.14*Math.sin(hover*.76),-.053*Math.sin(hover*.83));
   crown.scale.setScalar(closeX(close,gameplay?.34:.362,.88)*(.60+.40*Math.min(activation,1)));
  }
  sparkMat.uniforms.phase!.value = anim;
  sparkMat.uniforms.intensity!.value = activation * (close ? 1.05 : .88) * (profile?.glowFactor ?? 1);
  sparkMat.uniforms.travel!.value = motion;
  sparkMat.uniforms.burst!.value = Math.max(startup * .61, shutdown) * reduce;
  sparkMat.uniforms.viewport!.value = Math.max(192, f.viewport ?? 760);
  sparkMat.uniforms.maxSize!.value = Math.min(48, f.maxSize ?? 48);
  sparkMat.uniforms.reduced!.value = reduced ? 1 : 0;
  const activeDemand = Math.ceil(demand * (profile?.particleFactor ?? (far ? 0 : 1)));
  particleCount = Math.floor(Math.min(activeDemand, Math.max(0, f.quota ?? activeDemand)) * (reduced ? 57 : 100) / 100);
  sparkGeo.setDrawRange(0, particleCount); motes.visible = particleCount > 0;
 }
 const matrixRotation=new Matrix4(),mascotOffset=new Vector3();
 const newMatrixRotation=(angle:number)=>matrixRotation.makeRotationX(angle);
 update({dt:1/60});
 return {group,update,demand,get particleCount(){return particleCount},get phase(){return phase},get rareActive(){return peek.object.visible},dispose(){
  if(disposed)return;disposed=true;
  starlight?.dispose();
  group.clear();for(const obj of gifts)obj.dispose();icicles.dispose();
  kit.dispose();
  for(const mat of [iceMaterial,ringMat,sparkMat])mat.dispose();
  for(const g of [ringGeo,iceGeo,sparkGeo])g.dispose();
  for(const arc of arcs){arc.material.dispose();arc.geometry.dispose();}
  if(crown)disposeChristmasCrown(crown);
  peek.dispose();
 }};
}
