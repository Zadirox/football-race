/** Original C.1 seasonal set: physical window, gabled town, and fir in the foreground. */
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export function buildSantaC1(k){
 const {T,root}=k;
 const high=k.q??k.quality!=='low';
 const g=new T.Group();g.name='Santa C.1 · Drawing room over the Winter Capital';root.add(g);
 const ownG=new Set(),ownM=new Set(),ownT=new Set(),bins=new Map(),tmp=new T.Object3D();
 const geom=x=>{ownG.add(x);return x},mat=x=>{ownM.add(x);return x};
 const S={box:geom(new T.BoxGeometry()),orb:geom(new T.IcosahedronGeometry(.5,0)),
          disc:geom(new T.IcosahedronGeometry(.5,1)),rod:geom(new T.CylinderGeometry(.5,.57,1,7)),
          finial:geom(new T.ConeGeometry(.5,1,10))};
 let seed=814194;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function tex(size,paint){
  const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=high?4:1;ownT.add(t);return t;
 }
 const warmGlow=tex(64,(c,s)=>{
  const d=c.createRadialGradient(s/2,s/2,1,s/2,s/2,s/2);d.addColorStop(0,'rgba(255,235,184,1)');
  d.addColorStop(.24,'rgba(252,162,72,.72)');d.addColorStop(.64,'rgba(202,102,31,.18)');d.addColorStop(1,'rgba(101,38,12,0)');
  c.fillStyle=d;c.fillRect(0,0,s,s);
 });
 const walnut=tex(high?512:256,(c,s)=>{
  let d=c.createImageData(s,s);
  const rgb=[120,69,34];
  const hash=(x,y)=>(Math.sin(x*12.23+y*115.23)*43758.55)%1;
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
   const h=2.2*Math.sin(x*.038+4*Math.sin(y*.019))+
         3.5*Math.cos(y*.28+.85*Math.sin(x*.033)+.28*Math.cos(y*.3))+
         3.0*Math.sin(x*.019+y*.09)+3.6*hash(x,y);
   const p=(x+s*y)*4;
   for(let i=0;i<3;i++)d.data[p+i]=rgb[i]+h*(2.33-.56*i);d.data[p+3]=255;
  }
  c.putImageData(d,0,0);
  for(let j=0;j<20;j++){
   let x=rnd()*s,y=rnd()*s,len=10+rnd()*99;c.beginPath();c.moveTo(x,y);
   c.bezierCurveTo(x+len*.34,y-1.6,x+len*.70,y+2,x+len,y+(rnd()-.5)*8);
   c.strokeStyle=j%3?'#1e0f0b22':'#dea17224';c.stroke();
  }
 });
 const cloth=tex(128,(c,s)=>{
  c.fillStyle='#24252b';c.fillRect(0,0,s,s);
  for(let j=0;j<128;j++){c.strokeStyle=j%2?'#303b4235':'#3e252c29';c.beginPath();c.moveTo(j,0);c.lineTo(j,s);c.stroke();}
  for(let j=0;j<128;j++){c.strokeStyle='#60682f13';c.beginPath();c.moveTo(0,j);c.lineTo(s,j);c.stroke();}
 });
 const o=(color,rest={})=>mat(new T.MeshStandardMaterial({color,roughness:.7,...rest}));
 const b=(color,rest={})=>mat(new T.MeshBasicMaterial({color,...rest}));
 function set(m,s,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
  const gg=typeof s==='string'?S[s]:s,key=m.id+'_'+gg.id;
  let d=bins.get(key);if(!d)bins.set(key,d={gg,m,list:[]});
  tmp.position.set(x,y,z);tmp.rotation.set(rx,ry,rz);tmp.scale.set(sx,sy,sz);tmp.updateMatrix();d.list.push(tmp.matrix.clone());
 }
 const box=(m,x,y,z,sx,sy,sz,rz=0)=>set(m,'box',x,y,z,sx,sy,sz,0,0,rz);
 function join(m,shape,a,c,w,d=w){
  const inside=S[shape],key=m.id+'_'+inside.id;let entry=bins.get(key);if(!entry)bins.set(key,entry={gg:inside,m,list:[]});
  const dir=c.clone().sub(a);tmp.position.copy(a).lerp(c,.5);tmp.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize());
  tmp.scale.set(w,dir.length(),d);tmp.updateMatrix();entry.list.push(tmp.matrix.clone());
 }
 const plank=o(0xdfb790,{map:walnut,roughness:.69,metalness:.015,envMapIntensity:.22}),
       edge=o(0x754427,{map:walnut,roughness:.51,metalness:.07}),
       joinery=o(0x4c2b1b,{roughness:.58,metalness:.09}),
       iron=o(0x323d44,{roughness:.35,metalness:.63}),
       bronze=o(0xa46b3a,{roughness:.39,metalness:.55}),
       wall=o(0x857578,{roughness:.98,map:cloth}),
       panel=o(0x66544c,{map:walnut,roughness:.83});
 const wx=.94,wz=-5.32,A=4.46,y0=.23,y1=5.3;
 // The actual tabletop sits immediately below the gift's footprint.
 box(edge,0,-.116,0,5.75,.208,3.8);
 for(let i=0;i<7;i++)box(plank,0,-.0295,(i-3)*.51,5.73,.029,.503);
 box(bronze,0,-.094,1.897,5.64,.013,.028);
 for(const x of [-2.64,2.64]){box(edge,x,-.34,.83,.25,.35,.60);box(edge,x,-.34,-.88,.25,.35,.60);}
 // Outside-facing wall, dark recessed wood lining, authentic crowned lintel and muntins.
 for(const x of [wx-A-3.5,wx+A+3.5])box(wall,x,2.40,wz-.13,7.00,6.7,.45);
 box(wall,wx,5.77,wz-.135,A*2,1.06,.43);
 box(panel,wx,-.31,wz-.07,A*2,1.02,.52);
 box(bronze,wx,y0-.12,wz+.06,A*2,.036,.10);
 box(joinery,wx,y0,wz+.09,A*2+.24,.21,.56);
 box(plank,wx,y0+.11,wz+.13,A*2+.36,.10,.65);
 box(joinery,wx,y1,wz+.05,A*2+.26,.23,.47);
 box(bronze,wx,y1-.16,wz+.29,A*2+.05,.027,.035);
 for(const x of [wx-A,wx+A]){
  for(const [w,z] of [[.28,wz+.04],[.18,wz+.225]])box(joinery,x,(y0+y1)/2,z,w,y1-y0,.23);
  box(plank,x+Math.sign(x-wx)*.165,(y0+y1)/2,wz+.295,.11,y1-y0,.08);
 }
 for(let i=-1;i<=1;i++){
  const x=wx+i*2.15;
  if(i===0)box(joinery,x,(y0+y1)*.5,wz+.09,.15,y1-y0,.17);
  else box(iron,x,(y0+y1)*.5,wz+.014,.049,y1-y0,.074);
 }
 for(const y of [2.78,4.30])box(iron,wx,y,wz+.024,A*2-.25,.052,.075);
 // Small octagonal panel relief on the side walls, deliberately not in the window view.
 for(const side of [-1,1]){
  const cx=wx+side*(A+2.18);
  for(const z of [wz+.16,wz+.20]){
   box(edge,cx,1.31,z,3.54,.097,.084);
   box(edge,cx,3.58,z,3.54,.081,.073);
  }
  for(const off of [-1.76,1.76])box(edge,cx+off,2.44,wz+.23,.070,2.21,.087);
 }
 // Thin reflective glazing catches warm room lights but leaves exterior buildings readable.
 const glass=mat(new T.MeshPhysicalMaterial({color:0x9ec5df,transparent:true,opacity:.055,
  roughness:.24,metalness:.24,side:T.DoubleSide,depthWrite:false,envMapIntensity:1.55}));
 const screen=new T.Mesh(geom(new T.PlaneGeometry(A*2-.22,y1-y0-.2)),glass);
 screen.position.set(wx,(y0+y1)*.5,wz-.01);screen.renderOrder=4;g.add(screen);
 // Source-authored sky. Only a backdrop gradient is planar; the district is solid architecture.
 const skyMat=mat(new T.ShaderMaterial({uniforms:{warm:{value:0}},vertexShader:`
  varying vec2 U; void main(){U=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
  varying vec2 U; uniform float warm;
  void main(){vec3 cold=mix(vec3(.023,.061,.118),vec3(.004,.012,.029),smoothstep(.0,.83,U.y));
   float halo=exp(-24.*dot((U-vec2(.65,.265))*vec2(.81,1.85),(U-vec2(.65,.265))*vec2(.81,1.85)));
   gl_FragColor=vec4(cold+halo*vec3(.064,.030,.009)*warm,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`}));
 const sky=new T.Mesh(geom(new T.PlaneGeometry(90,35)),skyMat);sky.position.set(1,8.5,-39);g.add(sky);
 const exterior=(c,e=.18)=>o(new T.Color(c).multiplyScalar(.26),{roughness:.94,emissive:c,emissiveIntensity:e*.49,fog:false});
 const BELOW=1.13;
 const exteriorBox=(m,x,y,z,...rest)=>box(m,x,y-BELOW,z,...rest);
 const exteriorSet=(m,shape,x,y,z,...rest)=>set(m,shape,x,y-BELOW,z,...rest);
 const roofs=[exterior(0x25394a,.32),exterior(0x3c465e,.33),exterior(0x584041,.25),exterior(0x2a4a52,.3)];
 const houses=[exterior(0x42546c,.25),exterior(0x776265,.23),exterior(0x6a6e78,.23),
               exterior(0x4f6970,.25),exterior(0x544e55,.27),exterior(0x6b5750,.24)];
 const snow=exterior(0xaac6dd,.23),ice=exterior(0x738fae,.26),stone=exterior(0x5d7389,.23),
       wood=exterior(0x352f3f,.23),well=b(0x281e26,{fog:false}),lantern=b(0xf8a950,{fog:false}),
       lampDark=b(0x9b6748,{fog:false}),night=b(0x343e60,{fog:false}),
       street=exterior(0x50687e,.3), gold=exterior(0x9c6238,.32);
 const windowHalos=[];
 const gableVerts=[-.5,0,-.5,.5,0,-.5,0,1,-.5,-.5,0,.5,.5,0,.5,0,1,.5];
 const gableIndices=[0,2,1,3,4,5,0,1,3,1,4,3,0,3,2,2,3,5,1,2,4,2,5,4];
 const gable=geom(new T.BufferGeometry());
 gable.setAttribute('position',new T.Float32BufferAttribute(gableVerts,3));gable.setIndex(gableIndices);gable.computeVertexNormals();
 function outWindow(x,y,z,w,h,ss=0){
  exteriorBox(well,x,y,z,w+.115,h+.125,.054);
  const lit=ss>.22;exteriorBox(lit?(ss>.55?lantern:lampDark):night,x,y,z+.03,w,h,.014);
  exteriorBox(wood,x,y,z+.047,.037,h,.017);
  exteriorBox(wood,x,y+.015,z+.047,w,.030,.017);
  exteriorBox(ice,x,y-.5*h-.028,z+.067,w+.17,.054,.17);
  if(lit&&ss>.63){
   exteriorBox(lampDark,x-w*.26,y+.08*h,z+.046,w*.2,h*.75,.009);
   windowHalos.push([x,y-BELOW,z+.061,w,h]);
  }
 }
 function pitched(x,y,z,w,d,h,facade,top){
  exteriorSet(facade,gable,x,y,z,w,h,d);
  const L=Math.hypot(w/2+.11,h),angle=Math.atan2(h,w/2+.11);
  for(const side of [-1,1]){
   const v=x+side*w*.251,rot=-side*angle;
   exteriorBox(top,v,y+h*.477,z,L+.12,.14,d+.28,rot);
   exteriorBox(snow,v+side*.015,y+h*.477+.088,z,L+.09,.092,d+.20,rot);
   exteriorBox(ice,x+side*(w*.52),y+.008,z+.015,.10,.064,d+.35);
   for(let j=0;j<(high?7:4);j++){
    const u=(j+.75)/(high?7:4);
    exteriorBox(snow,x+side*(w*.24+(u-.5)*.045),y+h*.483+.12,z+(u-.52)*d,L*.93,.016,.026,rot);
   }
  }
  exteriorBox(snow,x,y+h+.051,z,.135,.11,d+.25);
 }
 function town(cfg,j){
  const [x,y,z,w,d,h,floors,style]=cfg;
  const facade=houses[j%houses.length], roof=roofs[(j*3+1)%roofs.length];
  exteriorBox(facade,x,y+h*.5,z,w,h,d);
  exteriorBox(wood,x,y+h-.022,z,w+.14,.12,d+.12);
  exteriorBox(stone,x,y+.14,z,w+.12,.26,d+.10);
  const zf=z+d*.5;
  for(let f=0;f<floors;f++){
   const yy=y+.48+f*(h-.66)/floors;
   if(f)exteriorBox(ice,x,yy-.20,zf+.023,w+.013,.044,.118);
   const N=w>2.32?3:2;
   for(let i=0;i<N;i++){
    const xx=x+w*((i+.6)/(N+.18)-.5);
    outWindow(xx,yy+(f===0?.12:.16),zf+.031,.295+w*.033,.53,rnd());
   }
  }
  const rH=style===2?w*.66:w*.47;
  pitched(x,y+h,z,w,d,rH,facade,roof);
  if(style!==0)outWindow(x,y+h+rH*.30,zf+.038,.272,.34,.3+rnd()*.7);
  const cx=x+w*(j%2?-.25:.26),cy=y+h+rH*.57;
  exteriorBox(wood,cx,cy,z-d*.085,.25,.76,.31);
  exteriorBox(snow,cx,cy+.395,z-d*.085,.36,.076,.40);
  if(style===2){
   for(const side of [-1,1])exteriorBox(ice,x+side*(w*.20),y+h+.27,zf+.03,.075,.49,.11,-side*.37);
   exteriorBox(wood,x,y+h+rH*.58,zf+.036,.055,.78,.08);
  }
  if(j%2)exteriorBox(snow,x,y+.119,zf+.23,w+.68,.21,.55);
 }
 exteriorBox(street,1.8,-1.62,-14,31,.16,28);
 exteriorBox(snow,2,-1.47,-13,28,.066,15.5);
 const skyline=[
   [-10.2,-1.4,-12,2.7,2.1,2.92,3,1],[-6.78,-1.38,-11.8,2.85,2.7,2.4,2,2],
   [-3.67,-1.39,-12.1,2.32,2.3,3.12,3,0],[-1.11,-1.41,-12.9,2.42,2.25,2.39,2,2],
   [1.50,-1.47,-13.1,2.56,2.05,3.25,3,1],[4.13,-1.31,-12.55,2.36,2.05,2.72,3,2],
   [6.91,-1.41,-11.87,2.72,2.60,3.24,3,0],[10.22,-1.46,-12.55,3.0,2.61,2.42,2,2],
   [13.66,-1.42,-12.9,2.57,2.32,3.21,3,1],
   [-8.15,-1.6,-17.4,4.04,3.3,4.16,4,0],[-3.8,-1.58,-18.31,3.62,3.3,4.87,4,1],
   [1.20,-1.60,-18.95,3.49,3.8,4.36,4,2],[8.95,-1.60,-18.05,3.67,3.75,4.84,4,1],
   [13.6,-1.59,-17.92,4.02,3.4,4.09,4,2]
 ];
 skyline.forEach(town);
 // Spired clock-tower and a lower station with dormers make a non-uniform skyline.
 const tx=3.33,tz=-17.4;
 exteriorBox(houses[2],tx,1.89,tz,1.54,6.61,1.62);
 for(const y of [2.10,3.83,4.96]){
  exteriorBox(stone,tx,y,tz,1.7,.11,1.78);exteriorBox(snow,tx,y+.075,tz,1.69,.06,1.75);
 }
 for(let j=0;j<5;j++)outWindow(tx,2.4+j*.48,tz+.84,.32,.32,.58);
 exteriorSet(gold,'disc',tx,4.67,tz+.86,.57,.60,.09);
 exteriorSet(night,'disc',tx,4.67,tz+.909,.46,.48,.06);
 exteriorBox(lantern,tx-.05,4.75,tz+.95,.034,.225,.02,-.35);
 exteriorBox(lantern,tx+.073,4.67,tz+.95,.15,.035,.02,-.5);
 exteriorSet(roofs[3],'finial',tx,5.94,tz,1.89,2.14,1.87,0,Math.PI/8);
 exteriorSet(ice,'finial',tx,6.14,tz,1.29,1.78,1.30,0,Math.PI/8);
 exteriorSet(gold,'rod',tx,7.08,tz,.072,.46,.072);
 exteriorSet(lantern,'disc',tx,7.32,tz,.135,.135,.135);
 for(let j=0;j<8;j++){
  const x=-9+j*2.74,z=-9.44+(j%3)*.31;
  exteriorBox(iron,x,-.84,z,.073,1.18,.073);
  exteriorSet(lampDark,'orb',x,-.18,z,.14,.18,.16);
  exteriorSet(lantern,'disc',x,-.14,z,.098,.13,.101);
 }
 const townGlowMat=b(0xff982f,{map:warmGlow,transparent:true,opacity:.24,depthWrite:false,
  fog:false,blending:T.AdditiveBlending});
 const townGlow=new T.InstancedMesh(geom(new T.PlaneGeometry()),townGlowMat,windowHalos.length);
 townGlow.renderOrder=3;townGlow.frustumCulled=false;
 for(let j=0;j<windowHalos.length;j++){
  const [x,y,z,w,h]=windowHalos[j];tmp.position.set(x,y,z);tmp.rotation.set(0,0,0);tmp.scale.set(w*2.7,h*2.16,1);
  tmp.updateMatrix();townGlow.setMatrixAt(j,tmp.matrix);
 }
 g.add(townGlow);
 // Natural boughs generated as asymmetric branch fans; needles share one instanced
 // wedge mesh and change density by quality profile rather than rendering toy cones.
 const pine=[o(0x163f36,{roughness:.91}),o(0x36554a,{roughness:.85}),o(0x224b37,{roughness:.89})],bark=o(0x392020);
 const baubles=[o(0xb64534,{metalness:.44,roughness:.31}),o(0xc99c63,{metalness:.57,roughness:.28}),o(0x8e6d5f,{metalness:.44,roughness:.29})];

 const fbx=[-3.64,5.33],fbz=[-3.26,-4.28];
 const firBuds=[],bulbMat=o(0xffb562,{emissive:0xff9b3b,emissiveIntensity:.75,roughness:.47});
 for(let tr=0;tr<fbx.length;tr++){
  const x=fbx[tr],z=fbz[tr],s=tr===0?1:.79;set(bark,'rod',x,1.49*s-.38,z,.15,3.16*s,.17);
  for(let layer=0;layer<9;layer++){
   const down=layer/9,yy=(.34+layer*.327)*s,rad=(1.15*(1-down)**.76+.06)*s;
   const rays=high?7:5,needleN=high?7:5;
   for(let j=0;j<rays;j++){
    const a=6.283*j/rays+layer*.73+tr*.19,R=rad*(.83+rnd()*.27);
    const head=new T.Vector3(x,yy+.100,z), tip=new T.Vector3(x+Math.sin(a)*R,yy-.18*R,z+Math.cos(a)*R);
    join(bark,'rod',head,tip,.028*R+.008);
    const sideways=new T.Vector3(Math.cos(a),0,-Math.sin(a));
    const dir=tip.clone().sub(head).normalize();
    for(let n=0;n<needleN;n++){
     const yk=(n+.6)/(needleN+.9), p=head.clone().lerp(tip,yk);
     for(const side of [-1,1]){
      const q=p.clone().addScaledVector(sideways,side*R*(1-yk)*(.24+.14*rnd())).addScaledVector(dir,R*(.15+.09*rnd()));
      q.y+=-.068+(n%2)*.037;
      join(pine[(j+layer+n)%3],'finial',p,q,.055*R+.028,.075*R+.027);
      if(high&&n%3===0)join(pine[(j+n+1)%3],'finial',q,p.clone().lerp(tip,.30).addScaledVector(sideways,side*.11),.031,.057);
     }
    }
    if(j%2===0&&layer<8){
     const u=.72+rnd()*.23,p=head.clone().lerp(tip,u);p.y+=.038;
     if((j+layer)%4===0){
      const size=.065+rnd()*.031;
      set(baubles[(j+layer)%3],'disc',p.x,p.y-.055,p.z,size*1.1,size*1.15,size*1.1);
      box(bronze,p.x,p.y+.006,p.z,.029,.023,.025);
     }
     set(bulbMat,'orb',p.x,p.y,p.z,.045,.045,.045);
     firBuds.push(p);
    }
   }
  }
 }
 const glowMat=mat(new T.MeshBasicMaterial({map:warmGlow,transparent:true,opacity:.49,depthWrite:false,
  vertexColors:true,blending:T.AdditiveBlending,side:T.DoubleSide}));
 const glowG=geom(new T.PlaneGeometry(1,1));
 const firGlow=new T.InstancedMesh(glowG,glowMat,firBuds.length);firGlow.frustumCulled=false;firGlow.renderOrder=5;
 firBuds.forEach((v,i)=>{
  tmp.position.copy(v);tmp.position.z+=.023;tmp.rotation.set(0,-.12,0);tmp.scale.setScalar(.102+(i%5)*.016);
  tmp.updateMatrix();firGlow.setMatrixAt(i,tmp.matrix);
  firGlow.setColorAt(i,new T.Color(i%7===0?0x9ebfde:0xffa652));
 });
 g.add(firGlow);
 // Small handmade wreath on the side wall adds a warm, recognizably festive
 // foreground beat without fighting the gift's silhouette.
 const wreath=[6.65,2.4,wz+.33],R=.38;
 for(let j=0;j<21;j++){
  const a=j*6.283/21,P=new T.Vector3(wreath[0]+R*Math.cos(a),wreath[1]+R*Math.sin(a),wreath[2]);
  const tang=new T.Vector3(-Math.sin(a),Math.cos(a),0),side=new T.Vector3(Math.cos(a),Math.sin(a),0);
  join(bark,'rod',P,P.clone().addScaledVector(tang,.166),.055,.052);
  for(let n=0;n<3;n++)for(const r of [-1,1]){
   const A0=P.clone().addScaledVector(tang,(n-1)*.040);
   const B0=A0.clone().addScaledVector(tang,.11).addScaledVector(side,r*(.09+.033*rnd()));B0.z+=.039;
   join(pine[(j+n)%3],'finial',A0,B0,.054,.072);
  }
  if(j%4===0){
   const b0=P.clone().addScaledVector(side,.038);b0.z+=.064;
   for(let i=0;i<3;i++)set(baubles[0],'disc',b0.x+i*.028,b0.y+(i%2)*.038,b0.z,.041,.045,.043);
  }
 }
 const wreathSpot=new T.PointLight(0xff9a55,.70,2.60,2);
 wreathSpot.position.set(6.4,2.68,wz+.69);g.add(wreathSpot);
 // Wide warm practicals on both edges; octagonal frosted lamps behind protective brass.
 const practical=o(0xffcf96,{emissive:0xca5b1a,emissiveIntensity:.63,roughness:.71});
 for(const x of [-4.18,5.93]){
  box(joinery,x,2.55,wz+.27,.54,.73,.11);
  box(bronze,x,2.2,wz+.43,.49,.06,.36);
  box(bronze,x,2.84,wz+.41,.48,.083,.32);
  set(practical,'rod',x,2.52,wz+.45,.33,.62,.20);
  for(const sx of [-.204,.204])box(iron,x+sx,2.51,wz+.54,.025,.61,.037);
 }
 // Depth-stratified outdoor snowfall (no duplicates, no per-frame mesh allocation).
 const nn=high?142:69,seedData=new Float32Array(nn*4);
 for(let i=0;i<nn;i++){
  seedData[4*i]=rnd()*16-7;seedData[4*i+1]=rnd()*7;
  seedData[4*i+2]=-6.17-rnd()*15;seedData[4*i+3]=rnd();
 }
 const snowG=geom(new T.BufferGeometry());
 snowG.setAttribute('position',new T.BufferAttribute(new Float32Array(nn*3),3));
 snowG.setAttribute('idSeed',new T.BufferAttribute(seedData,4));
 const snowM=mat(new T.ShaderMaterial({uniforms:{t:{value:0},gain:{value:0}},
 transparent:true,depthWrite:false,blending:T.NormalBlending,vertexShader:`
 attribute vec4 idSeed; uniform float t; varying float opacity;
 void main(){float v=idSeed.w; vec3 p=idSeed.xyz;
 p.x+=.38*sin(.86*t+v*39.)+t*(.09+.13*v);
 p.y=mod(p.y-t*(.51+.61*v)+.14*sin(v*82.+t),7.)-.92;
 vec4 vP=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*vP;
 gl_PointSize=clamp(38./(-vP.z)*(.51+v),.8,3.7);opacity=(.30+.55*v)*smoothstep(0.,.40,p.y+.92);
 }`,fragmentShader:`
 uniform float gain; varying float opacity;
 void main(){float d=length(gl_PointCoord-vec2(.5));float a=(1.-smoothstep(.14,.49,d))*opacity*gain;
 gl_FragColor=vec4(.71,.81,.94,a);
 #include <colorspace_fragment>
 }`}));
 const falling=new T.Points(snowG,snowM);falling.frustumCulled=false;falling.renderOrder=2;g.add(falling);
 const amber=new T.PointLight(0xff9a38,0,3.8,2);amber.position.set(-.96,1.58,1.46);g.add(amber);
 const booth=new T.DirectionalLight(0xffc68b,.55);booth.position.set(-4,3,1.4);g.add(booth);
 const blue=new T.DirectionalLight(0x9dcafb,.68);blue.position.set(2,5,-4);g.add(blue);
 for(const {m,gg,list} of bins.values()){
  const m0=new T.InstancedMesh(gg,m,list.length);
  for(let i=0;i<list.length;i++)m0.setMatrixAt(i,list[i]);
  m0.instanceMatrix.needsUpdate=true;m0.computeBoundingSphere();g.add(m0);
 }
 function update(f={}){
  const t=f.time??0,reduced=f.reduced||f.reducedMotion;
  const linked=Math.min(5,Math.floor(t/.24+1e-5)),phase=t-.24*linked;
  const note=linked?Math.exp(-phase*12)*(1-smooth(1.37,1.54,t)):0;
  const hush=smooth(2.44,2.93,t)*(1-smooth(3.20,3.66,t));
  const settle=smooth(5.96,6.46,t);
  const answer=smooth(3.8,4.31,t)*(1-smooth(4.4,5.24,t));
  amber.position.x=-.89+(linked-1)*.447;
  amber.intensity=reduced?.26:.18+note*2.15;
  booth.intensity=.55+smooth(3.22,4.8,t)*.35;
  blue.intensity=.65-.30*hush;
  skyMat.uniforms.warm.value=.53+.42*answer-.45*hush;
  townGlowMat.opacity=.22-.075*hush+.11*answer;
  bulbMat.emissiveIntensity=.33+linked*.11+.27*note+.19*answer;
  glowMat.opacity=.21+.055*linked+.16*note;
  falling.visible=!reduced&&!f.settled&&settle<.998;
  snowM.uniforms.t.value=t;
  snowM.uniforms.gain.value=(.68-.28*hush)*(1-settle);
 }
 function dispose(){
  g.removeFromParent();g.traverse(x=>{if(x.isInstancedMesh)x.dispose()});
  for(const o of ownG)o.dispose();for(const o of ownM)o.dispose();for(const o of ownT)o.dispose();
 }
 return {update,dispose,group:g,drawGroups:g.children.filter(v=>v.isMesh||v.isPoints).length};
}
