/** C.2 Legend: one static GPU batch of raised audience lights; two deterministic branch fans. */
import {PLANS} from './director.js';
const cue=Object.fromEntries(PLANS.legend.cues.map(({id,at})=>[id,at]));
const sm=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
const rand=(i,k)=>{const r=Math.sin(i*37.441+k*83.217+11.6)*43758.5453;return r-Math.floor(r);};
const pointFrag=`
 varying vec3 vColor; varying float vAlpha;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;float d=dot(p,p);if(d>1.)discard;
  float bloom=exp(-5.4*d)*(1.-smoothstep(.59,1.,d));
  float core=exp(-20.*d);
  gl_FragColor=vec4(mix(vColor,vec3(1.,.92,.74),core*.62),vAlpha*(bloom*.62+core*.39));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
const pointMat=(T,vert,n)=>new T.ShaderMaterial({vertexShader:vert,fragmentShader:pointFrag,
  uniforms:{time:{value:0},gain:{value:0},launch:{value:cue.open},fan:{value:cue.fanfare},pixel:{value:1}},
  transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,name:n});
function pix(p){p.onBeforeRender=(renderer,_s,camera)=>{
  const h=renderer.getCurrentViewport(p.userData.vp).w; p.material.uniforms.pixel.value=h*Math.min(2,camera.zoom||1)/520;
};}
export function buildLegendC2({T, group, bowls, limit, arc, high}){
 const n=high?2840:2048;
 const p0=[], spread=[];
 for(let i=0;i<n;i++){
  const deck=rand(i,1)>.55?1:0,D=bowls[deck],j=Math.floor(rand(i,2)*D.rows);
  const a=(rand(i,3)*2-1)*(limit-.02),r=D.radius+j*D.run+.23+rand(i,4)*.36;
  const [x,y,z]=arc(a,r,D.y+j*D.rise);
  p0.push(x,y+.27+rand(i,5)*.11,z);
  const band=Math.floor((a+limit)/.144)*.016;
  spread.push(a,(i%7===0? .11:0)+rand(i,6)*.16+band,rand(i,7),rand(i,8));
 }
 const crowdGeo=new T.BufferGeometry();
 crowdGeo.setAttribute('position',new T.Float32BufferAttribute(p0,3));
 crowdGeo.setAttribute('spread',new T.Float32BufferAttribute(spread,4));
 const crowdMat=pointMat(T,`
  uniform float time,gain,launch,pixel;attribute vec4 spread;
  varying vec3 vColor;varying float vAlpha;
  void main(){
   float d=time-launch-abs(spread.x)*.24-spread.y;
   float lift=smoothstep(.03,.34,d);
   vec3 p=position;p.y+=lift*(.24+.32*spread.z);
   p.x+=sin(time*2.7+spread.z*18.5)*.054*lift;
   float spark=(.62+.38*sin(time*6.2+spread.z*55.+spread.y*12.));
   float sector=1.-smoothstep(1.05,2.7,time-launch+spread.y*.34);
   vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
   float range=16./max(8.,-v.z);
   gl_PointSize=clamp(pixel*range*(3.65+3.75*pow(spread.w,2.8)),1.0,7.0);
   vColor=mix(vec3(.32,.54,1.),vec3(1.,.60,.19),smoothstep(.14,.55,spread.z));
   vAlpha=gain*lift*sector*spark*(.44+1.04*pow(spread.w,2.9));
  }`,'Legend · raised phone lights');
 const crowd=new T.Points(crowdGeo,crowdMat);crowd.frustumCulled=false;crowd.renderOrder=5;crowd.userData.vp=new T.Vector4();pix(crowd);group.add(crowd);
 // At z=-4.5, camera yaw shifts the distant optical axis positive on screen.
 // Asymmetric stage launch sites therefore flank the cup symmetrically in frame.
 const nTraj=high?100:64, tail=high?7:5, count=nTraj*2*tail, pp=[], vv=[], tt=[], lp=[], lv=[], lt=[];
 for(let k=0;k<2;k++)for(let i=0;i<nTraj;i++){
  const ix=k*nTraj+i, angle=(rand(ix,11)*2.-1.)*1.04, speed=1.30+rand(ix,12)*2.09;
  const left=k===0, x=left?-5.98:2.54;
  // launch velocity is strongly upward; the sideways ± fans stay clear of lid.
  const dx=Math.sin(angle)*speed*.92, dy=4.48+Math.cos(angle)*speed*.74, dz=(rand(ix,13)-.5)*1.12;
  const delay=k*.048+Math.pow(rand(ix,14),2.3)*.153;
  for(let j=0;j<tail;j++){
   pp.push(x,.42,-4.28);
   vv.push(dx,dy,dz);
   tt.push(delay,j*.034,.79+rand(ix,15)*.45,rand(ix,16));
  }
  if(i%2===0)for(let k=0;k<4;k++)for(let n=0;n<2;n++){
   lp.push(x,.42,-4.28);lv.push(dx,dy,dz);
   lt.push(delay,k*.038+n*.036,.79+rand(ix,15)*.45,rand(ix,16));
  }
 }
 const sparkGeo=new T.BufferGeometry();
 sparkGeo.setAttribute('position',new T.Float32BufferAttribute(pp,3));
 sparkGeo.setAttribute('velocity',new T.Float32BufferAttribute(vv,3));
 sparkGeo.setAttribute('meta',new T.Float32BufferAttribute(tt,4));
 const sparkMat=pointMat(T,`
 uniform float time,gain,fan,pixel;attribute vec3 velocity;attribute vec4 meta;
 varying vec3 vColor;varying float vAlpha;
 void main(){
   float age=time-fan-meta.x-meta.y;
   float s=clamp(age,0.,meta.z);
   vec3 p=position+velocity*(1.-exp(-.51*s))/.51;
   p.y-=2.02*s*s;
   vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
   gl_PointSize=clamp(pixel*11./max(5.,-v.z)*(3.1+3.5*meta.w)/(1.+meta.y*3.),1.,7.);
   float trail=exp(-meta.y*7.1);
   float melt=1.-smoothstep(meta.z*.55,meta.z,s);
   float flares=.69+.31*sin(s*36.+meta.w*65.);
   vAlpha=step(0.,age)*trail*melt*gain*flares*(.64+.66*meta.w);
   vColor=mix(vec3(1.,.42,.09),vec3(1.,.83,.41),meta.w);
 }`,'Legend · two ballistic gold fans');
 const sparks=new T.Points(sparkGeo,sparkMat);sparks.frustumCulled=false;sparks.renderOrder=6;sparks.userData.vp=new T.Vector4();pix(sparks);group.add(sparks);
 const traceGeo=new T.BufferGeometry();
 traceGeo.setAttribute('position',new T.Float32BufferAttribute(lp,3));
 traceGeo.setAttribute('velocity',new T.Float32BufferAttribute(lv,3));
 traceGeo.setAttribute('meta',new T.Float32BufferAttribute(lt,4));
 const traceMat=new T.ShaderMaterial({
  uniforms:{time:{value:0},gain:{value:0},fan:{value:cue.fanfare}},
  vertexShader:`
    uniform float time,gain,fan;attribute vec3 velocity;attribute vec4 meta;varying float vGain;
    void main(){
      float age=time-fan-meta.x-meta.y;
      float s=clamp(age,0.,meta.z);
      vec3 p=position+velocity*(1.-exp(-.51*s))/.51;
      p.y-=2.02*s*s;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      vGain=gain*step(0.,age)*exp(-meta.y*11.)*(1.-smoothstep(meta.z*.55,meta.z,s))*(.28+meta.w*.26);
    }`,
  fragmentShader:`
    varying float vGain;
    void main(){gl_FragColor=vec4(1.,.52,.13,vGain);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:true,
  name:'Legend · tapered fireworks trails'
 });
 const traces=new T.LineSegments(traceGeo,traceMat);traces.frustumCulled=false;traces.renderOrder=5;group.add(traces);
 const returns=[];
 for(const x of [-5.98,2.54]){
  const lamp=new T.PointLight(0xffaf50,0,9.,2);lamp.position.set(x,1.73,-4.05);group.add(lamp);returns.push(lamp);
 }
 function act(t,morph,reduced){
  const active=!morph&&!reduced;
  const crowdGain=active?sm(cue.open-.01,cue.open+.15,t)*(1-sm(4.63,5.63,t)):0;
  crowd.visible=crowdGain>.001;crowdMat.uniforms.gain.value=crowdGain*1.64;crowdMat.uniforms.time.value=t;
  const on=active&&t>=cue.fanfare&&t<4.96;
  sparks.visible=traces.visible=on;sparkMat.uniforms.time.value=traceMat.uniforms.time.value=t;sparkMat.uniforms.gain.value=on?1.31:0;traceMat.uniforms.gain.value=on?1:0;
  for(const [i,lamp] of returns.entries()){
   const u=t-cue.fanfare-i*.045;
   lamp.intensity=active?sm(0,.15,u)*(1-sm(.23,.94,u))*(i?8:11):0;
  }
 }
 function release(){for(const x of [crowd,sparks,traces,...returns])x.removeFromParent();crowdGeo.dispose();sparkGeo.dispose();traceGeo.dispose();crowdMat.dispose();sparkMat.dispose();traceMat.dispose();}
 return {act,release,crowdCount:n,sparkCount:count};
}
