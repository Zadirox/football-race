/** Phase C.1 stage with the C.2 reveal layered into Legend only. */
import {buildLegendC2} from './legend-c2.js';
import {PLANS} from './director.js';
const beats=Object.fromEntries(PLANS.legend.cues.map(({id,at})=>[id,at]));
const pi=Math.PI;
const saturate=n=>Math.min(1,Math.max(0,n));
const ease=(a,b,x)=>{const u=saturate((x-a)/(b-a));return u*u*(3-2*u);};
export function buildStadiumC1({T, tier, root, q=true, quality, scene}){
 const high=quality?quality!=='low':q, gold=tier==='legend';
 const group=new T.Group();group.name=gold?'Triumph Arena · awards':'Northern Stand · night match';root.add(group);
 const G=new Set(), M=new Set(), I=new Set(), maps=new Set();
 const geo=x=>(G.add(x),x), own=x=>(M.add(x),x);
 const m=(color,v={})=>own(new T.MeshStandardMaterial({color,roughness:.72,envMapIntensity:.29,...v}));
 const lightMat=(color,v={})=>own(new T.MeshBasicMaterial({color,...v}));
 const mesh=(g,s)=>{
  const o=new T.Mesh(g,s);group.add(o);return o;
 };
 const unit=geo(new T.BoxGeometry()), peg=geo(new T.CylinderGeometry(.48,.37,1,6)), headGeo=geo(new T.IcosahedronGeometry(.5,0));
 let seed=gold?776183:776581;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const BATCH=new Map(), dummy=new T.Object3D();
 const batch=(g,mat,pos,sc,ry=0,rz=0,tint=undefined)=>{
  const key=g.id+':'+mat.id,o=BATCH.get(key)||{g,mat,mats:[],tints:[]};BATCH.set(key,o);
  dummy.position.set(...pos);dummy.scale.set(...sc);dummy.rotation.set(0,ry,rz);dummy.updateMatrix();
  o.mats.push(dummy.matrix.clone());o.tints.push(tint);
 };
 const box=(s,x,y,z,w,h,d,ry=0,rz=0)=>batch(unit,s,[x,y,z],[w,h,d],ry,rz);
 function positions(v){
  const g=geo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();return g;
 }
 function quad(arr,A,B,C,D){arr.push(...A,...B,...C,...A,...C,...D);}
 function arc(a,r,y,depth=0){return [Math.sin(a)*(r*1.10),y,-1.7-depth-Math.cos(a)*r*.77];}
 function path(a0,a1,steps,fn){
  return Array.from({length:steps+1},(_,i)=>fn(a0+(a1-a0)*i/steps,i));
 }
 function strip(mat,a0,a1,steps,f1,f2){
  const v=[],U=path(a0,a1,steps,f1),V=path(a0,a1,steps,f2);
  for(let i=0;i<steps;i++)quad(v,U[i],U[i+1],V[i+1],V[i]);
  return mesh(positions(v),mat);
 }
 function pathsToMesh(rows,mat,thickness=.015){
  const buf=[];
  for(const path of rows){
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,mx=-dz*thickness/len,mz=dx*thickness/len;
    quad(buf,[a[0]+mx,a[1],a[2]+mz],[b[0]+mx,b[1],b[2]+mz],[b[0]-mx,b[1],b[2]-mz],[a[0]-mx,a[1],a[2]-mz]);
    quad(buf,[a[0],a[1]-thickness,a[2]],[b[0],b[1]-thickness,b[2]],[b[0],b[1]+thickness,b[2]],[a[0],a[1]+thickness,a[2]]);
   }
  }
  return mesh(positions(buf),mat);
 }
 // Pitch lives below the trophy platform. Painted pitch markings and clipped
 // mowing strips remain geometric, never a photograph of the place.
 const field=m(gold?0x182b1e:0x16362f,{roughness:.91}), fieldL=m(gold?0x213924:0x1e433b);
 const ground=m(gold?0x0b111b:0x0c1c2a,{roughness:.64});
 const g=mesh(geo(new T.PlaneGeometry(72,52)),ground);g.rotation.x=-pi/2;g.position.set(0,-.565,-11);
 for(let i=0;i<9;i++)box(i%2?field:fieldL,0,-.534,-5.7-i*1.27,29,.025,1.27);
 const white=m(0x9ea797,{emissive:0x2a393a,emissiveIntensity:.3,roughness:.88});
 box(white,0,-.513,-6.8,27,.013,.065);
 box(white,0,-.512,-14.5,27,.013,.047);
 for(const x of [-13.5,13.5])box(white,x,-.512,-11.08,.044,.010,6.8);
 box(white,0,-.511,-11.1,.050,.013,6.8);
 const circle=path(0,2*pi,36,a=>[Math.cos(a)*2.1,-.507,-11.1+Math.sin(a)*2.1]);
 pathsToMesh([circle],m(0x8f9d96,{side:T.DoubleSide}),.028);
 const barrier=m(0x121e2a,{metalness:.28,roughness:.5}), steel=m(gold?0xaa9879:0x778d9e,{metalness:.68,roughness:.45});
 const dark=m(gold?0x090d17:0x0a1626,{roughness:.74,side:T.DoubleSide});
 const step=m(gold?0x152023:0x152c3e,{roughness:.84,side:T.DoubleSide});
 const rim=m(gold?0xc19452:0x8cabc0,{metalness:.75,roughness:.38,envMapIntensity:.87});
 const insert=m(gold?0x4e3a23:0x283f52,{metalness:.56,roughness:.37});
 // Crown plinth, not a floating block. Tapered carved bottom, textured
 // anthracite top and paired polished inlays under the real GLB.
 const noise=()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=high?256:128;
  const c=canvas.getContext('2d'),n=canvas.width,im=c.createImageData(n,n);
  for(let i=0;i<n*n;i++){
   const x=i%n,y=Math.floor(i/n),gr=2.2*Math.sin(x*.134+y*.044)+1.4*Math.cos(x*.256-y*.064)+7*rnd(),l=52+gr;
   im.data[i*4]=l;im.data[i*4+1]=l+2;im.data[i*4+2]=l+7;im.data[i*4+3]=255;
  }
  c.putImageData(im,0,0);
  const a=new T.CanvasTexture(canvas);a.colorSpace=T.SRGBColorSpace;a.minFilter=T.LinearMipmapLinearFilter;maps.add(a);return a;
 };
 const top=m(0xb7bdc3,{map:noise(),roughness:gold?.25:.38,metalness:.43,envMapIntensity:1.04}),
       podiumSide=m(gold?0x20232b:0x212e3a,{metalness:.54,roughness:.38});
 function podium(rad0,rad1,y,h,mat,seg=high?56:36){
  const o=mesh(geo(new T.CylinderGeometry(rad0,rad1,h,seg)),mat);
  o.scale.z=gold?.62:.64;o.position.y=y;return o;
 }
 podium(3.43,3.54,-.414,.29,podiumSide);
 podium(3.29,3.42,-.238,.066,insert);
 podium(3.18,3.30,-.178,.046,rim);
 podium(3.13,3.18,-.147,.027,podiumSide);
 podium(3.03,3.13,-.126,.027,rim);
 podium(3.025,3.027,-.064,.092,top);
 const lip=lightMat(gold?0x5b4530:0x334f60,{side:T.DoubleSide});
 strip(lip,-pi,pi,80,a=>[2.875*Math.sin(a),-.016,1.78*Math.cos(a)],a=>[2.893*Math.sin(a),-.016,1.797*Math.cos(a)]);
 // Two decks each have true risers and separate gaps for illuminated stairs.
 // Slanted lower bowl and floating cantilevered second deck give parallax at lock/finale.
 const bowls=gold?[{radius:9.55,y:-.39,rows:6,rise:.42,run:.79,deep:.60},
                         {radius:14.45,y:2.69,rows:6,rise:.63,run:.76,deep:.43}]
                :[{radius:10.20,y:-.33,rows:5,rise:.47,run:.81,deep:.55},
                         {radius:14.90,y:2.53,rows:5,rise:.61,run:.84,deep:.47}];
 const limit=gold?1.325:1.39,sectors=high?16:12;
 const riser0=[],riser1=[],run0=[],railPath=[], stairPaths=[];
 const board=m(gold?0x3c2c22:0x294158,{metalness:.62,roughness:.39,side:T.DoubleSide});
 const stripe=m(gold?0x4c3b32:0x46647d,{roughness:.50,side:T.DoubleSide});
 const crowdM=m(0x48545d,{roughness:.92}), crowdN=m(0x68636a,{roughness:.76}),
   chair=m(gold?0x121a27:0x15253e,{roughness:.81});
 const audience=gold?[0x354d65,0x6a6279,0x4d6374,0x7d685a,0x7c705d,0x8d8984,0x74617c,0x2b313c,0x656e60]
                  :[0x345f89,0x566981,0x5a6f87,0x607a93,0x7a9093,0x7e8183,0x42546d,0x3e5a56,0x8b7b76];
 for(let deck=0;deck<bowls.length;deck++){
  const D=bowls[deck], period=2*limit/sectors;
  for(let j=0;j<D.rows;j++){
   const r=D.radius+j*D.run, y=D.y+j*D.rise;
   for(let s=0;s<sectors;s++){
    const base=-limit+s*period, a0=base+.025, a1=base+period-.025;
    const n=high?5:3;
    for(let i=0;i<n;i++){
     const x=a0+(a1-a0)*i/n,xx=a0+(a1-a0)*(i+1)/n;
     quad(run0,arc(x,r,y),arc(xx,r,y),arc(xx,r+D.deep,y),arc(x,r+D.deep,y));
     quad((j+deck)%2?riser1:riser0,arc(x,r,y-D.rise+.032),arc(xx,r,y-D.rise+.032),arc(xx,r,y),arc(x,r,y));
    }
    const crowdCount=high?(deck?8:9):(deck?4:6);
    for(let k=0;k<crowdCount;k++){
     const t=a0+(a1-a0)*(k+.5)/crowdCount, rr=r+.35+(rnd()-.5)*.21;
     let [x,_o,z]=arc(t,rr,y);
     const dy=(rnd()-.5)*.13, size=.123+rnd()*.097;
     if(rnd()<.55) batch(unit,chair,[x,y+.075,z-.17],[.24,.18,.08],-t);
     if(rnd()<.18)continue;
     batch(peg,crowdM,[x,y+.22+dy,z],[size*1.13,.29+dy,size*.92],-t,(rnd()-.5)*.36,audience[~~(rnd()*audience.length)]);
     batch(headGeo,crowdN,[x,y+.408+dy,z+.009],[size*.78,size*.92,size*.76],rnd()*pi,0,[0x9b785c,0x68505b,0x8f867e,0x50404a,0xb3a08d][~~(rnd()*5)]);
    }
    if(j<D.rows-1){
     const x=base+.008;
     for(let k=0;k<3;k++){
      const [a,_b,c]=arc(x,r+k*D.run/3,y);box(step,a,y+.035+k*D.rise/3,c,.35,.08,.28,-x);
     }
    }
   }
   if(j===0||j===D.rows-1)
    railPath.push(path(-limit,limit,50,a=>arc(a,r-.13,y+.16)));
   if(j===1&&deck===1)
    for(let s=0;s<sectors;s+=2){const z=-limit+(s+.5)*period;const [x,_,zz]=arc(z,r-.42,y);box(insert,x,y+.31,zz,1.4,.37,.09,-z);}
  }
  strip(board,-limit,limit,high?72:44,a=>arc(a,D.radius-.22,D.y+.018),a=>arc(a,D.radius-.19,D.y-.23));
  strip(stripe,-limit,limit,48,a=>arc(a,D.radius-.25,D.y-.01),a=>arc(a,D.radius-.25,D.y-.025));
 }
 mesh(positions(run0),step);mesh(positions(riser0),dark);mesh(positions(riser1),barrier);
 pathsToMesh(railPath,board,.025);
 // Covered service arcade, broad tier gaps, roof fascia and radial bracing.
 const canopy=m(gold?0x1c2837:0x223447,{metalness:.37,roughness:.58,side:T.DoubleSide});
 const soffit=m(gold?0x39424b:0x3a5368,{roughness:.50,side:T.DoubleSide});
 const fascia=m(gold?0x927951:0x64879e,{roughness:.46,metalness:.78,side:T.DoubleSide});
 strip(canopy,-1.47,1.47,high?78:50,a=>arc(a,20.80,6.22+.16*Math.cos(a*2)),a=>arc(a,16.40,5.25+.42*Math.cos(a*1.7)));
 strip(soffit,-1.47,1.47,high?78:50,a=>arc(a,16.36,5.25+.42*Math.cos(a*1.7)),a=>arc(a,19.65,5.81+.22*Math.cos(a*2)));
 strip(fascia,-1.47,1.47,high?74:48,a=>arc(a,16.34,5.15+.42*Math.cos(a*1.7)),a=>arc(a,16.34,5.28+.42*Math.cos(a*1.7)));
 const roofStrut=[]; 
 for(let i=0;i<sectors;i++){
  const a=-limit+(2*limit/sectors)*(i+.5);
  const [x,y,z]=arc(a,16.48,5.19+.44*Math.cos(a*1.7));
  const [x2,y2,z2]=arc(a,20.48,6.15+.16*Math.cos(a*2));
  roofStrut.push([[x,y,z],[x2,y2,z2]]);
  const [xb,_b,zb]=arc(a,14.07,0);
  for(const k of [-.22,.22])box(steel,xb+k,1.31,zb,.07,2.50,.11,-a);
 }
 pathsToMesh(roofStrut,fascia,.047);
 // Automated bank animation is material-based and continuous, not blinking.
 const cGlow=gold?0xffd49b:0x97ceff;
 const emitterV=[],emitterRanges=[],ribbonV=[];
 function band(out,a0,a1,f1,f2,steps=14){
  const u=path(a0,a1,steps,f1),v=path(a0,a1,steps,f2);
  for(let i=0;i<steps;i++)quad(out,u[i],u[i+1],v[i+1],v[i]);
 }
 for(let j=0;j<7;j++){
  const a0=-1.42+j*.406,a1=a0+.348, index=emitterV.length/3, cy=a=>.42*Math.cos(a*1.7);
  band(emitterV,a0,a1,a=>arc(a,16.36,5.21+cy(a)),a=>arc(a,16.36,5.24+cy(a)));
  emitterRanges.push({index,end:emitterV.length/3,type:0,j});
 }
 for(let i=0;i<5;i++){
  const start=-1.24+i*.50,end=start+.458, index=emitterV.length/3;
  const midY=gold?2.54:2.41, r=13.92;
  band(ribbonV,start,end,a=>arc(a,r,midY-.11),a=>arc(a,r,midY+.055));
  band(emitterV,start+.005,end-.005,a=>arc(a,r-.025,midY-.018),a=>arc(a,r-.025,midY+.009));
  emitterRanges.push({index,end:emitterV.length/3,type:1,j:i});
 }
 const emitter=positions(emitterV), values=new Float32Array(emitterV.length);
 const timedBank=emitter.setAttribute('color',new T.BufferAttribute(values,3).setUsage(T.DynamicDrawUsage));
 const colors=timedBank.getAttribute('color');
 mesh(emitter,lightMat(0xffffff,{vertexColors:true,side:T.DoubleSide}));
 mesh(positions(ribbonV),lightMat(gold?0x8e6438:0x2b526f,{side:T.DoubleSide}));
 const emission=new T.Color();
 const warm=lightMat(gold?0xdbc391:0x97c6e8), cool=lightMat(gold?0x789bac:0x9acfff);
 for(let i=0;i<(high?135:68);i++){
  const a=(rnd()-.5)*2.55,deck=Number(rnd()>.45),D=bowls[deck],j=Math.floor(rnd()*D.rows);
  const [x,y,z]=arc(a,D.radius+j*D.run+.48,D.y+j*D.rise+.45+.27*rnd());
  const d=.023+.031*rnd();
  batch(headGeo,i%5?warm:cool,[x,y,z],[d,d,d],0,0);
 }
 const distant=m(gold?0x253034:0x213447,{roughness:.65});
 strip(distant,-1.25,1.25,44,a=>arc(a,7.88,-.36),a=>arc(a,7.88,-.03)).material.side=T.DoubleSide;
 const barrierLite=lightMat(gold?0xbf9a56:0x4b94c6,{side:T.DoubleSide});
 strip(barrierLite,-1.25,1.25,64,a=>arc(a,7.869,-.21),a=>arc(a,7.869,-.197));
 // Light bridge, lamps and bounded volume shafts. The rays come from the physical
 // emitters, steer outward on the lift, and preserve the central silhouette.
 const beamGeo=geo(new T.CylinderGeometry(.045,1,1,high?18:10,1,true));
 const beamV=`varying vec3 vn,view; varying vec2 guv;
 void main(){guv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vn=normalMatrix*normal;view=-p.xyz;gl_Position=projectionMatrix*p;}`;
 const beamF=`uniform vec3 tint;uniform float power;varying vec3 vn,view; varying vec2 guv;
 void main(){
  float side=pow(abs(dot(normalize(vn),normalize(view))),2.1);
  float down=pow(max(0.,guv.y),.46)*smoothstep(.0,.32,guv.y);
  float exitF=1.-smoothstep(.96,1.,guv.y);
  gl_FragColor=vec4(tint,side*down*exitF*power);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
 const beams=[], lens=[];
 const glintCanvas=document.createElement('canvas');glintCanvas.width=glintCanvas.height=64;
 const gc=glintCanvas.getContext('2d'), gg=gc.createRadialGradient(32,32,1,32,32,31);
 for(const [t,a] of [[0,.82],[.08,.61],[.22,.31],[.46,.11],[1,0]])gg.addColorStop(t,`rgba(255,255,255,${a})`);
 gc.fillStyle=gg;gc.fillRect(0,0,64,64);
 const glowMap=new T.CanvasTexture(glintCanvas);maps.add(glowMap);
 const glowMat=own(new T.SpriteMaterial({map:glowMap,color:gold?0xffbe71:0x82c9ff,transparent:true,opacity:.08,blending:T.AdditiveBlending,depthWrite:false,depthTest:true}));
 const sites=gold?[[-7.2,3.54,-8.7],[-5.6,3.65,-9.41],[4.80,3.86,-9.27],[6.94,3.75,-8.62]]
                  :[[-7.80,3.16,-7.55],[-5.50,3.48,-8.78],[5.16,3.59,-9.40],[7.20,3.78,-8.45]];
 const darkTower=m(gold?0x202c36:0x253847,{metalness:.50,roughness:.49});
 const glass=m(gold?0xeed4ab:0xc2eaff,{emissive:gold?0xf9daac:0x78bfff,emissiveIntensity:.75,roughness:.18});
 for(let i=0;i<sites.length;i++){
  const [x,y,z]=sites[i];
  for(const a of [-.24,.24])box(darkTower,x+a,y*.52-.28,z-.14,.065,y+.18,.080);
  for(let j=0;j<7;j++){
   box(darkTower,x,.27+j*y/7.37,z-.14,.55,.038,.080);
   box(darkTower,x,.45+j*y/7.37,z-.14,.036,.65,.063,0,j%2?.54:-.54);
  }
  box(darkTower,x,y,z,.82,.39,.255,-.12);
  for(let j=0;j<5;j++)for(let k=0;k<2;k++)box(glass,x+(j-2)*.138,y+(k-.5)*.124,z+.145,.116,.103,.057);
  const flare=new T.Sprite(gold?own(glowMat.clone()):glowMat);
  flare.position.set(x,y+.005,z+.205);flare.scale.set(.55,.45,1);flare.renderOrder=3;group.add(flare);lens.push(flare);
  if(!high&&i%2===0)continue;
  const mat=own(new T.ShaderMaterial({vertexShader:beamV,fragmentShader:beamF,uniforms:{tint:{value:new T.Color(gold?0xfbe0b6:0x8fcdff)},power:{value:0}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide}));
  const o=mesh(beamGeo,mat), from=new T.Vector3(x,y-.025,z+.18);
  o.renderOrder=2;
  beams.push({o,from,i});
 }
 const bounce=new T.DirectionalLight(gold?0xffe6c6:0xb4dcff,0);
 bounce.position.set(-5.4,4.9,8.85);group.add(bounce);
 const relief=new T.PointLight(gold?0xefa746:0x70b6fb,0,4.6,2);
 relief.position.set(.13,.25,.24);group.add(relief);
 const chase=new T.DirectionalLight(gold?0xffebcc:0xaad7fa,0);
 group.add(chase);
 for(const v of BATCH.values()){
  const a=new T.InstancedMesh(v.g,v.mat,v.mats.length);
  v.mats.forEach((v,i)=>a.setMatrixAt(i,v));
  v.tints.forEach((v,i)=>{if(v!==undefined)a.setColorAt(i,new T.Color(v));});
  a.instanceMatrix.needsUpdate=true;a.computeBoundingSphere();group.add(a);I.add(a);
 }
 const celebration=gold?buildLegendC2({T,group,bowls,limit,arc,high}):null;
 const vec=new T.Vector3(),axis=new T.Vector3(),dst=new T.Vector3(),up=new T.Vector3(0,1,0);
 function update(f={}){
  const t=f.time||0, reduced=f.reduced||f.reducedMotion;
  const morph=f.phase==='upgrade';
  const open=saturate(Number(f.open)||0);
  const lift=gold?beats.open:2.27;
  const beat=gold?beats.fanfare:2.52;
  const arc=morph?ease(.28,1.30,t):reduced?1:ease(lift,lift+.73,t);
  const hush=gold&&!morph&&!reduced?ease(beats.rotor-.015,beats.petals,t)*(1-ease(lift,lift+.31,t)):0;
  const calm=morph?.42+arc*.45:(reduced?.68:.27+.65*arc);
  const cheer=morph?0:(reduced?.23:ease(beat-.07,beat+.28,t)*(1-ease(beat+.63,beat+1.80,t)));
  const lock=gold?ease(.22,.85,t)*(1-ease(1.47,1.83,t)):ease(1.58,1.70,t)*(1-ease(1.85,2.25,t));
  bounce.intensity=(.19+calm*.35+.24*cheer)*(1-.59*hush);
  step.color.set(gold?0x171e2b:0x21364a).multiplyScalar(.38+.45*calm+.28*cheer);
  crowdM.color.set(gold?0x3d414b:0x3f5069).multiplyScalar(.34+.37*calm+.31*cheer);
  crowdN.color.set(gold?0x544353:0x4c5a70).multiplyScalar(.32+.37*calm+.29*cheer);
  barrierLite.color.set(gold?0xe6bf7d:0x67a8d7).multiplyScalar(.31+.62*arc+.10*cheer);
  chase.position.set(gold?-7+12*ease(beats.rotor,beats.petals+.54,t):-5+11*ease(1.45,2.55,t),3.7,5.5);
  chase.intensity=gold?(morph?.17:reduced?.27:.21+.99*ease(beats.rotor,beats.rotor+.27,t)*(1-ease(beats.petals,lift,t))+.81*cheer):(reduced?.27:.22+lock*.95+.46*cheer);
  relief.intensity=(gold?.62:.40)*open+.75*cheer;
  glass.emissiveIntensity=(.33+1.24*arc+.63*cheer)*(1-.55*hush);
  glowMat.opacity=.075+.39*arc+.17*cheer;
  for(const [i,flare] of lens.entries()){
   const pan=gold&&!morph&&!reduced?ease(lift+([.24,.037,.087,.29][i]),lift+([.48,.29,.34,.52][i]),t):arc;
   flare.scale.set(.46+pan*(gold?.69:.56),.33+pan*(gold?.55:.42),1);
   if(gold)flare.material.opacity=morph?.045:(.044+.45*pan+.19*cheer)*(1-.72*hush);
  }
  warm.color.set(gold?0xd4b485:0x8aafcf).multiplyScalar((.48+.48*calm+.20*cheer)*(1-.77*hush));
  cool.color.set(gold?0x789bac:0x9acfff).multiplyScalar((.46+.62*calm)*(1-.71*hush));
  lip.color.set(gold?0xb67c37:0x5b96c2).multiplyScalar(.30+.50*calm+.20*cheer);
  for(const {index,end,type,j} of emitterRanges){
   let v,color;
   if(type===1){
    const t0=(gold?2.98:1.635)+(gold?Math.abs(j-2)*.145:j*.103);
    v=morph?.24*arc:reduced?.31:.11+.46*ease(t0,t0+.24,t)+.25*cheer;
    color=gold?0xeac079:0x78cdff;
   } else{
    const center=(gold?2.97:1.56)+Math.abs(j-3)*(gold?.14:.18);
    v=reduced?.33:morph?.30*arc:.15+.31*ease(center,center+.33,t)+.20*cheer;
    color=cGlow;
   }
   emission.set(color).multiplyScalar(v*(1-.63*hush));
   for(let i=index;i<end;i++)colors.setXYZ(i,emission.r,emission.g,emission.b);
  }
  colors.needsUpdate=true;
  for(const {o,from,i} of beams){
   const fan=gold&&!morph&&!reduced?ease(lift+([.24,.037,.087,.29][i]),lift+([.48,.29,.34,.52][i]),t):arc;
   const towards=i<2?-1:1, start=gold?.16:.23, amount=reduced?.50:fan;
   o.visible=amount>.035||lock>.07;
   const ex=towards*(2.15+1.95*amount)+(i%2?.27:-.23);
   dst.set(ex,-.53,1.1-amount*.27);
   vec.subVectors(from,dst);
   o.position.copy(from).lerp(dst,.5);o.quaternion.setFromUnitVectors(up,axis.copy(vec).normalize());
   o.scale.set(start+amount*(gold?1.37:1.15),vec.length(),start+amount*.82);
   o.material.uniforms.power.value=((gold?.48:.23)*amount+(.12+.026*(i%2))*cheer+.027*lock)*(1-.78*hush)*(gold&&morph?.08:1);
  }
  celebration?.act(t,morph,reduced);
 }
 function dispose(){celebration?.release();group.removeFromParent();for(const i of I)i.dispose();for(const g of G)g.dispose();for(const m of M)m.dispose();for(const x of maps)x.dispose();}
 update();
 return {group,update,dispose,drawGroups:group.children.filter(x=>x.isMesh).length};
}
