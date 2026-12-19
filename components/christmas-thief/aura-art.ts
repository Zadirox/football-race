import {
 BufferAttribute, BufferGeometry, ConeGeometry, DataTexture,
 DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh,
 MeshStandardMaterial, RepeatWrapping, RGBAFormat, SphereGeometry, SRGBColorSpace,
 TubeGeometry, Vector3, CubicBezierCurve3, type Material,
} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const v=(x:number,y:number,z:number)=>new Vector3(x,y,z);
const TAU=Math.PI*2;
const segment=(x:number,y:number,ax:number,ay:number,bx:number,by:number)=>{
 const dx=bx-ax,dy=by-ay,d=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
 return Math.hypot(x-ax-d*dx,y-ay-d*dy);
};
/** Procedural silk paper/stamped foil atlas, authored in source; no reference raster is sampled. */
export function ornamentTexture(kind:'paper'|'foil'){
 const W=kind==='paper'?256:128,a=new Uint8Array(W*W*4);
 for(let iy=0;iy<W;iy++)for(let ix=0;ix<W;ix++){
  const u=(ix+.5)/W,w=(iy+.5)/W;
  const noise=.5+.36*Math.sin(ix*12.23+iy*9.462)*Math.sin(ix*.368+iy*16.75);
  const x=(u*2%1)-.5,y=((w*2+(u>.5?.5:0))%1)-.5,r=Math.hypot(x,y);
  const a0=(Math.atan2(y,x)+TAU/12+TAU)%(TAU/6)-TAU/12;
  const tx=r*Math.cos(a0),ty=Math.abs(r*Math.sin(a0));
  const branch=Math.min(segment(tx,ty,.035,0,.252,0),segment(tx,ty,.11,0,.09,.062),segment(tx,ty,.18,0,.143,.073),segment(tx,ty,.226,0,.19,.055));
  const flake=Math.max(0,Math.min(1,(.015-branch)/.014))*.83+Math.max(0,1-Math.abs(r-.29)/.006)*.29;
  const spark=Math.max(0,1-Math.hypot(Math.abs(x)-.35,Math.abs(y)-.34)/.022);
  const ail=.5+.5*Math.cos(Math.abs(u-.5)*60+Math.sin(w*TAU*8)*3.9);
  const border=Math.max(0,1-Math.min(Math.abs(u-.085),Math.abs(u-.915))/.035);
  const o=(iy*W+ix)*4;
  if(kind==='foil'){
   const emboss=ail*ail*.39+border*.33;
   a[o]=211+emboss*31+noise*5;a[o+1]=160+emboss*77+noise*14;a[o+2]=72+emboss*102+noise*10;
  }else{
   const foil=Math.max(flake,spark*.94);
   const fabric=104+noise*34+4*Math.sin(ix*.51)*Math.cos(iy*.43);
   a[o]=Math.min(255,fabric+146*foil);a[o+1]=Math.min(255,fabric+106*foil);a[o+2]=Math.min(255,fabric+27*foil);
  }
  a[o+3]=255;
 }
 const tex=new DataTexture(a,W,W,RGBAFormat);tex.name='ChristmasThief.'+kind+'.handmade textile';
 tex.colorSpace=SRGBColorSpace;tex.needsUpdate=true;tex.wrapS=RepeatWrapping;tex.wrapT=RepeatWrapping;
 tex.magFilter=LinearFilter;tex.minFilter=LinearMipmapLinearFilter;tex.generateMipmaps=true;
 return tex;
}
function noIndex(g:BufferGeometry){
 if(!g.index)return g;
 const out=g.toNonIndexed();g.dispose();return out;
}
function joined(parts:BufferGeometry[],name:string){
 const inputs=parts.map(noIndex);
 const result=mergeGeometries(inputs);
 for(const p of inputs)p.dispose();
 if(!result)throw new Error('Could not construct '+name);
 result.name=name;result.computeBoundingSphere();return result;
}
const block=(w:number,h:number,l:number,x=0,y=0,z=0,detail=false,r=.016)=>
 new RoundedBoxGeometry(w,h,l,detail?2:1,r).translate(x,y,z);
const puff=(x:number,y:number,z:number,sx:number,sy:number,sz:number)=>new SphereGeometry(1,8,6).scale(sx,sy,sz).translate(x,y,z);
function trimLoop(dir:number,depth=.001){
 const s=dir;const center=new CubicBezierCurve3(v(.02*s,.744,.0),v(.46*s,1.14,-.024),v(.42*s,.833,-.090),v(.02*s,.755,.005));
 const pts:number[]=[],uv:number[]=[],tri:number[]=[];
 for(let i=0;i<=22;i++){
  const t=i/22,p=center.getPoint(t),d=center.getTangent(t);
  const w=(.029+.137*Math.sin(Math.PI*t)**.66)/2,z=v(0,0,1).multiplyScalar(w);
  z.y=.39*Math.sin(t*Math.PI)*(s*.68);z.y*=w;
  const shift=v(-d.y,d.x,0).multiplyScalar(Math.sin(Math.PI*t)*depth);
  for(const a of [-1,1]){pts.push(p.x+shift.x,p.y+shift.y+a*z.y,p.z+a*z.z);uv.push(t,(a+1)*.5)}
  if(i<22){const j=i*2;tri.push(j,j+2,j+1,j+1,j+2,j+3)}
 }
 const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(pts),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));g.setIndex(tri);g.computeVertexNormals();return g;
}
export function giftGeometries(detail:'map'|'close'){
 const close=detail==='close',d=close?.013:.018;
 const shell=[block(.86,.053,.86,0,.035,0,close),
  block(.86,.57,.055,0,.33,.406,close),block(.86,.57,.055,0,.33,-.406,close),
  block(.055,.57,.755,.401,.33,0,close),block(.055,.57,.755,-.401,.33,0,close)];
 const ties=[block(.147,.58,.020,0,.328,.437,close,d*.65),block(.147,.58,.02,0,.328,-.437,close,d*.65),
  block(.02,.58,.147,.431,.328,0,close,d*.65),block(.02,.58,.147,-.431,.328,0,close,d*.65)];
 const lid=[block(.916,.119,.916,0,.66,0,close,.024)];
 const gild=[block(.163,.029,.934,0,.728,0,close,d),block(.934,.029,.163,0,.729,0,close,d),trimLoop(-1),trimLoop(1),
  puff(0,.773,.002,.10,.045,.066),
  block(.151,.123,.022,0,.666,.462,close,.008),block(.151,.123,.022,0,.666,-.462,close,.008),
  block(.022,.123,.151,.462,.666,0,close,.008),block(.022,.123,.151,-.462,.666,0,close,.008)];
 const snow=[];
 for(let i=0;i<(close?14:6);i++){
  const t=i/(close?14:6);
  const xs=(t-.43)*.72;
  if(Math.abs(xs)<.10)continue;
  snow.push(puff(xs,.730,-.375+.050*Math.sin(i*2.7),.061+.027*Math.sin(i),.013+.015*(.5+.5*Math.cos(i*2.6)),.068));
 }
 return {body:joined(shell,'Faceted hollow boxes'),ribbon:joined(ties,'Box ribbons'),lid:joined(lid,'Fitted, hinged lid'),
  bow:joined(gild,'Hand-built silk bows'),snow:joined(snow,'Small drift along lid')};
}
export function giftMaterials(){
 const paper=ornamentTexture('paper'),foil=ornamentTexture('foil');
 const body=new MeshStandardMaterial({color:'#fff9f0',map:paper,metalness:.17,roughness:.37,emissive:'#2b2416',emissiveIntensity:.12});
 body.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   #ifdef USE_MAP
    float giftFoil=smoothstep(.04,.375,sampledDiffuseColor.r-sampledDiffuseColor.b);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.33,.079)*(.76+sampledDiffuseColor.r*.24),giftFoil*.92);
   #endif
  `);
 };
 body.customProgramCacheKey=()=> 'holiday-gift-foil-v1';
 const ribbon=new MeshStandardMaterial({color:'#fff0af',map:foil,metalness:.69,roughness:.29,emissive:'#dc8018',emissiveIntensity:.29,side:DoubleSide});
 const snow=new MeshStandardMaterial({color:'#deebec',roughness:.81,emissive:'#577a9b',emissiveIntensity:.15});
 return {body,ribbon,snow,textures:[paper,foil]};
}
const kits=new Map<'map'|'close',{users:number,g:ReturnType<typeof giftGeometries>,m:ReturnType<typeof giftMaterials>}>();
export function leaseGiftKit(detail:'map'|'close'){
 let entry=kits.get(detail);
 if(!entry){entry={users:0,g:giftGeometries(detail),m:giftMaterials()};kits.set(detail,entry);}
 entry.users++;
 let released=false;
 const shared=entry;
 return {mesh:shared.g,material:shared.m,dispose(){
  if(released)return;released=true;
  if(--shared.users>0)return;
  Object.values(shared.g).forEach(g=>g.dispose());
  shared.m.body.dispose();shared.m.ribbon.dispose();shared.m.snow.dispose();
  shared.m.textures.forEach(t=>t.dispose());kits.delete(detail);
 }};
}
export function makeHeroGift(){
 const pieces=giftGeometries('close'), mats=giftMaterials(), group=new Group(), hinged=new Group();
 const shell=new Group(),lid=new Group();
 group.name='ChristmasThief.HeroGift';hinged.name='ChristmasThief.LidHinge';
 mats.body.color.set('#aa1023');mats.body.emissive.set('#6e0417');
 shell.add(new Mesh(pieces.body,mats.body),new Mesh(pieces.ribbon,mats.ribbon));
 lid.add(new Mesh(pieces.lid,mats.body),new Mesh(pieces.bow,mats.ribbon),new Mesh(pieces.snow,mats.snow));
 lid.position.set(0,-.64,.455);hinged.position.set(0,.64,-.455);hinged.add(lid);group.add(shell,hinged);
 return {group,hinged,dispose(){
  Object.values(pieces).forEach(g=>g.dispose());mats.body.dispose();mats.ribbon.dispose();mats.snow.dispose();
  mats.textures.forEach(t=>t.dispose());group.clear();
 }};
}
/** Sharply tessellated sapphire ice with alternating bright edge facets. */
export function iceGeometry(){
 const p:number[]=[];const m=5;
 const ring=(i:number,y:number,rx:number,rz:number,t=0)=>v(Math.sin(TAU*(i/m)+t)*rx,y,Math.cos(TAU*(i/m)+t)*rz);
 const a=Array.from({length:m},(_,i)=>ring(i,.24,.125,.095,.15));
 const b=Array.from({length:m},(_,i)=>ring(i,.49,.108,.075,-.11));
 const lower=v(-.037,-.37,.014),tip=v(.045,.76,-.029);
 const tri=(a:Vector3,b:Vector3,c:Vector3)=>[a,b,c].forEach(q=>p.push(q.x,q.y,q.z));
 for(let i=0;i<m;i++){const j=(i+1)%m;
  tri(lower,a[i]!,a[j]!);tri(a[i]!,b[i]!,b[j]!);tri(a[i]!,b[j]!,a[j]!);tri(b[i]!,tip,b[j]!);}
 const geo=new BufferGeometry();geo.setAttribute('position',new BufferAttribute(new Float32Array(p),3));geo.computeVertexNormals();return geo;
}
/** Stylized cameo, made for a half-second peek, no image plane. */
export function peekSculpture(){
 const main=new Group();main.name='ChristmasThief.NosyGiftCameo';
 const material=(color:string,roughness=.53,emissive=color,emissiveIntensity=.20)=>new MeshStandardMaterial({color,roughness,emissive,emissiveIntensity});
 const green=material('#80a929',.72,'#4a7b13',.33),chartreuse=material('#a0b340',.75),
  dark=material('#213819',.8),yellow=material('#f9c856',.34,'#c9982d',.5),red=material('#a31c26',.68),white=material('#ebf0ce',.9);
 const parts=new Map<Material,BufferGeometry[]>();
 const add=(m:Material,g:BufferGeometry)=>{const a=parts.get(m)??[];a.push(g);parts.set(m,a)};
 add(green,puff(0,.108,0,.180,.21,.128));add(green,puff(0,.018,.024,.195,.133,.119));
 add(green,puff(-.187,.135,-.001,.040,.066,.029).rotateZ(.06));add(green,puff(.187,.135,-.001,.040,.066,.029).rotateZ(-.06));
 add(chartreuse,puff(0,.108,.133,.052,.04,.039));
 for(const side of [-1,1]){
  const tilt=.39*side;
  add(dark,puff(0,0,0,.076,.026,.023).rotateZ(tilt).translate(side*.076,.168,.104));
  add(yellow,puff(0,0,0,.065,.016,.028).rotateZ(tilt).translate(side*.073,.162,.113));
  add(dark,puff(side*.071,.160,.140,.014,.017,.007));
  add(green,puff(0,0,0,.072,.020,.030).rotateZ(tilt).translate(side*.083,.189,.112));
  add(chartreuse,puff(side*.124,.047,.104,.051,.035,.031));
 }
 add(dark,new TubeGeometry(new CubicBezierCurve3(v(-.117,.05,.132),v(-.072,-.033,.162),v(.063,-.029,.164),v(.115,.054,.134)),14,.007,4,false));
 add(white,puff(-.017,.257,-.002,.177,.040,.108).rotateZ(-.14));
 add(red,new ConeGeometry(.137,.248,14,2).scale(1,1,.75).rotateZ(-.47).translate(.064,.375,-.012));
 add(white,puff(.129,.492,.008,.040,.042,.044));
 // Two green curled fur tufts visible next to the hat.
 for(const i of [0,1])add(chartreuse,new ConeGeometry(.032-.006*i,.086+i*.026,6).rotateZ(.47+i*.26).translate(-.14-i*.029,.246+i*.042,.022));
 for(const [m,g] of parts) main.add(new Mesh(joined(g,'Cameo'),m));
 return {object:main,dispose(){for(const x of main.children as Mesh[]){x.geometry.dispose();(x.material as Material).dispose();}main.clear();}};
}
