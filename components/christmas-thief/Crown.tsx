'use client'
import {useEffect,useMemo} from 'react'
import {BufferAttribute,BufferGeometry,CatmullRomCurve3,Color,DoubleSide,Group,IcosahedronGeometry,LatheGeometry,Mesh,MeshStandardMaterial,SphereGeometry,TubeGeometry,Vector2,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

type Detail='close'|'map'
type V=[number,number,number]
type Coat='gold'|'edge'|'antique'|'gem'|'red'|'velvet'|'holly'|'frost'|'ice'
const v=(p:V)=>new Vector3(...p)
const TAU=Math.PI*2
const noop=()=>null
const shell=(radius:number,a:number,y:number):V=>[radius*Math.sin(a),y,radius*.80*Math.cos(a)]
const da=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
const petal=(a:number)=>.133+(.071+.064*Math.max(0,Math.cos(a)))*Math.sin(a*4)**2+
 .335*Math.exp(-Math.pow(da(a,0)/.12,2))+.079*Math.exp(-Math.pow(da(a,Math.PI)/.22,2))+
 .097*Math.exp(-Math.pow(da(a,.91)/.155,2))+.097*Math.exp(-Math.pow(da(a,-.91)/.155,2))
function patch(p:V[][]):BufferGeometry{
 const values:number[]=[]
 for(let a=1;a<p.length;a++)for(let b=1;b<p[a]!.length;b++){
  const A=p[a-1]![b-1]!,B=p[a]![b-1]!,C=p[a]![b]!,D=p[a-1]![b]!
  values.push(...A,...D,...B,...B,...D,...C)
 }
 const shape=new BufferGeometry()
 shape.setAttribute('position',new BufferAttribute(new Float32Array(values),3))
 shape.computeVertexNormals()
 return shape
}
function gem(y:number,x:number,z:number,w:number,h:number,n:number,gemColor:string,turn=0){
 const pts:Vector3[]=[]
 for(let i=0;i<n;i++){
  const ang=i/n*TAU
  pts.push(v([Math.sin(ang)*w,Math.cos(ang)*h,0]))
 }
 const table=pts.map((p,i)=>new Vector3(p.x*.50,p.y*.52,.034+(i%2?.004:0)))
 const seat=new Vector3(0,0,-.026),pole=new Vector3(0,0,.048)
 const values:number[]=[],colors:number[]=[]
 const base=new Color(gemColor)
 function face(a:Vector3,b:Vector3,c:Vector3,l:number){
  values.push(...a.toArray(),...b.toArray(),...c.toArray())
  const tint=base.clone().multiplyScalar(l)
  colors.push(...tint.toArray(),...tint.toArray(),...tint.toArray())
 }
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  face(table[j]!,table[i]!,pole,i%3===0?1.50:.97)
  face(pts[j]!,pts[i]!,table[i]!,[1.30,.42,.71,1.14,.36,.83][i%6]!)
  face(table[i]!,table[j]!,pts[j]!,i%2?.67:1.55)
  face(pts[i]!,pts[j]!,seat,.57)
 }
 const g=new BufferGeometry()
 g.setAttribute('position',new BufferAttribute(new Float32Array(values),3))
 g.setAttribute('color',new BufferAttribute(new Float32Array(colors),3))
 g.computeVertexNormals();g.rotateY(turn);g.translate(x,y,z)
 return g
}
/** Y up, hollow ring, front +Z, unanimated local geometry. One merged mesh per material. */
export function createChristmasCrown(detail:Detail='close'):Group{
 const full=detail==='close', ringN=full?144:56
 const group=new Group()
 group.name='Christmas Thief · Emerald Winter Crown'
 const bins:Record<Coat,BufferGeometry[]>={gold:[],edge:[],antique:[],gem:[],red:[],velvet:[],holly:[],frost:[],ice:[]}
 const mats:Record<Coat,MeshStandardMaterial>={
  gold:new MeshStandardMaterial({color:'#e4a445',metalness:.71,roughness:.27,emissive:'#884212',emissiveIntensity:.21,side:DoubleSide}),
  edge:new MeshStandardMaterial({color:'#ffe397',metalness:.47,roughness:.24,emissive:'#c67719',emissiveIntensity:.37}),
  antique:new MeshStandardMaterial({color:'#7a481e',metalness:.59,roughness:.38,emissive:'#472b03',emissiveIntensity:.17,side:DoubleSide}),
  gem:new MeshStandardMaterial({vertexColors:true,metalness:.21,roughness:.22,emissive:'#048747',emissiveIntensity:.30,side:DoubleSide}),
  red:new MeshStandardMaterial({vertexColors:true,metalness:.16,roughness:.23,emissive:'#921e2c',emissiveIntensity:.18,side:DoubleSide}),
  velvet:new MeshStandardMaterial({color:'#ad1837',roughness:.53,metalness:.17,emissive:'#5c0b21',emissiveIntensity:.38,side:DoubleSide}),
  holly:new MeshStandardMaterial({color:'#1d6942',roughness:.62,metalness:.12,emissive:'#193b12',emissiveIntensity:.28,side:DoubleSide}),
  frost:new MeshStandardMaterial({color:'#eaffff',roughness:.80,metalness:.02,emissive:'#7ea9c2',emissiveIntensity:.27}),
  ice:new MeshStandardMaterial({color:'#98e6ff',roughness:.26,metalness:.13,emissive:'#4b9fc5',emissiveIntensity:.28,side:DoubleSide}),
 }
 const add=(c:Coat,g:BufferGeometry)=>{bins[c].push(g)}
 const tube=(p:V[],r:number,c:Coat,closed=false)=>{
  add(c,new TubeGeometry(new CatmullRomCurve3(p.map(v),closed),Math.max(3,Math.min(full?144:48,Math.ceil(p.length*(full?2:.76)))),r,full?6:4,closed))
 }
 const orb=(p:V,s:V,c:Coat,faceted=false)=>{
  const g=faceted?new IcosahedronGeometry(1,0):new SphereGeometry(1,full?12:8,full?8:6)
  g.scale(...s);g.translate(...p)
  if(c==='red'||c==='gem'){
   const col=new Color(c==='red'?'#d82d43':'#20d883')
   const attr=g.attributes.position!
   const colors=new Float32Array(attr.count*3)
   for(let i=0;i<attr.count;i++){const t=.87+.21*Math.sin(i*1.67);colors.set(col.clone().multiplyScalar(t).toArray(),i*3)}
   g.setAttribute('color',new BufferAttribute(colors,3))
  }
  add(c,g)
 }
 const round=(y:number,r:number)=>Array.from({length:64},(_,i)=>shell(r,i/64*TAU,y))
 // Sculpted closed cross-section band. The scallops stretch with lobes instead of using flat silhouette cards.
 const sections:V[][]=[]
 for(let i=0;i<=ringN;i++){
  const a=i/ringN*TAU,top=petal(a)
  sections.push([
   shell(.447,a,.027),shell(.459,a,.002),shell(.493,a,.004),shell(.522,a,.022),
   shell(.514,a,.054),shell(.493,a,.104),shell(.499,a,.145),shell(.508,a,.143+(top-.143)*.58),
   shell(.498,a,top),shell(.480,a,top-.004),shell(.471,a,.132),shell(.469,a,.067),shell(.447,a,.027),
  ])
 }
 add('gold',patch(sections))
 tube(round(.025,.520),.0064,'edge',true)
 tube(round(.051,.516),.0028,'antique',true)
 tube(round(.084,.503),.005,'edge',true)
 tube(round(.112,.500),.0035,'antique',true)
 tube(Array.from({length:ringN},(_,i)=>shell(.504,i/ringN*TAU,petal(i/ringN*TAU))),.0092,'edge',true)
 tube(Array.from({length:ringN},(_,i)=>shell(.505,i/ringN*TAU,.135+(petal(i/ringN*TAU)-.135)*.79)),.0032,'antique',true)
 const pos=(a:number,y:number,i=0)=>shell(.514+i,a,y)
 for(let i=0;i<(full?38:16);i++){
  const n=full?38:16,a=i/n*TAU,rad=full?.056:.071
  if(full)tube([pos(a-rad,.066),pos(a,.118),pos(a+rad,.066),pos(a,.035),pos(a-rad,.066)],.0019,'edge')
  if(i%2===0)orb(pos(a,.069,.004),[.008,.007,.008],'gem',true)
  else if(full)orb(pos(a,.067,.002),[.004,.003,.004],'edge',true)
 }
 // Shoulder crest jewels, each embedded in a double bezel.
 for(const a of [-2.26,-1.34,-.81,0,.81,1.34,2.26,Math.PI]){
  const front=a===0,near=Math.abs(a)===.81,back=a===Math.PI
  const w=front?.070:near?.038:.026, h=front?.143:near?.061:back?.044:.040
  const y=front?.339:near?.224:back?.172:Math.abs(a)>2.0?.155:.193
  const [x,,z]=pos(a,y,.023)
  const frame=(m:number,zOff:number,rr:number,c:Coat)=>{
   const coords: [number, number][]=[[-w*m,0],[0,h*m],[w*m,0],[0,-h*m],[-w*m,0]]
   tube(coords.map(([u,f])=>[x+Math.cos(a)*u+Math.sin(a)*zOff,y+f,z-Math.sin(a)*u+Math.cos(a)*zOff]),rr,c)
  }
  frame(1.20,-.009,front?.011:.007,'gold')
  frame(1.15,.003,front?.006:.004,'edge')
  add(front||back?'gem':'red',gem(y,x,z,w,h,8,front?'#10bd66':back?'#0c9d57':'#d22d4d',a))
  if(front||near){
   const f=(xx:number,yy:number,zz:number):V=>[x+Math.cos(a)*xx+Math.sin(a)*zz,y+yy,z-Math.sin(a)*xx+Math.cos(a)*zz]
   for(const side of [-1,1]){
    tube([f(side*w*.17,-h*1.07,0),f(side*w*.86,-h*.83,.010),f(side*w*1.58,-h*.41,.007),f(side*w*1.55,-h*.03,-.013),f(side*w*1.37,-h*.08,-.021)],.0037,'edge')
    tube([f(side*w*.48,h*.70,-.012),f(side*w*.81,h*.84,-.018),f(side*w*1.22,h*.84,-.023),f(side*w*1.17,h*.98,-.033)],.0034,'gold')
   }
  }
 }
 // Deliberately isolated frosted patches, not an all-around white trim.
 const frostSpots=[[-2.63,.18],[-1.88,.18],[-.99,.18],[-.45,.21],[.44,.24],[1.22,.13],[2.12,.18],[2.73,.11]] as const
 for(const [center,length] of frostSpots){
  const n=full?12:5
  const pts=Array.from({length:n},(_,i)=>{const a=center+(i/(n-1)-.5)*length;return shell(.503,a,petal(a)+.008)})
  tube(pts,full?.010:.012,'frost')
  if(full){
   pts.forEach((p,i)=>orb([p[0],p[1]+.006+Math.sin(i*23.4)*.006,p[2]+.002],[.011,.010,.011],'frost',true))
   const a=center,p=shell(.527,a,petal(a)-.011)
   const tip= v([p[0]*1.018,p[1]-.071-.029*Math.abs(Math.sin(center*19)),p[2]*1.018])
   const around=Array.from({length:5},(_,i)=>v([p[0]+Math.cos(i/5*TAU)*.009,p[1],p[2]+Math.sin(i/5*TAU)*.009]))
   const data:number[]=[]
   around.forEach((q,i)=>data.push(...q.toArray(),...around[(i+1)%5]!.toArray(),...tip.toArray()))
   const ice=new BufferGeometry();ice.setAttribute('position',new BufferAttribute(new Float32Array(data),3));ice.computeVertexNormals();add('ice',ice)
  }
 }
 // Three-dimensional folded ribbon loops and tails, silk width roll and gold selvage.
 const ribbon=(p:V[],wide:number, tail=false)=>{
  const curve=new CatmullRomCurve3(p.map(v)),n=full?22:12
  const rows:V[][]=[]
  for(let i=0;i<=n;i++){
   const t=i/n,m=curve.getPoint(t),w=wide*(tail?.6+.39*t:.27+.76*Math.sin(t*Math.PI)),r=tail?.31*Math.sin(t*7):.4*Math.sin(t*TAU)
   rows.push([-1,-.26,.26,1].map(k=>[m.x+k*w*Math.sin(r),m.y+k*w*Math.cos(r),m.z+(.65-Math.abs(k))*w*.34]))
  }
  add('velvet',patch(rows))
  for(const col of [0,3])tube(rows.map(row=>row[col]!),full?.0025:.003,'edge')
 }
 for(const s of [-1,1]){
  ribbon([[0,.164,.452],[s*.079,.202,.481],[s*.152,.208,.453],[s*.167,.149,.463],[s*.071,.142,.532],[0,.164,.488]],.024)
  ribbon([[0,.151,.457],[s*.062,.110,.495],[s*.100,.068,.489],[s*.125,.039,.500]],.018,true)
  // Holly blades: ridged, pointed, and serrated in depth.
  for(let i=0;i<(full?6:3);i++){
   const cx=s*(.11+i*.020),cy=.168+.015*Math.sin(i),cz=.416-i*.007
   const end:V=[s*(.164+i*.026),cy+.056+i*.002,cz-.007]
   const rows:V[][]=[]
   for(let q=0;q<7;q++){
    const t=q/6,w=(.013+(q%2?.010:0))*Math.sin(t*Math.PI)
    const p:V=[cx+(end[0]-cx)*t,cy+(end[1]-cy)*t,cz+(end[2]-cz)*t]
    rows.push([[p[0]-w,p[1]+w*.14,p[2]], [p[0],p[1]+.007*Math.sin(t*Math.PI),p[2]+.010], [p[0]+w,p[1]-w*.6,p[2]]])
   }
   add('holly',patch(rows))
   if(full)tube(rows.map(r=>r[1]!),.0015,'edge')
  }
  for(let i=0;i<3;i++)orb([s*(.12+i*.014),.178+(i%2)*.018,.464-i*.007],[.012,.013,.012],'red')
 }
 orb([0,.164,.508],[.027,.023,.020],'gold')
 orb([0,.168,.528],[.011,.013,.005],'edge')
 const bell=new LatheGeometry([[.001,.063],[.014,.059],[.019,.051],[.023,.034],[.031,.020],[.041,.014],[.043,.010],[.034,.009],[.025,.019],[.017,.041],[.001,.056]].map(p=>new Vector2(...p)),full?28:12)
 bell.translate(0,.063,.493);add('gold',bell)
 tube(Array.from({length:20},(_,i)=>[Math.cos(i/20*TAU)*.041,.076,.493+Math.sin(i/20*TAU)*.041]),.0036,'edge',true)
 orb([0,.074,.497],[.009,.008,.009],'antique')
 for(const [key,pieces] of Object.entries(bins) as [Coat,BufferGeometry[]][]){
  if(!pieces.length){mats[key].dispose();continue}
  const normals=pieces.map(o=>{
   const geo=o.index?o.toNonIndexed():o
   if(o!==geo)o.dispose()
   for(const name of Object.keys(geo.attributes))if(!['position','normal','color'].includes(name))geo.deleteAttribute(name)
   return geo
  })
  const merged=mergeGeometries(normals,false)
  normals.forEach(g=>g.dispose())
  if(merged){
   merged.computeBoundingSphere()
   const mesh=new Mesh(merged,mats[key])
   mesh.name='Crown · '+key
   mesh.raycast=noop
   group.add(mesh)
  }else mats[key].dispose()
 }
 return group
}
export function disposeChristmasCrown(root:Group){
 root.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose()}})
 root.clear()
}
export function Crown({detail='close'}:{detail?:Detail}){
 const object=useMemo(()=>createChristmasCrown(detail),[detail])
 // R3F owns attached geometry/materials; do not clear the group during React
 // StrictMode's simulated passive teardown and subsequent reattachment.
 useEffect(()=>()=>{object.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose()}})},[object])
 return <primitive object={object} dispose={null}/>
}
