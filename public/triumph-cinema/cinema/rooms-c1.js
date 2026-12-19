/** Phase C.1 original scenic sets: eastern players' tunnel and volcanic vault.
 * No GLB, photo backgrounds, related catalog assets or third-party marks. */
const sat=x=>Math.min(1,Math.max(0,x));
const ramp=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u);};
const mix=(a,b,m)=>a+(b-a)*m;

function mesh(k,g,m,x=0,y=0,z=0){
 const o=new k.T.Mesh(k.geo(g),m);o.position.set(x,y,z);k.root.add(o);return o;
}
function point(T,root,c,p,d=7){
 const l=new T.PointLight(c,0,d,2);l.position.set(...p);root.add(l);return l;
}
function pro(k){
 const {T,box,add,root,quality,tier,material,basic,lit,geo,surface,tex}=k;
 const warm=material({color:0x684626,map:surface(true),roughness:.63});
 const woodEdge=material({color:0x996c49,map:surface(true),roughness:.64});
 const g1=material({color:0x243b39,roughness:.64,metalness:.40});
 const plates=material({color:0x35534f,roughness:.54,metalness:.51});
 const border=material({color:0x61716d,roughness:.39,metalness:.50});
 const dark=material({color:0x181e21,roughness:.80,metalness:.18});
 const wall=material({color:0x3e4943,roughness:.92,metalness:.02});
 const brick=material({color:0x353c3a,roughness:.8,metalness:.07});
 const boot=material({color:0x121923,roughness:.49,metalness:.02});
 const sole=material({color:0x798273,roughness:.57,metalness:.12});
 const cream=material({color:0xc2b890,roughness:.91});
 const canvas=material({color:0x733e21,roughness:.87});
 const cueLit=lit(0xffcc89,.58);
 const deepIce=lit(0x87b2a1,.54);
 const kick=lit(0xbfebfd,.53);
 const nearField=lit(0x978e4d,.13);
 const litWear=lit(0xabc4a8,.24);
 const jersey1=cloth("#d4c4a0","#2c5757"),jersey2=cloth("#316357","#b5a278"),jersey3=cloth("#9a5d44","#4b352d");
 const hallX=-3.52, wallZ=-5.45;
 // A wall broken by a real passage with its own floor, walls, cap and turnout.
 box(wall,4.35,2.19,wallZ,13.4,5.6,.33);
 box(wall,-8.80,2.19,wallZ,6.7,5.6,.33);
 box(dark,hallX,4.20,wallZ,3.98,1.15,.42);
 box(brick,4.38,.29,wallZ+.22,13.4,1.08,.12);
 box(brick,-8.80,.29,wallZ+.22,6.7,1.08,.12);
 const corridorX=z=>hallX+(z-wallZ)*.39;
 const endX=corridorX(-11.49), yaw=Math.atan(.39);
 box(brick,corridorX(-8.2),-.555,-8.2,3.12,.11,6.11,yaw);
 box(wall,corridorX(-8.25)-1.6,1.14,-8.25,.25,3.95,6.39,yaw);
 box(wall,corridorX(-8.25)+1.6,1.14,-8.25,.25,3.95,6.39,yaw);
 box(dark,corridorX(-8.24),3.12,-8.24,3.15,.19,6.39,yaw);
 for(const depth of [0,1.22,2.61,4.10]){
  const z=wallZ+.24-depth,x=corridorX(z),a=depth?yaw:0;
  for(const s of [-1,1]){
   box(dark,x+s*1.52,1.25,z,.285,3.66,.33,a);
   box(border,x+s*1.39,1.25,z+.15,.032,3.62,.038,a);
  }
  box(dark,x,3.06,z,3.16,.22,.40,a);
  box(depth===0?deepIce:cueLit,x,2.93,z,1.92,.025,.048,a);
  box(cueLit,x,2.96,z-.31,2.42,.03,.067,a);
 }
 // Final field beyond the player tunnel. Several rows of fixtures and a
 // sliver of fluorescent touch-line lie behind the framing portal.
 box(nearField,endX,-.488,-11.15,3.01,.026,1.92,yaw);
 box(kick,endX,-.472,-10.65,2.5,.015,.035,yaw);
 box(dark,endX,1.41,-11.65,3.14,3.90,.23,yaw);
 // A deep, warm guide panel is physically behind the doorway. Narrow ribs
 // keep it from forming a flat glowing rectangle.
 box(deepIce,endX,1.01,-11.52,2.43,.040,.035,yaw);
 for(let i=0;i<12;i++){
  const first=i<6, x=endX+(i%6-2.5)*.49;
  box(i%2?kick:cueLit,x,1.71+(first?0:.35),-11.49-(x-endX)*.12,.234,.032,.030,yaw);
 }
 for(const s of [-1,1])box(cueLit,endX+s*1.19,.67,-11.44,.038,2.16,.028,yaw);
 for(let j=0;j<6;j++){
  const z=-10.55+j*.815,x=corridorX(z);
  for(const s of [-1,1])box(s===-1?border:brick,x+s*1.29,-.48,z,.054,.03,.62,yaw);
 }
 // Two broken banks of wardrobe units. The break is a kit-sorting shelf,
 // rather than eight opaque identical doors.
 for(const x of [-7.36,-6.18,-.97,.25,1.48,2.71,4.00,5.26,6.49]){
  const isOpen=x===.25||x===2.71||x===-6.18;
  box(dark,x,1.60,wallZ+.08,1.15,3.59,.63);
  box(g1,x,1.55,wallZ+.43,1.075,3.36,.095);
  for(const s of [-1,1])box(border,x+s*.54,1.58,wallZ+.50,.028,3.32,.08);
  box(border,x,3.22,wallZ+.51,1.09,.036,.10);
  box(warm,x,.54,wallZ+.49,1.10,.075,.36);
  box(g1,x,3.06,wallZ+.541,1.01,.20,.035);
  box(border,x-.28,3.07,wallZ+.57,.16,.047,.015);
  if(isOpen){
   box(dark,x,1.79,wallZ+.50,1.031,2.36,.045);
   box(warm,x,2.76,wallZ+.64,1.02,.092,.35);
   box(warm,x,.84,wallZ+.62,1.01,.062,.28);
   box(litWear,x,2.556,wallZ+.65,.56,.026,.067);
   for(const s of [-1,1])box(border,x+s*.43,2.6,wallZ+.60,.09,.19,.075);
   const shift=x===.25?0.03:-.06;
   box(cream,x+.27,.915,wallZ+.72,.26,.12,.19,.018);
   box(canvas,x+.20,1.024,wallZ+.71,.34,.075,.14,0,.06);
   jacket(k,x+shift,2.43,wallZ+.67,x===.25?jersey1:x===-6.18?jersey2:jersey3);
  }else{
   box(plates,x,1.72,wallZ+.535,.99,2.62,.045);
   box(g1,x,1.74,wallZ+.566,.86,2.39,.022);
   for(const y of [2.67,2.59,2.51,2.42,.98,.90])box(dark,x,y,wallZ+.59,.39,.022,.021);
   box(border,x+.35,1.73,wallZ+.601,.064,.30,.04);
   box(dark,x+.35,1.65,wallZ+.627,.021,.022,.016);
   box(border,x,2.968,wallZ+.58,.19,.053,.02);
  }
 }
 // Slatted wooden changing bench with full kit objects and softer depth cues.
 const benchZ=wallZ+.94;
 for(const x of [.1,2.9,5.3,-7.0]){
  for(let i=0;i<4;i++)box(i%2?warm:woodEdge,x,.57,benchZ+.114*i,2.6,.099,.098);
  for(const o of [-1.17,1.17])box(dark,x+o,.03,benchZ+.17,.075,1.0,.38);
 }
 for(const v of [[.63,.65,benchZ+.13,1],[.85,.65,benchZ+.21,-1],[4.17,.65,benchZ+.27,1],[4.38,.65,benchZ+.15,-1]]){
  const [x,y,z,s]=v;
  box(sole,x,y,z,.174,.031,.41,s*.17);
  add(boot,'orb',x,y+.067,z-.035,.167,.122,.37,s*.17);
  box(border,x,y+.124,z-.059,.080,.016,.045,s*.17);
  for(let j=0;j<3;j++)box(sole,x,y+.123-j*.022,z+(.094+j*.056),.101-j*.006,.008,.013,s*.17);
 }
 for(const [x,z,r] of [[-7.43,benchZ+.19,.18],[2.28,benchZ+.15,.22],[5.41,benchZ+.19,.20]]){
   add(canvas,'orb',x,.80,z,r*3.1,r*1.55,r*1.8);
   box(boot,x,.79,z+r*.88,r*2.7,.046,.017);
   for(const s of [-1,1])box(dark,x+s*r,.82,z+r*.9,.024,.20,.021);
 }
 for(const x of [1.71,3.65,5.65]){
   add(dark,'peg',x,.799,benchZ+.23,.104,.34,.104);
   add(sole,'peg',x,.942,benchZ+.23,.095,.044,.095);
 }
 // Transom rail and suspended local fixtures build a ceiling layer.
 box(dark,2.33,4.01,wallZ+.40,10.75,.28,.35);
 for(const x of [-7,-.55,1.73,3.77,5.57]){
   box(dark,x,3.91,wallZ+1.00,1.38,.14,.53);
   box(deepIce,x,3.819,wallZ+1.00,1.07,.027,.29);
   box(border,x,4.08,wallZ+.80,.047,.33,.041);
 }
 const wl=point(T,root,0xffd5a5,[-2.25,2.27,-1.7],8.0);
 const peek=point(T,root,0xbdffdf,[2.8,1.8,-1.8],7.0);
 const tunnel=point(T,root,0xffcb88,[corridorX(-8.62),2.02,-8.62],8.3);
 const front=point(T,root,0xffbd83,[1.25,3.12,3.0],9);
 return {
  update(f={}){
   const t=f.time||0, live=f.phase!=='upgrade', meet=live?ramp(1.63,2.11,t):0;
   const carry=meet*(1-.65*ramp(2.40,4.12,t));
   // Proper light first reaches the cold steel corners, then the wood;
   // there is no all-screen tint. Ambient does not oscillate.
   wl.intensity=9+45*carry;
   peek.intensity=2.2+20*meet*(1-.76*ramp(2.62,4.12,t));
   tunnel.intensity=5.8+39*carry;
   front.intensity=13+10*(live?ramp(1.20,1.55,t)*(1-ramp(1.57,1.96,t)):0);
   cueLit.emissiveIntensity=.68+2.55*carry;
   kick.emissiveIntensity=.70+1.60*carry;
   deepIce.emissiveIntensity=.61-.19*carry;
  }
 };
 function jacket(k,x,y,z,m){
  const points=[[-.10,0],[-.21,-.055],[-.38,-.20],[-.295,-.34],[-.216,-.277],[-.171,-.87],[.171,-.87],[.216,-.277],[.295,-.34],[.38,-.20],[.21,-.055],[.10,0],[.077,-.076],[0,-.11],[-.077,-.076]];
  const sh=new T.Shape();points.forEach(([a,b],i)=>i?sh.lineTo(a,b):sh.moveTo(a,b));sh.closePath();
  const g=new T.ExtrudeGeometry(sh,{steps:1,depth:.016,bevelEnabled:true,bevelThickness:.023,bevelSize:.014,bevelSegments:1});
  const v=g.attributes.position;const src=g.attributes.uv;
  for(let i=0;i<v.count;i++){const X=v.getX(i),Y=v.getY(i);src.setXY(i,(X+.40)/.8,1+Y/.95);v.setZ(i,v.getZ(i)+.016*Math.cos(X*19+Y*4.5)*(1-Y));}
  g.computeVertexNormals();
  const j=mesh(k,g,m,x,y,z);j.rotation.y=x<0?-.15:.12;
 }
 function cloth(a,b){
  const t=tex(128,(ctx,s)=>{
   ctx.fillStyle=a;ctx.fillRect(0,0,s,s);
   ctx.fillStyle=b;
   for(const x of [9,20,99,110])ctx.fillRect(x,0,4,s);
   ctx.globalAlpha=.91;ctx.fillRect(31,59,s-62,3);ctx.fillRect(36,52,s-72,1.8);
   ctx.fillRect(78,39,9,10);
   ctx.globalAlpha=.1;
   for(let i=0;i<s;i+=2){ctx.fillStyle=i%4?'#000':'#fff';ctx.fillRect(0,i,s,1);}
  });t.colorSpace=T.SRGBColorSpace;
  return material({map:t,color:0xbbbbbb,roughness:.95,side:T.DoubleSide});
 }
}
function elite(k){
 const {T,root,material,basic,geo,tex,box,add,lit,quality}=k;
 let seed=83951;
 const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const obsidian=tex(256,(ctx,s)=>{
  const a=ctx.createImageData(s,s);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
   const h=Math.abs(Math.sin(.178*y+.9*Math.sin(x*.038)+.55*Math.cos((x-y)*.058)));
   const v=Math.sin(x*.091+y*.036+1.6*Math.sin(x*.013-y*.089));
   const b=122+26*v+(h<.035?43:-14)+22*(r()-.5);
   const i=(x+y*s)*4;a.data[i]=b+.9;a.data[i+1]=b+5;a.data[i+2]=b+17;a.data[i+3]=255;
  }
  ctx.putImageData(a,0,0);
 });obsidian.colorSpace=T.SRGBColorSpace;obsidian.wrapS=obsidian.wrapT=T.RepeatWrapping;
 const darkStone=material({vertexColors:true,map:obsidian,color:0x878d97,metalness:.22,roughness:.72});
 const stillReflect=material({vertexColors:true,color:0xc1b3d6,metalness:.41,roughness:.40});
 const glassStone=material({vertexColors:true,color:0xa38bcc,metalness:.33,roughness:.27,emissive:0x342052,emissiveIntensity:.39});
 const crystalInset=material({color:0xbba3f3,metalness:.14,roughness:.29,emissive:0x514081,emissiveIntensity:.81});
 const gold=material({color:0x514a44,metalness:.78,roughness:.41});
 const rim=material({color:0x444555,metalness:.75,roughness:.31});
 const seamLight=lit(0x8264bb,.24);
 const wall=(function factory(){
  const p=[],co=[],uv=[], color=new T.Color();
  function triangle(a,b,c,shade,hex,rough){
   color.setHex(hex).multiplyScalar(shade);
   for(const v of [a,b,c]){p.push(...v);co.push(color.r,color.g,color.b);uv.push(v[0]*.15+v[2]*.115,v[1]*.19+v[2]*.07);}
  }
  function crystal(x,y,z,wx,h,wz,sx,sz,kind=0){
   const vc=[],N=kind?6:5+Math.floor(r()*3),levels=kind?[0,.22,.71]:[0,.13,.43,.70,1.0],n=levels.length;
   const palette=kind?[0x50336e,0x765590,0x8364a7,0x5a6485,0xa18ace,0x7d62af]:[0x393e51,0x414953,0x454451,0x435361,0x545568,0x555a64,0x4c494e];
   const phase=r()*6.28;
   for(let j=0;j<n;j++){
    const u=levels[j],sc=(kind?(j===0?.73:j===1?1.0:.94):([1.13,1.0,.73,.86,.55][j]))*(.87+.28*r());
    for(let i=0;i<N;i++){
     const a=phase+i*6.283/N+.15*(r()-.5)+(kind?0:j*.072);
     const ir=sc*(.89+.31*r());
     vc.push([x+u*sx+Math.cos(a)*wx*ir,y+u*h+(r()-.5)*h*(kind?.045:.13),z+u*sz+Math.sin(a)*wz*ir]);
    }
   }
   for(let j=0;j<n-1;j++)for(let i=0;i<N;i++){
    const v=j*N+i, b=j*N+(i+1)%N, a=v+N, c=b+N, sh=.58+.65*r(),hex=palette[(i+j*2)%palette.length];
    triangle(vc[v],vc[a],vc[c],sh,hex);
    triangle(vc[v],vc[c],vc[b],sh*(kind?1.11:.79+.3*r()),hex);
   }
   const peak=[x+sx*(kind?1.13:1.04)+wx*(r()-.5)*(kind?.41:.72),y+h*(kind?1:.99),z+sz*(kind?1.3:1.03)+wz*(r()-.5)*.51];
   for(let i=0;i<N;i++)triangle(peak,vc[n*N-N+(i+1)%N],vc[n*N-N+i],.65+.54*r(),palette[i%palette.length]);
  }
  function patch(mat){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(p,3));
   g.setAttribute('color',new T.Float32BufferAttribute(co,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.computeVertexNormals();mesh(k,g,mat);
  }
  return {crystal,patch};
 })();
 // Far wall leaves a dark passage in the center. A cascade of broad fractured
 // shelves frames it from both sides; no repeated cylinders or uniform wall.
 const backs=[
  [-11.6,-.62,-13,4.7,8.1,2.4,.85,-.22],[-7.8,-.52,-14.5,4.0,6.6,2.7,.67,-.64],[-3.4,-.54,-16.2,3.8,5.3,1.95,-.61,-.58],
  [.45,-.66,-19.2,3.2,5.4,1.6,-.82,-.38],[5.3,-.67,-16.8,4.25,8.3,2.75,.39,.2],[9.6,-.65,-13.1,4.05,9.3,2.12,-.66,-.2],
  [-7.8,-.61,-8.8,2.85,5.7,2.1,1.2,-.53],[-4.7,-.54,-8.2,2.3,3.73,1.74,.56,-.44],[-1.35,-.61,-10.65,1.78,1.17,1.7,-.69,-.43],
  [2.4,-.57,-13,1.61,1.68,1.6,.77,.18],[6.8,-.65,-10.5,3.1,7.5,1.78,-1.59,-.84],[4.32,-.69,-8.26,1.66,4.01,1.2,-.91,-.45],
  [-5.62,-.64,-5.24,2.19,3.47,1.55,-.56,.09],[6.47,-.65,-5.15,2.26,4.17,1.80,.72,-.74],
  [-4.3,-.65,-2.16,1.07,1.15,1.22,-.22,-.18],[4.46,-.65,-1.98,1.25,1.55,.97,.20,-.11],
  [-3.6,-.63,2.01,.70,.74,1.20,-.24,.22],[4.08,-.63,1.81,.80,.81,.99,.32,.11]
 ];
 for(const a of backs)wall.crystal(...a);
 for(let i=0;i<(quality==='low'?20:43);i++){
  const side=i%2?1:-1,z=-4-r()*13,x=side*(2.68+r()*5.4),h=.20+r()*1.05,w=.27+r()*.86;
  wall.crystal(x,-.62,z,w,h,w*.87,(r()-.5)*.45,(r()-.5)*.55);
 }
 wall.patch(darkStone);
 // Scattered stone chips give the floor a geological rather than cast
 // pedestal context. Larger dark slates catch a constrained specular sweep.
 for(let i=0;i<18;i++){
  const sign=i%2?-1:1, x=sign*(3.25+r()*1.75),z=2.7-r()*10.5;
  add(i%4===0?rim:gold,'gem',x,-.48,z,.18+r()*.31,.11+r()*.23,.19+r()*.26,r()*6.2,r()*.31);
 }
 const chips=(function factory(){
  const p=[],co=[];const color=new T.Color();
  function f(a,b,c,col,m){
   color.setHex(col).multiplyScalar(m);for(const v of [a,b,c]){p.push(...v);co.push(color.r,color.g,color.b);}
  }
  function gem(x,y,z,w,h,d,rn,t){
   const N=6,base=[],belt=[];
   for(let i=0;i<N;i++){
    const a=rn+i*6.28/N,len=.84+.25*r();
    base.push([x+Math.cos(a)*w*len*.62,y+(r()-.5)*.06,z+Math.sin(a)*d*len*.62]);
    belt.push([x+Math.cos(a)*w*len+t*.82,y+h*.61+(r()-.5)*h*.11,z+Math.sin(a)*d*len]);
   }
   const tip=[x+t,y+h,z-.13];
   const shade=[0x4b3766,0x6a4892,0xa092d9,0x776297,0x6f63a0,0x5f70a0];
   for(let i=0;i<N;i++){const j=(i+1)%N;f(base[i],belt[i],belt[j],shade[i],.77+r()*.51);f(base[i],belt[j],base[j],shade[i],.55+r()*.41);f(tip,belt[j],belt[i],shade[(i+2)%N],.72+r()*.46);}
  }
  function done(){
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(co,3));g.computeVertexNormals();mesh(k,g,glassStone);
  }
  return {gem,done};
 })();
 const colonies=[
  [-4.7,.66,-4.76,.52,1.18,.38,3,.27],[-5.48,1.04,-6.42,.51,1.42,.48,2,-.38],
  [-6.91,2.03,-9.41,.63,1.87,.57,1.3,.57],[-2.15,-.47,-7.41,.27,.68,.31,3,-.18],
  [4.23,.21,-3.45,.42,1.21,.34,.12,.42],[4.98,2.05,-6.54,.56,1.52,.38,1.62,-.43],[3.22,-.43,-7.83,.33,.79,.30,4.27,.33],
  [7.6,4.56,-8.4,.40,1.32,.37,4.97,-.44],[1.24,.09,-11.27,.42,1.51,.35,5.24,-.26]
 ];
 for(let i=0;i<colonies.length;i++){
  const [x,y,z,wx,h,d,a,t]=colonies[i];chips.gem(...colonies[i]);
  for(let j=0;j<(quality==='low'?2:4);j++){
   const s=(j%2?1:-1),b=.3+.45*r();
   chips.gem(x+s*wx*b,y-.07-r()*.11,z+.11+r()*d,wx*(.15+.42*r()),h*(.2+.49*r()),d*(.22+.35*r()),a+j*.7,t*(1.17+j*.31)+s*.2);
  }
 }
 chips.done();
 // A narrow, discontinuous set of mineral inlays follows the floor strata,
 // never a near-camera laser grid.
 for(let j=0;j<14;j++){
  const s=j%2?1:-1,x=s*(4.28+r()*3.32),z=-2.3-r()*7.8;
  box(j%4===1?seamLight:rim,x,-.499,z,.012,.014,.19+r()*.55,r()*3.2);
 }
 const left=point(T,root,0xa59cdb,[-3.68,1.75,-.91],8.0);
 const right=point(T,root,0x92bccb,[3.2,2.0,-2.45],9.0);
 const depth=point(T,root,0x6279a8,[-1.25,2.80,-6.85],11.0);
 const middle=point(T,root,0xa65aff,[0,1.37,1.1],5.3);
 return {
  update(f={}){
   const t=f.time||0, live=f.phase!=='upgrade', hold=live?(ramp(1.38,1.77,t)*(1-ramp(1.84,2.08,t))):0;
   const suction=live?(ramp(1.82,2.06,t)*(1-ramp(2.15,2.28,t))):0;
   const release=live?ramp(2.18,2.74,t):0;
   const breath=release*(1-.83*ramp(3.1,5.05,t));
   // Neutral blue-grey wall separation first, iris/slot goes violet only
   // at the actual latch. After the pulse it recedes to an amethyst ember.
   left.intensity=18+11*hold+11*breath;
   right.intensity=37+12*hold+13*breath;
   depth.intensity=43+18*breath;
   middle.intensity=1.6+19*suction+14*breath;
   glassStone.emissiveIntensity=.33+1.0*hold+.42*breath;
   seamLight.emissiveIntensity=.24+.57*hold+.35*breath;
  }
 };
}
export function buildRoomsC1(k){
 if(k.tier==='professional')return pro(k);
 if(k.tier==='elite')return elite(k);
 throw new RangeError('rooms-c1 handles Professional and Elite');
}
