/** Lock-space transformation. No source and target model are visible together. */
export const UPGRADE_SECONDS=2.04;
export const UPGRADE_TITLE=1.38;
const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
const makeup={
 master:{color:0x84b9ff,core:0xd9f0ff,gold:false,rate:2,cusp:.13},
 elite:{color:0xb76cf2,core:0xd8b4ff,gold:false,rate:3,cusp:.25},
 legend:{color:0xffae39,core:0xffd385,gold:true,rate:1,cusp:.18}
};
export function createUpgrade(T,scene,low,tier='legend'){
 const look=makeup[tier]??makeup.legend;
 const group=new T.Group();group.name='Lock-space pulse';scene.add(group);group.visible=false;
 const origin=new T.Vector3(),temp=new T.Object3D();
 const color=new T.Color(look.color), core=new T.Color(look.core);
 const defaults={c:{value:color},cc:{value:core},alpha:{value:0},t:{value:0},pulse:{value:0},falloff:{value:0},ripple:{value:look.rate}};
 const fragmentCommon=`
  uniform vec3 c,cc;
  uniform float alpha,t,pulse,falloff,ripple;
  varying vec2 uv0;varying vec3 nv,vv;
  float noise(vec2 p){return sin(p.x+sin(p.y*1.1))*sin(p.y+sin(p.x*.7));}
 `;
 const vs=`
  varying vec2 uv0;varying vec3 nv,vv;
  void main(){uv0=uv;vec4 p=modelViewMatrix*vec4(position,1.);nv=normalMatrix*normal;vv=-p.xyz;gl_Position=projectionMatrix*p;}
 `;
 function shader(proc,double=true){
  return new T.ShaderMaterial({vertexShader:vs,fragmentShader:fragmentCommon+proc,uniforms:T.UniformsUtils.clone(defaults),
   depthWrite:false,transparent:true,side:double?T.DoubleSide:T.FrontSide,blending:T.AdditiveBlending});
 }
 // A spherical, ragged, feathered envelope that grows out of the latch and
 // carries the light along depth. Never a screen overlay or a slicing plane.
 const mantle=shader(`
 void main(){
   float f=abs(dot(normalize(nv),normalize(vv)));
   vec2 p=uv0*vec2(36.,21.);
   float n=.5+.5*noise(p+vec2(t*4.6,-t*3.1));
   float n2=.5+.5*noise(p*2.7+vec2(t*5.4,t*4.7));
   float edge=pow(1.-f,2.4);
   float yard=sin((uv0.y-uv0.x*.23)*26.-t*8.+5.*n)*.5+.5;
   float zebra=pow(yard,3.8)*.6+.4*n2;
   float a=alpha*(edge*.64+pow(zebra,2.1)*(.36+.2*falloff))*smoothstep(.06,.68,n+.24*zebra);
   gl_FragColor=vec4(mix(c,cc,clamp(falloff*pow(zebra,4.),0.,1.)),a);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`,false);
 const mantleMesh=new T.Mesh(new T.SphereGeometry(1,low?24:40,low?14:24),mantle);mantleMesh.renderOrder=21;group.add(mantleMesh);
 const shell2=mantle.clone();const s2=new T.Mesh(mantleMesh.geometry,shell2);s2.renderOrder=22;group.add(s2);
 const flash=shader(`
 void main(){vec2 p=uv0*2.-1.;float r=length(p);
  float veil=exp(-r*r*5.4)*(1.-smoothstep(.37,1.,r));
  float blade=exp(-abs(p.y)*19.)*exp(-abs(p.x)*2.8);
  float spark=pow(max(0.,1.-r),5.);
  gl_FragColor=vec4(mix(c,cc,clamp(spark*1.6,0.,1.)),alpha*(.65*veil+.22*blade+.3*spark));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,false);
 const flashMesh=new T.Mesh(new T.PlaneGeometry(2.5,1.42),flash);flashMesh.renderOrder=23;group.add(flashMesh);
 const ringMat=shader(`
 void main(){
  vec2 q=uv0*2.-1.;
  float r=length(q*vec2(1.,1.04));
  float angle=atan(q.y,q.x);
  float w=.017+.014*(sin(angle*5.0+t*11.)*.5+.5);
  float broken=.82+.18*sin(angle*14.+t*13.);
  float p0=exp(-abs(r-pulse)/w);
  float p1=.58*exp(-abs(r-(pulse-.06))/.024);
  float a=alpha*(p0*broken+p1)*(1.-smoothstep(.84,1.,r));
  gl_FragColor=vec4(mix(c,cc,clamp(p0*.42,0.,1.)),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,false);
 const floor=new T.Mesh(new T.PlaneGeometry(12,12),ringMat);floor.rotation.x=-Math.PI/2;floor.position.y=.008;floor.renderOrder=18;group.add(floor);
 const arcMat=new T.MeshBasicMaterial({color:look.core,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
 const loops=[];
 for(let i=0;i<look.rate+1;i++){
  const m=arcMat.clone();
  const loop=new T.Mesh(new T.TorusGeometry(1,i===0?.010:.006,5,low?42:66,Math.PI*(i?1.27:1.75)),m);
  loop.renderOrder=20;group.add(loop);loops.push(loop);
 }
 const n=low?32:65;
 const sparkGeo=tier==='elite'?new T.OctahedronGeometry(.034):new T.BoxGeometry(.012,.017,.078);
 const sparkMat=new T.MeshBasicMaterial({color:look.core,transparent:true,opacity:.85,blending:T.AdditiveBlending,depthWrite:false});
 const sparks=new T.InstancedMesh(sparkGeo,sparkMat,n);sparks.count=0;sparks.frustumCulled=false;sparks.renderOrder=24;group.add(sparks);
 const seamMat=new T.MeshBasicMaterial({color:look.color,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
 const seams=[-1,1].map(()=>{const o=new T.Mesh(new T.BoxGeometry(1,.018,.025),seamMat);o.renderOrder=19;group.add(o);return o;});
 const key=new T.PointLight(look.color,0,4.6,2);group.add(key);
 const patches=new Map(),latch={value:origin},energy={value:0},phase={value:0};
 function setSkin(model){
  model.traverse(o=>{if(!o.isMesh)return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m||m.isShaderMaterial||patches.has(m))continue;
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey;
    patches.set(m,[compile,key]);
    m.customProgramCacheKey=()=>key.call(m)+':phaseC1latch';
    m.onBeforeCompile=(s,r)=>{
     compile.call(m,s,r);
     s.uniforms.frLatch=latch;s.uniforms.frEnergy=energy;s.uniforms.frPhase=phase;s.uniforms.frGold={value:color};
     s.vertexShader='varying vec3 vFrLatch;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvFrLatch=(modelMatrix*vec4(transformed,1.)).xyz;');
     s.fragmentShader=`varying vec3 vFrLatch; uniform vec3 frLatch,frGold; uniform float frEnergy,frPhase;\n`+
      s.fragmentShader.replace('#include <opaque_fragment>',`
       vec3 pp=(vFrLatch-frLatch)*vec3(.69,1.1,.64);
       float dd=length(pp)+.053*sin(pp.x*20.+pp.z*13.+pp.y*9.);
       float a=exp(-abs(dd-frPhase)*10.0);
       outgoingLight+=frGold*(a*.59+.075)*frEnergy;
       #include <opaque_fragment>
      `);
    };
    m.needsUpdate=true;
   }
  });
 }
 let old,newer,active=false;
 function restore(){
  for(const [m,[fn,k]] of patches){m.onBeforeCompile=fn;m.customProgramCacheKey=k;m.needsUpdate=true;}
  patches.clear();
 }
 function rnd(i,k=0){const v=Math.sin(i*173.691+k*412.671+3.1)*19583.5363;return v-Math.floor(v);}
 return {
  begin(a,b,y=1.18,z=1.0,lock=null){
   old=a;newer=b;origin.set(lock?.x??0,lock?.y??y,lock?.z??z);origin.z+=.045;
   old.visible=true;newer.visible=false;group.visible=true;active=true;
   setSkin(a);setSkin(b);
   flashMesh.position.copy(origin);flashMesh.position.z+=.09;
   key.position.copy(origin);key.position.y+=.36;key.position.z+=.47;
   floor.position.z=origin.z*.46;
   for(const q of seams){q.position.set(0,y+.021,z+.027);}
  },
  update(t,camera){
   if(!active)return {title:false};
   old.visible=t<1.004;newer.visible=!old.visible;
   const band=smooth(.29,.64,t)*(1-smooth(.94,1.27,t));
   const sweep=smooth(.66,1.29,t);
   const sh=smooth(.61,.87,t)*(1-smooth(1.055,1.34,t));
   const impl=smooth(.76,1.003,t)*(1-smooth(1.016,1.26,t));
   const cam=camera;
   if(cam)flashMesh.quaternion.copy(cam.quaternion);
   flash.uniforms.t.value=t;
   flash.uniforms.alpha.value=band*.13+impl*.51;
   const rr=.20+sweep*2.39;
   mantleMesh.position.set(origin.x,origin.y+(1.15-origin.y)*sweep,origin.z-.91*sweep);
   mantleMesh.scale.set(rr,rr*.684,rr*.68);
   s2.position.copy(mantleMesh.position);s2.scale.copy(mantleMesh.scale).multiplyScalar(1.112);s2.rotation.y=t*.94;
   for(const [j,m] of [mantle,shell2].entries()){
    m.uniforms.alpha.value=sh*(j?.31:.62)+impl*(j?.17:.30);m.uniforms.falloff.value=impl;m.uniforms.t.value=t+j*.39;
   }
   floor.visible=t>.70&&t<1.61;
   ringMat.uniforms.pulse.value=.05+.88*smooth(.69,1.61,t);
   ringMat.uniforms.alpha.value=smooth(.70,.94,t)*(1-smooth(1.20,1.61,t))*.74;
   ringMat.uniforms.t.value=t;
   key.intensity=band*1.0+sh*(low?3.2:4.7)+impl*(low?1.75:2.8);
   seamMat.opacity=band*.68;
   seams.forEach((q,i)=>{const x=.13+1.40*smooth(.30,.73,t);q.scale.x=x;q.position.x=(i===0?-1:1)*x/2;q.visible=band>.007;});
   loops.forEach((o,i)=>{
    const u=smooth(.615+i*.046,1.39+i*.022,t),a=Math.sin(Math.PI*u);
    o.visible=a>.017;o.position.copy(mantleMesh.position);o.rotation.set(.16+i*.52,.31+i*.39,-.06+i*.81+t*.58);
    o.scale.setScalar(.32+u*(1.9+i*.11));o.material.opacity=a*(tier==='master'?.28:.34)*(i? .78:1);
   });
   sparks.count=0;
   for(let i=0;i<n;i++){
    const u=t-(.78+.22*rnd(i));if(u<0||u>.67)continue;
    const th=rnd(i,1)*2*Math.PI, speed=.7+2.55*rnd(i,2), r=.14+u*speed;
    temp.position.set(origin.x+Math.cos(th)*r,origin.y+.12+u*(rnd(i,3)*2.5-.55)-.86*u*u,origin.z-.31+Math.sin(th)*r*.60);
    if(temp.position.y<.03)continue;
    temp.rotation.set(th+u*8,rnd(i,2)*4,u*4);temp.scale.setScalar((.53+rnd(i,4)*.83)*smooth(0,.085,u)*(1-smooth(.44,.67,u)));temp.updateMatrix();
    sparks.setMatrixAt(sparks.count++,temp.matrix);
   }
   sparks.instanceMatrix.needsUpdate=true;energy.value=band*.55+sh*.8;phase.value=.12+sweep*2.35;
   return {title:t>=UPGRADE_TITLE,transition:smooth(.76,1.34,t),target:newer.visible};
  },
  end(){
   if(!active)return;
   old.visible=false;newer.visible=true;restore();group.visible=false;active=false;
  },
  dispose(){
   this.end();group.removeFromParent();sparks.dispose();
   const g=new Set(),m=new Set();
   group.traverse(o=>{if(o.geometry)g.add(o.geometry);if(o.material)m.add(o.material);});
   for(const x of g)x.dispose();for(const x of m)x.dispose();arcMat.dispose();
  }
 };
}

/** The two environmental sets share one world-space camera. Complementary
 * dither masks allow a brief continuous reveal, not a cut or a blackout. */
export function createSceneryShift(T, scene, source, target, staged){
 const old={environment:scene.environment,environmentIntensity:scene.environmentIntensity,background:scene.background,fog:scene.fog};
 const aColor=old.background?.isColor?old.background.clone():new T.Color(0x151825);
 const bColor=staged.background?.isColor?staged.background.clone():new T.Color(0x131827);
 const fog=new T.FogExp2(aColor,.045);scene.fog=fog;
 const sky=aColor.clone();scene.background=sky;
 const aMix={value:0},bMix={value:0},patches=[];
 function install(group,value,polarity){
  const found=new Set();
  group.traverse(o=>{if(!o.isMesh)return;
   for(const m of Array.isArray(o.material)?o.material:[o.material])found.add(m);});
  for(const m of found){
   if(!m)continue;
   const fn=m.onBeforeCompile,k=m.customProgramCacheKey,def=m.defines;
   const den=polarity?1.0:0.0;
   patches.push([m,fn,k,def]);
   m.customProgramCacheKey=()=>k.call(m)+':phase-c1-scenery-'+den;
   m.onBeforeCompile=(s,r)=>{
    fn.call(m,s,r);s.uniforms.frMix=value;
    const noise=`
     float px=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
     if(${den.toFixed(1)}>.5 ? px>=frMix : px<frMix)discard;
    `;
    s.fragmentShader='uniform float frMix;\n'+s.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/,m=>m+noise);
   };
   m.needsUpdate=true;
  }
 }
 const lights=[];
 function list(x,k){x.traverse(o=>{if(o.isLight)lights.push({light:o,k,unscaled:o.intensity});});}
 list(source,0);list(target,1);
 install(source,aMix,0);install(target,bMix,1);
 scene.add(target);target.visible=false;
 return {
  before(){for(const q of lights)q.light.intensity=q.unscaled;},
  mix(t){
   aMix.value=bMix.value=t;source.visible=t<.9999;target.visible=t>.0001;
   sky.copy(aColor).lerp(bColor,t);fog.color.copy(sky);
   fog.density=T.MathUtils.lerp(old.fog?.density??.047,staged.fog?.density??.035,t);
   const bg=t>=.53?staged:old;
   scene.environment=bg.environment;scene.environmentIntensity=bg.environmentIntensity;
   for(const q of lights){q.unscaled=q.light.intensity;q.light.intensity*=q.k?t:1-t;}
  },
  dispose(final=false){
   for(const q of lights)q.light.intensity=q.unscaled;
   for(const [m,fn,k,def] of patches){m.onBeforeCompile=fn;m.customProgramCacheKey=k;m.defines=def;m.needsUpdate=true;}
   source.visible=!final;target.visible=final;
   const end=final?staged:old;
   scene.environment=end.environment;scene.environmentIntensity=end.environmentIntensity;scene.background=end.background;scene.fog=end.fog;
   if(!final)staged.add(target);
  }
 };
}
