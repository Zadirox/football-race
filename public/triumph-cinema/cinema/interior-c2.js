import {PLANS} from './director.js';
/** A local bounce field on actual lining, rim and lid surfaces, not a screen overlay or world point light. */
const looks={
 professional:{lining:/baize lining|emerald interior diffuser/i,rim:/brushed gunmetal|flowing grain/i,tint:0x50e8a9,fringe:0x4dac83,level:.73,edge:.13},
 master:{lining:/crushed midnight lining|icy sapphire light guide/i,rim:/directionally brushed silver|polished silver bevel/i,tint:0x4595f5,fringe:0x6ab5ff,level:.71,edge:.19},
 elite:{lining:/plum suede/i,rim:/bead-blasted black metal|brushed graphite/i,tint:0xb074f9,fringe:0x794abe,level:.64,edge:.14},
 legend:{lining:/oxblood suede|warm electroluminescent gasket/i,rim:/warm brushed trophy gold|polished edges/i,tint:0xffbd5e,fringe:0xe98d39,level:1.17,edge:.26},
 santa:{lining:/velvet lining|interior warm line/i,rim:/polished gold trim|burnished champagne brass/i,tint:0xffbb66,fringe:0xea8748,level:.57,edge:.17}
};
export function createInterior({T,tier,raw,anchor,depth}){
 const look=looks[tier],plan=PLANS[tier],lift=plan.lead+plan.liftAt;
 const mode={professional:0,master:1,elite:2,legend:3,santa:4}[tier];
 const patch=new Map();
 const uniforms={
  frSource:{value:new T.Vector3()},
  frRim:{value:new T.Vector3()},
  frColor:{value:new T.Color(look.tint)},
  frFringe:{value:new T.Color(look.fringe)},
  frGain:{value:0},
  frSpread:{value:.055},
  frTime:{value:0},
  frWidth:{value:1.5},
  frDepth:{value:Math.max(.5,Math.min(1.05,depth*.43))},
 };
 const matches=[];
 raw.traverse(o=>{
  if(!o.isMesh)return;
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m?.isMeshStandardMaterial||patch.has(m))continue;
   const lining=look.lining.test(m.name);
   if(!lining&&!look.rim.test(m.name))continue;
   const old=m.onBeforeCompile,key=m.customProgramCacheKey;
   patch.set(m,{old,key});matches.push(m.name);
   m.customProgramCacheKey=()=>key.call(m)+':interiorC2:'+mode+':'+Number(lining);
   m.onBeforeCompile=function(s,r){
    old.call(this,s,r);
    Object.assign(s.uniforms,uniforms);
    s.vertexShader='varying vec3 vFrInPos,vFrInN;\n'+s.vertexShader.replace('#include <project_vertex>',`
     #include <project_vertex>
     vFrInPos=(modelMatrix*vec4(transformed,1.)).xyz;
     vFrInN=inverseTransformDirection(normalize(transformedNormal),viewMatrix);
    `);
    const effect=lining?`
      vec3 rel=vFrInPos-frSource;
      float w=length(rel*vec3(.62,.44,1.10));
      vec3 cn=normalize(vFrInN);
      float facing=.48+.52*abs(dot(cn,normalize(frSource-vFrInPos+vec3(0.,.04,0.))));
      // A warm indirect bounce follows the real fabric, black leather and rim;
      // the lowest point is not clipped to a rectangle or emissive insert.
      float well=exp(-1.06*w*w), core=exp(-2.9*w*w);
      float lower=exp(-abs(rel.y)*.86);
      float line=exp(-abs(abs(rel.z+.06)-frDepth*.73)*14.);
      float side=exp(-abs(abs(rel.x)-1.05)*12.);
      float ribbon=sin(5.*rel.x-2.*frTime)+.38*sin(11.*rel.x+3.*rel.z);
      float rail0=exp(-abs(rel.x-(.96-.96*frSpread))*11.);
      float rail1=exp(-abs(rel.x+(.96-.96*frSpread))*11.);
      float facets=.57+.43*abs(sin(rel.x*9.+rel.z*10.+rel.y*8.)*cos(rel.z*15.-rel.y*5.));
      float shape,scint;
      #if FR_TIER == 0
       shape=.29*well+.94*(line*.80+side*.37)*exp(-abs(rel.y)*1.3)*exp(-abs(rel.x)*.41)*(.84+.16*ribbon);
       scint=.20*line;
      #elif FR_TIER == 1
       shape=.57*well+(.23*(rail0+rail1))*pow(lower,3.2);
       scint=.29*core+.19*max(rail0,rail1)*lower;
      #elif FR_TIER == 2
       shape=.35*well+.79*well*facets;
       scint=.60*core*facets;
      #elif FR_TIER == 3
       shape=.34*well+1.04*core;
       scint=.52*core;
      #else
       shape=.47*well+.51*core+.22*line*lower;
       scint=.43*core;
      #endif
      // Texture stays visible even in the hot core; base luminance is not replaced.
      float detail=.48+.52*sqrt(clamp(dot(diffuseColor.rgb,vec3(.213,.715,.072))*3.6,0.,1.));
      outgoingLight+=mix(frFringe,frColor,clamp(.27+scint,0.,1.))*shape*frGain*(.62+.38*facing)*detail*FR_STRENGTH;
    `:`
      vec3 rel=vFrInPos-frRim;
      vec3 ns=normalize(vFrInN);
      float down=smoothstep(.03,.78,ns.y);
      float bound=(1.-smoothstep(frDepth*.64,frDepth,abs(rel.z)))*
                  (1.-smoothstep(frWidth*.56,frWidth*.94,abs(rel.x)));
      float inside=exp(-abs(rel.y)*5.5)*bound*down;
      outgoingLight+=frColor*inside*frGain*FR_STRENGTH;
    `;
    s.fragmentShader=`#define FR_TIER ${mode}
     #define FR_STRENGTH ${(lining?look.level:look.edge).toFixed(3)}
     varying vec3 vFrInPos,vFrInN;
     uniform vec3 frSource,frRim,frColor,frFringe;
     uniform float frGain,frSpread,frTime,frWidth,frDepth;
    `+s.fragmentShader.replace('#include <opaque_fragment>',effect+'\n#include <opaque_fragment>');
   };
   m.needsUpdate=true;
  }
 });
 // An optically soft, genuinely 3D shaft stays below/around the rim;
 // surrounding polygons occlude it using the actual GLB scene depth.
 const wrapper=raw.parent;
 let volume=null;
 const world=new T.Vector3(), scl=new T.Vector3();
 if((tier==='legend'||tier==='santa')&&wrapper){
  const g=new T.SphereGeometry(1,28,18);
  const m=new T.ShaderMaterial({
   uniforms:{c:{value:new T.Color(look.tint)},soft:{value:new T.Color(look.fringe)},a:{value:0}},
   vertexShader:`
    varying vec3 l,n,v;
    void main(){l=position;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;gl_Position=projectionMatrix*p;}
   `,
   fragmentShader:`
    uniform vec3 c,soft;uniform float a;varying vec3 l,n,v;
    void main(){
     float feather=pow(max(0.,dot(normalize(n),normalize(v))),2.1);
     float hot=exp(-4.6*(l.x*l.x+l.y*l.y*.38));
     float fade=smoothstep(-1.,-.28,l.y)*(1.-smoothstep(.15,.98,l.y));
     gl_FragColor=vec4(mix(soft,c,hot),a*feather*fade*(.37+.69*hot));
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }
   `,side:T.FrontSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  });
  volume=new T.Mesh(g,m);volume.visible=false;volume.renderOrder=10;volume.name='Soft occluded interior light';wrapper.add(volume);
 }
 let source=null,rest=0;
 function update(f){
  const at=f.time||0,op=f.open||0, reduced=f.reduced||f.reducedMotion;
  uniforms.frTime.value=at;
  if(f.phase==='upgrade'||f.phase==='loading'){uniforms.frGain.value=0;if(volume)volume.visible=false;rest=0;return;}
  const a=anchor('VFX_Interior'), b=anchor('VFX_Seam');
  if(!a||!b){uniforms.frGain.value=0;return;}
  const l=uniforms.frSource.value.copy(a);
  l.y=T.MathUtils.lerp(a.y,b.y,tier==='legend'?.36:.48);l.z=a.z+(tier==='professional'?.11:0);
  uniforms.frRim.value.copy(a);uniforms.frRim.value.y=b.y;
  uniforms.frSpread.value=T.MathUtils.smoothstep(at,lift+.07,lift+.84);
  const rise=T.MathUtils.smoothstep(at,lift-.12,lift+.61);
  const reveal=T.MathUtils.smoothstep(op,.016,.42);
  const peak=Math.sin(Math.PI*T.MathUtils.smoothstep(at,lift-.055,lift+1.53));
  const resolve=tier==='santa'?T.MathUtils.smoothstep(at,3.55,4.10)*(1-T.MathUtils.smoothstep(at,4.23,5.50))*.19:0;
  rest=reduced?.52:rise*(.42+.58*reveal)*(.67+.39*peak)+resolve;
  uniforms.frGain.value=rest;
  if(volume){
   volume.visible=rest>.04&&op>.21;
   world.copy(a);world.y=b.y-(tier==='legend'?.02:.12);world.z=a.z+.11;
   wrapper.updateWorldMatrix(true,false);wrapper.worldToLocal(world);wrapper.getWorldScale(scl);
   volume.position.copy(world);
   volume.scale.set((tier==='legend'?.63:.45)/scl.x,(tier==='legend'?.24:.15)/scl.y,(tier==='legend'?.58:.46)/scl.z);
   volume.material.uniforms.a.value=rest*(tier==='legend'?.48:.31);
  }
 }
 function setRestGain(gain){
  uniforms.frGain.value=gain;
  if(volume)volume.material.uniforms.a.value=gain*(tier==='legend'?.48:.31);
 }
 return {update,fade(u){setRestGain(rest*(1-.80*T.MathUtils.smoothstep(u,0,1)));},
  choice(t,animated){
   uniforms.frTime.value=plan.duration+(animated?t*.45:0);
   setRestGain(rest*(animated?.69+.07*Math.sin(t*1.52)+.033*Math.sin(t*2.7):.69));
  },
  inspect(){return {tier,matchedMaterials:matches.slice(),gain:uniforms.frGain.value,source:uniforms.frSource.value.toArray()};},
  dispose(){if(volume){volume.removeFromParent();volume.geometry.dispose();volume.material.dispose();volume=null;}for(const [m,{old,key}] of patch){m.onBeforeCompile=old;m.customProgramCacheKey=key;m.needsUpdate=true;}patch.clear();}};
}
