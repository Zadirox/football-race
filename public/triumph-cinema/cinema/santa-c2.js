import {PLANS} from './director.js';

// Three depth strata on one moving, open 3D helix. The shader sprites are only
// the particles; the source, path, occlusion and light are in normalized world space.
const plan=PLANS.santa;
const cue=(name,fallback)=>plan.cues.find(v=>v.id===name)?.at??fallback;
const lift=plan.lead+plan.liftAt, coilAt=cue('snow',3.64), resolve=cue('winter-reflection',4.68);
const rotor=cue('rotor',2.55);
const sat=x=>Math.max(0,Math.min(1,x));
const sm=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u)};
const TAU=Math.PI*2;
const rand=(i,j)=>{const x=Math.sin(23.082*(i+4)+71.755*(j+7))*43758.5453;return x-Math.floor(x)};

export function createSantaC2({T, group, quality='high', anchors=()=>null}){
 const high=quality!=='low', N=high?318:204;
 const node=new T.Group();node.name='Santa C2 · single snow spiral';group.add(node);
 const g=new T.BufferGeometry();
 const position=new Float32Array(N*3), attr=new Float32Array(N*4);
 const pAttr=new T.BufferAttribute(position,3).setUsage(T.DynamicDrawUsage);
 const packed=new T.BufferAttribute(attr,4).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',pAttr);g.setAttribute('sparkInfo',packed);g.setDrawRange(0,0);
 const m=new T.ShaderMaterial({
  transparent:true, depthWrite:false, blending:T.NormalBlending,
  vertexShader:`
   attribute vec4 sparkInfo; varying vec4 vInfo;
   void main(){
    vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(sparkInfo.x*64.4/max(.20,-mv.z),1.45,12.5);
    vInfo=sparkInfo;
   }
  `,
  fragmentShader:`
   varying vec4 vInfo;
   void main(){
    vec2 p=gl_PointCoord*2.0-1.0;float c=cos(vInfo.w),s=sin(vInfo.w);p=mat2(c,s,-s,c)*p;
    float r=length(p);
    float polar=atan(p.y,p.x+0.0001);
    float arm=abs(sin(polar*3.0))*r;
    float a0=(1.0-smoothstep(.04,.18,arm))*(1.0-smoothstep(.57,.89,r));
    float frost=(.78*a0+.44*exp(-r*r*19.0))*(1.0-smoothstep(.68,1.0,r));
    float gold=exp(-abs(p.x)*9.2)*exp(-abs(p.y)*2.5)*(1.0-smoothstep(.52,.98,abs(p.y)));
    float a=mix(frost,gold,step(.5,vInfo.z))*vInfo.y;
    if(a<.018)discard;
    vec3 pearl=mix(vec3(.57,.78,.94),vec3(.87,.97,1.0),exp(-r*r*6.0));
    vec3 amber=mix(vec3(.90,.35,.042),vec3(1.0,.76,.31),exp(-r*r*8.0));
    gl_FragColor=vec4(mix(pearl,amber,step(.5,vInfo.z)),min(.93,a));
    #include <colorspace_fragment>
   }
  `
 });
 const motes=new T.Points(g,m);motes.frustumCulled=false;motes.visible=false;motes.renderOrder=4;node.add(motes);

 // The weak-haze spine is a tiny tubular volume, never a camera-facing card.
 // An open tube has no caps and falls to zero at both ends.
 const rows=high?39:28, sides=8;
 const rib=new T.BufferGeometry(), v=new Float32Array((rows+1)*sides*3), uv=new Float32Array((rows+1)*sides*2);
 const indices=[];
 for(let i=0;i<=rows;i++)for(let j=0;j<sides;j++){
  const n=i*sides+j;uv[2*n]=i/rows;uv[2*n+1]=j/sides;
  if(i<rows){const j1=(j+1)%sides,a=i*sides+j1;indices.push(n,a,n+sides,a,a+sides,n+sides);}
 }
 const ribPos=new T.BufferAttribute(v,3).setUsage(T.DynamicDrawUsage);
 rib.setAttribute('position',ribPos);rib.setAttribute('uv',new T.BufferAttribute(uv,2));rib.setIndex(indices);
 const mistM=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  uniforms:{gain:{value:0}, time:{value:0}},
  vertexShader:`varying vec2 fUV; void main(){fUV=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`
   varying vec2 fUV; uniform float gain,time;
   void main(){
    float w=sin(3.14159*fUV.x);
    float n=.66+.25*sin(23.*fUV.x+17.*fUV.y-time*10.)+.09*cos(39.*fUV.x-29.*fUV.y+time*11.);
    float a=pow(max(0.,w),1.4)*n*gain;
    gl_FragColor=vec4(mix(vec3(.11,.29,.59),vec3(.41,.70,.99),w),a);
    #include <colorspace_fragment>
   }
  `});
 const mist=new T.Mesh(rib,mistM);mist.frustumCulled=false;mist.visible=false;mist.renderOrder=3;node.add(mist);
 const lamp=new T.PointLight(0xff9a53,0,1.13,2);lamp.castShadow=false;node.add(lamp);
 const sweep=new T.PointLight(0xffc882,0,2.55,2);sweep.castShadow=false;node.add(sweep);
 const pivot=new T.Vector3(), mid=new T.Vector3(), tangent=new T.Vector3(), a=new T.Vector3(), b=new T.Vector3();
 const p0=new T.Vector3(), p1=new T.Vector3(), wrapped=new T.Vector3(), U=new T.Vector3(0,1,0);
 let count=0,last={phase:'idle',time:0,count:0,turn:0,lamplight:0};
 function plot(i,x,y,z,size,alpha,gold){
  if(count>=N||alpha<.012)return;
  position[count*3]=x;position[count*3+1]=y;position[count*3+2]=z;
  attr[count*4]=size;attr[count*4+1]=alpha;attr[count*4+2]=gold;attr[count*4+3]=rand(i,13)*TAU+last.time*.9;
  count++;
 }
 function curve(out,s,theta,scale=1){
  const ang=theta+s*(TAU*.98);
  const r=(.22+1.00*Math.pow(Math.sin(Math.PI*s*.79),1.18))*scale;
  // Axis leans a little to the right as viewed from the Santa camera.
  // This keeps the strongest top curls away from the bauble lock.
  return out.set(mid.x+.14-s*.37+Math.cos(ang)*r, mid.y+.09+2.04*s,mid.z+.29+Math.sin(ang)*r*.55);
 }
 function update(f){
  const time=f.time??0,reduced=!!(f.reduced||f.reducedMotion);
  count=0;last={phase:f.phase,time,count:0,turn:0,lamplight:0};
  g.setDrawRange(0,0);lamp.intensity=0;sweep.intensity=0;motes.visible=false;mist.visible=false;
  if(reduced||f.settled||f.phase==='upgrade'||f.phase==='loading'||time>=plan.duration)return;
  const seam=anchors('VFX_Seam'), ctr=anchors('VFX_Interior');
  if(!seam||!ctr)return;
  const j=Math.min(5,Math.floor((time+.0001)/.24)), u=time-j*.24;
  if(j>0&&time<1.46){
   const bulb=anchors('VFX_Light_0'+j);
   if(bulb){
    lamp.position.copy(bulb);lamp.position.z+=.084;lamp.position.y+=.045;
    lamp.intensity=(1-sm(.030,.23,u))*3.06;
    lamp.distance=1.21;last.lamplight=j;
   }
  }
  if(time>rotor-.16&&time<rotor+.34){
   const k=sm(rotor-.16,rotor+.03,time)*(1-sm(rotor+.10,rotor+.34,time));
   const lock=anchors('VFX_Latch');
   pivot.copy(lock??seam);pivot.z+=.17;pivot.y+=.20;
   lamp.position.copy(pivot);lamp.intensity=k*2.15;lamp.distance=1.48;
   // The already-lit filaments appear to collect as the reflection narrows to the badge.
   last.lamplight=6;
  }

  mid.copy(ctr);
  mid.y=seam.y-.095;
  const rise=sm(coilAt-.02,coilAt+.61,time);
  const spin=-1.24+(time-coilAt)*1.24;
  const end=sm(resolve,resolve+.56,time);
  const strength=sm(coilAt-.02,coilAt+.38,time)*(1-sm(resolve-.02,resolve+.34,time));
  last.turn=rise;
  if(time>lift&&time<coilAt+.57){
   const nn=high?36:24;
   for(let i=0;i<nn;i++){
    const u=time-(lift+.055+rand(i,1)*.43);
    if(u<=0||u>.63)continue;
    const k=sm(0,.09,u)*(1-sm(.31,.63,u));
    const s=rand(i,3)-.5;
    plot(i,mid.x+s*1.84+u*s*.55,mid.y-.055+u*(.5+rand(i,4)*1.39)-u*u*.62,
     mid.z+.09+rand(i,6)*.55+u*.36, .30+rand(i,8)*.39,k*.67,0);
   }
  }
  if(time>coilAt-.025&&time<6.36){
   const nn=high?270:173;
   for(let i=0;i<nn;i++){
    const r=rand(i,1), s0=(i+rand(i,3)*.65)/nn;
    const lim=rise*.97+.024;
    const s=s0+Math.max(0,Math.min(resolve+.14,time)-coilAt)*(.075+.085*r);
    if(s>lim)continue;
    const alpha=sm(.02,.24,rise)*sm(0,.085,lim-s)*(1-sm(resolve+.30+r*.19,5.75+r*.48,time));
    if(alpha<.014)continue;
    curve(wrapped,s,spin+(rand(i,5)-.5)*.24,1);
    const scatter=(rand(i,6)-.5)*(.49+end*.55);
    wrapped.x+=scatter+(rand(i,7)-.5)*end*.85;
    wrapped.z+=(rand(i,9)-.5)*(.30+.42*end);
    wrapped.y+=(rand(i,16)-.5)*(.22+.39*end)+end*(r*.40-(time-resolve)*.21);
    const isGold=(i%5===1||i%11===2)?1:0;
    plot(i+40,wrapped.x,wrapped.y,wrapped.z,
     (isGold?.58:.62)+rand(i,14)*(isGold?.52:.76),
     alpha*(isGold?.93:.88)*(.62+r*.38),isGold);
   }
  }

  if(strength>.008){
   mist.visible=true;mistM.uniforms.gain.value=(high?.048:.036)*strength;mistM.uniforms.time.value=time;
   const lim=.11+rise*.89;
   for(let i=0;i<=rows;i++){
    const s=i/rows*lim;
    curve(p0,s,spin);curve(p1,Math.min(1.001,s+.002),spin);tangent.subVectors(p1,p0).normalize();
    a.crossVectors(tangent,U).normalize();b.crossVectors(tangent,a).normalize();
    const rad=.130+.108*Math.pow(Math.sin(Math.PI*i/rows),.77);
    for(let j=0;j<sides;j++){
     const w=TAU*j/sides,k=3*(i*sides+j);
     p1.copy(p0).addScaledVector(a,Math.cos(w)*rad).addScaledVector(b,Math.sin(w)*rad);
     v[k]=p1.x;v[k+1]=p1.y;v[k+2]=p1.z;
    }
   }
   ribPos.needsUpdate=true;
  }
  if(time>coilAt-.06){
   const glow=sm(coilAt-.06,coilAt+.34,time)*(1-sm(resolve-.03,resolve+.47,time));
   sweep.position.set(mid.x-.51+1.1*sm(coilAt,resolve,time),mid.y+.12,mid.z+.56);
   sweep.intensity=1.32*glow;
  }
  if(count){g.setDrawRange(0,count);pAttr.needsUpdate=true;packed.needsUpdate=true;motes.visible=true;}
  last.count=count;
 }
 function dispose(){node.removeFromParent();g.dispose();m.dispose();rib.dispose();mistM.dispose();}
 return {update,dispose,inspect(){return {...last};}};
}
