import {buildStadiumC1} from './stadium-c1.js';
import {buildSantaC1} from './santa-set-c1.js';
import {buildRoomsC1} from './rooms-c1.js';
/** Original scenic geometry, textures and lighting for the portable Phase C module. */
const PALETTE = {
 professional:[0x101c22,0x263936,0xffddb4,0x86bdcd,0x427d60],
 master:[0x091427,0x1e2d40,0xb7dfff,0x699ef7,0x447dda],
 elite:[0x0d1523,0x23252c,0xe5e8ff,0xaa74ef,0x643a9c],
 legend:[0x101827,0x24242c,0xffdfad,0xd6acff,0xb27939],
 santa:[0x161b22,0x251c1c,0xffcc98,0x9bd5ff,0xb56a37]
};
const clamp = (x)=>Math.min(1,Math.max(0,x));
export function createSet({T,tier,renderer,scene,quality='high'}){
 const q=quality!=='low', p=PALETTE[tier]||PALETTE.professional;
 const root=new T.Group(); root.name='Scenic set: '+tier; scene.add(root);
 const M=new Set(),G=new Set(),X=new Set(), b=new Map(), dummy=new T.Object3D();
 const old={environment:scene.environment,environmentIntensity:scene.environmentIntensity,background:scene.background,fog:scene.fog};
 scene.background=new T.Color(p[0]);scene.fog=new T.FogExp2(p[0],tier==='master'||tier==='legend'?.031:.053);
 let seed=87359; const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function tex(size,paint){const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);const t=new T.CanvasTexture(c);X.add(t);return t;}
 function material(o={}){const m=new T.MeshStandardMaterial(o);M.add(m);return m;}
 function basic(o={}){const m=new T.MeshBasicMaterial(o);M.add(m);return m;}
 function geo(g){G.add(g);return g;}
 const shapes={box:geo(new T.BoxGeometry()), peg:geo(new T.CylinderGeometry(.5,.5,1,8)), oct:geo(new T.CylinderGeometry(.46,.5,1,8)), cone:geo(new T.ConeGeometry(.5,1,9)),gem:geo(new T.DodecahedronGeometry(.55,0)),orb:geo(new T.IcosahedronGeometry(.5,1))};
 const dark=material({color:p[1],metalness:.18,roughness:.72}), charcoal=material({color:0x101418,metalness:.27,roughness:.61});
 const framework=material({color:tier==='santa'?0x433330:0x65707a,metalness:.68,roughness:.45});
 const trim=material({color:tier==='legend'||tier==='santa'?0x9a6f42:0x677780,metalness:.77,roughness:.35});
 function lit(color,n=.7){return material({color,emissive:color,emissiveIntensity:n});}
 const ice=lit(p[3],.65), hot=lit(p[2],.54), vivid=lit(p[4],.65);
 function add(m,g,x,y,z,sx,sy,sz,ry=0,rz=0){
  const key=g+'-'+m.id; let o=b.get(key);if(!o)b.set(key,o={g,m,list:[]}); 
  dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(0,ry,rz);dummy.updateMatrix();o.list.push(dummy.matrix.clone());
 }
 const box=(m,...a)=>add(m,'box',...a);
 const peak=(m,...a)=>add(m,'cone',...a);
 const round=(m,...a)=>add(m,'peg',...a);
 const clockLights=[];
 const light=(c,n,x,y,z)=>{const a=new T.DirectionalLight(c,n);a.position.set(x,y,z);root.add(a);return a;};
 root.add(new T.HemisphereLight(p[2],p[0],.67));
 light(p[2],tier==='master'?2.15:2.45,-4,6,6);
 light(p[3],tier==='elite'?1.65:1.04,5,4,-3);
 light(tier==='professional'?0xffd0a6:0xf1edff,tier==='elite'?.92:.70,2.4,2.1,6);
 const gl=new T.PointLight(p[4],0,6,2);gl.position.set(0,.82,.22);root.add(gl);
 let pm=null;
 if(renderer?.isWebGLRenderer){
  const room=new T.Scene();room.background=new T.Color(p[1]).multiplyScalar(.78);
  const a=new T.PlaneGeometry(1,1), panes=[
  [[-4,5,5],[5,4],[4.3,3.8,3.3]],
  [[4,3,3],[2.5,4.2],[1.55,2.1,3.4]],
  [[0,5,-4],[4.5,1.3],[2.8,2.45,3.25]],
  [[-3,.9,4],[.65,2],[.98,.83,.68]]];
  for(const [pos,s,c] of panes){const m=new T.Mesh(a,new T.MeshBasicMaterial({color:new T.Color().setRGB(...c),side:T.DoubleSide}));m.position.set(...pos);m.scale.set(...s,1);m.lookAt(0,0,0);room.add(m);}
  const gen=new T.PMREMGenerator(renderer);
  try {pm=gen.fromScene(room,.09,.1,32,{size:q?128:64});scene.environment=pm.texture;scene.environmentIntensity=tier==='master'?.74:.81;}
  finally {gen.dispose();a.dispose();room.children.forEach(o=>o.material.dispose());}
 }
 const surface = (wood) => {
  const t=tex(q?512:256,(ctx,s)=>{
   const px=ctx.createImageData(s,s), base=wood?[91,63,45]:[72,75,78];
   for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const n=(x+y*s)*4, grain=wood? Math.sin(y*.34+Math.sin(x*.022+y*.014)*3)*5+Math.cos(y*1.73+.26*Math.cos(x*.055))*4-((y%(s>>2))<2?25:0) : Math.sin((x+y)*.09)*3+Math.sin(y*.041-x*.068)*4;
    for(let i=0;i<3;i++)px.data[n+i]=base[i]+grain+13*(rnd()-.5);px.data[n+3]=255;
   }ctx.putImageData(px,0,0);
  });
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(5,5);t.colorSpace=T.SRGBColorSpace;t.anisotropy=q?4:1;return t;
 };
 const floor=material({map:surface(tier==='professional'||tier==='santa'),color:tier==='elite'?0x888198:0xb1b1b1,roughness:tier==='legend'?.39:.67,metalness:tier==='legend'?.29:.11});
 const stage=material({color:tier==='professional'?0x7d5d42:tier==='santa'?0x92684c:p[1],map:surface(tier==='professional'||tier==='santa'),roughness:.48,metalness:.10});
 function plane(m,w,h,x,y,z,rot=0){const a=new T.Mesh(geo(new T.PlaneGeometry(w,h)),m);a.position.set(x,y,z);a.rotation.x=rot;root.add(a);return a;}
 const stadiumTier=tier==='master'||tier==='legend';
 if(!stadiumTier)plane(floor,45,38,0,-.52,-6,-Math.PI/2);
 // Sub-sets own the stage plan; non-stadium sets use the shared contact rig.
 if(tier==='professional'){
  box(stage,0,-.137,0,5.75,.238,3.54);
  for(const x of [-2.26,2.26])box(charcoal,x,-.32,0,.2,.39,2.76);
  for(const z of [-1.52,1.52])box(trim,0,-.20,z,5.68,.016,.03);
 } else if(tier==='santa'){
  box(stage,0,-.10,0,5.68,.164,3.6);
  box(trim,0,-.16,1.74,5.55,.03,.046);
 } else if(tier==='elite'){
  add(stage,'oct',0,-.145,0,5.90,.254,3.75,Math.PI/8);
  add(trim,'oct',0,-.264,0,5.98,.040,3.80,Math.PI/8);
  add(charcoal,'oct',0,-.33,0,6.45,.14,4.03,Math.PI/8);
 }
 const shade=tex(128,(c,s)=>{const r=c.createRadialGradient(s/2,s/2,4,s/2,s/2,s/2);for(const [k,a] of [[0,.94],[.30,.84],[.65,.43],[.91,.10],[1,0]])r.addColorStop(k,'rgba(9,8,12,'+a+')');c.fillStyle=r;c.fillRect(0,0,s,s);});
 const contact=plane(basic({map:shade,transparent:true,opacity:.88,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),4.17,3.08,0,-.011,.03,-Math.PI/2);contact.renderOrder=1;
 const k={T,tier,root,scene,q,quality,M,G,X,rnd,material,basic,geo,tex,box,add,lit,plane,surface,light,trim,dark,charcoal,framework,stage,floor,contact,ice,hot,vivid};
 const world=stadiumTier?buildStadiumC1(k):tier==='santa'?buildSantaC1(k):buildRoomsC1(k);
 for(const v of b.values()){
  const m=new T.InstancedMesh(shapes[v.g],v.m,v.list.length);
  v.list.forEach((v,i)=>m.setMatrixAt(i,v));
  m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();root.add(m);
 }
 function update(f={}){
  const o=clamp(Number(f.open)||0), punch=Math.sin(Math.PI*clamp(o*1.35));
  gl.intensity=f.interiorControlled?0:(tier==='legend'?1.75:tier==='santa'?1.22:1.55)*o+.65*punch;
  world?.update?.(f);
 }
 function dispose(){
  root.removeFromParent();world?.dispose?.();for(const child of root.children)if(child.isInstancedMesh)child.dispose();for(const m of M)m.dispose();for(const t of X)t.dispose();for(const g of G)g.dispose();pm?.dispose();
  scene.environment=old.environment;scene.environmentIntensity=old.environmentIntensity;scene.background=old.background;scene.fog=old.fog;
 }
 return {update,dispose,group:root,drawGroups:root.children.filter(x=>x.isMesh).length};
}
