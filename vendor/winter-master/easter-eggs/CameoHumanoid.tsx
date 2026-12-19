import {useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import {Color,DoubleSide,Group,Matrix4,Mesh,ShaderMaterial,Vector3} from 'three'
import type {BufferGeometry,Material} from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type {ReactNode,Ref} from 'react'
export type V3=[number,number,number]

const coatV=`
varying vec3 vN; varying vec3 vP;
void main(){
 vP=position;
 vN=normalize(normalMatrix*normal);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const coatF=`
uniform vec3 tint; uniform float fabric, gloss;
varying vec3 vN; varying vec3 vP;
float hash(vec3 p){
 vec3 v=fract(p*.1031);v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
void main(){
 vec3 n=normalize(vN);
 float lam=.5+.5*dot(n,normalize(vec3(-.44,.50,.73)));
 float satin=pow(max(0.,dot(n,normalize(vec3(-.37,.52,.78)))),14.);
 float rim=pow(1.-abs(n.z),2.)*.10;
 float grain=(hash(floor(vP*276.))-0.5)*.084;
 float weave=(sin(vP.y*222.+sin(vP.x*171.)*.47)*.5)*fabric*.055;
 vec3 col=tint*(.48+.65*lam+grain*fabric+weave)+vec3(.12,.22,.33)*rim+vec3(.99,.88,.68)*satin*gloss;
 gl_FragColor=vec4(clamp(col,0.,1.4),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export function useWardrobe(colors:Record<string,string>) {
  // Vertex lighting is view-oriented; it matches the illustrated upper-left
  // street key and remains effective in the top-down demo with no scene lights.
  const things=useMemo(()=>{
    return Object.fromEntries(Object.entries(colors).map(([name,value])=>{
      const mat=new ShaderMaterial({vertexShader:coatV,fragmentShader:coatF,
        uniforms:{tint:{value:new Color(value)},fabric:{value:/cloth|coat|knit|pants|sleeve|hat/i.test(name)?1:.12},
          gloss:{value:/gold|buckle|pin|glass|brass/i.test(name)?.17:/boot|leather|case/i.test(name)?.10:.042}},
        toneMapped:false})
      return [name,mat]
    }))
    // The palette records are module constants (the whole set owns GPU resources).
  },[colors])
  useEffect(()=>()=>{Object.values(things).forEach(m=>m.dispose())},[things])
  return things
}

export function Bead({p,s,m,rotate,children}:{
  p?:V3;s:V3;m:Material;rotate?:V3;children?:ReactNode
}) {
  return <mesh position={p} scale={s} rotation={rotate} material={m}><sphereGeometry args={[1,13,9]}/>{children}</mesh>
}
export function Box({p,s,m,r}:{
  p?:V3;s:V3;m:Material;r?:V3
}) {
  return <mesh position={p} rotation={r} material={m}><boxGeometry args={s}/></mesh>
}
export function Rod({rod,m,r0,r1}:{rod:Ref<Mesh>;m:Material;r0:number;r1:number}) {
  return <mesh ref={rod} material={m}>
    <cylinderGeometry args={[r0,r1,1,13,2]}/>
  </mesh>
}
export function SoftShadow({s=[.55,.58],o=.43,p=[0,.006,.02]}:{s?:[number,number];o?:number;p?:V3}) {
  const mat=useMemo(()=>new ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,side:DoubleSide,toneMapped:false,
    uniforms:{uOpacity:{value:o}},
    vertexShader:`varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUV;uniform float uOpacity;void main(){
      vec2 p=vUV*2.-1.;float rr=dot(p,p);float a=exp(-rr*3.1)*(1.-smoothstep(.42,1.,rr))*uOpacity;
      gl_FragColor=vec4(.013,.023,.042,a);
      #include <colorspace_fragment>
    }`,
  }),[o])
  useEffect(()=>()=>mat.dispose(),[mat])
  return <mesh position={p} rotation={[-Math.PI*.5,0,0]} renderOrder={3} material={mat} raycast={()=>null}>
    <planeGeometry args={[s[0]*2,s[1]*2]}/>
  </mesh>
}
export function Zip({x=0,h,d,m}:{
  x?:number;h:number;d:number;m:Material
}) {
  return <group>
    <Box p={[x,h*.5,d]} s={[.017,h,.007]} m={m}/>
    <Box p={[x,h*.93,d+.012]} s={[.030,.068,.015]} m={m}/>
  </group>
}
const axis=new Vector3(0,1,0)
const d=new Vector3()
/** Unit Y-sleeve geometry becomes a tapered articulated segment between joints. */
export function poseRod(mesh:Mesh|null,from:Vector3,to:Vector3){
  if(!mesh)return
  d.subVectors(to,from)
  const l=Math.max(.001,d.length())
  mesh.position.copy(from).addScaledVector(d,.5)
  mesh.scale.y=l+.022
  mesh.quaternion.setFromUnitVectors(axis,d.divideScalar(l))
}
/** Cubic ease with flat ends (bounded, useful for easing normalized phase positions). */
export function settle(v:number) {
  const q=Math.min(1,Math.max(0,v))
  return q*q*(3-2*q)
}

/* Static stitches / buttons are merged by palette swatch; shader and cloth
 * stay editable without dozens of draw calls. Animated joints are never batched.
 */
export function CameoBatch({children}:{children:ReactNode}){
  const painter=useRef<Group>(null), render=useRef<Group>(null)
  useLayoutEffect(()=>{
    const source=painter.current,target=render.current
    if(!source||!target)return
    source.updateWorldMatrix(true,true)
    const inv=new Matrix4().copy(source.matrixWorld).invert(), relative=new Matrix4()
    const mats=new Map<Material,BufferGeometry[]>()
    source.traverse(o=>{
      if(!(o instanceof Mesh) || !o.geometry || Array.isArray(o.material))return
      const clone:BufferGeometry=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
      clone.applyMatrix4(relative.multiplyMatrices(inv,o.matrixWorld))
      const pieces=mats.get(o.material)??[]
      pieces.push(clone);mats.set(o.material,pieces)
    })
    const drawn:Mesh[]=[]
    for(const [mat,parts] of mats){
      const combined=parts.length===1?parts[0]:mergeGeometries(parts,false)
      if(parts.length>1)parts.forEach(p=>p.dispose())
      if(!combined)continue
      const piece=new Mesh(combined,mat)
      piece.name='Cameo · batched wardrobe';target.add(piece);drawn.push(piece)
    }
    source.visible=false
    return ()=>{
      source.visible=true
      for(const p of drawn){target.remove(p);p.geometry.dispose()}
    }
  },[])
  return <group><group ref={painter}>{children}</group><group ref={render}/></group>
}
