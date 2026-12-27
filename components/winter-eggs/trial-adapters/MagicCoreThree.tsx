'use client';

import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import styles from './magic-core.module.css';

export type CoreMood = {stage: number; color:string; flash:'none'|'good'|'bad'|'perfect'|'parry'; intensity:number; won?:boolean; lost?:boolean; perfect?:boolean; overdrive?:boolean; parryActive?:boolean;};

/** An asymmetric, hand-authored crystal cut: broad polished facets, bevel
 * shoulders, taper and tip. Mirrored cuts have different normals so the
 * light distribution actually changes as the geometry rotates. */
function crystalGeometry(size=1, shift=0): THREE.BufferGeometry {
  const n=7, points:THREE.Vector3[][]=[];
  const bands: [number,number][]=[[-1.12,.025],[-.50,.54],[-.26,.68],[.35,.61],[.64,.42],[1.22,.012]];
  for(let b=0;b<bands.length;b++) {
    const [y,r]=bands[b]!;
    points.push(Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n+shift+(b%2)*.08;
      const v=1+.09*Math.sin(i*2.7+b*1.6);
      return new THREE.Vector3(Math.cos(a)*r*v*size,(y+.045*Math.sin(i*2+b))*size,Math.sin(a)*r*v*size);
    }));
  }
  const xyz:number[]=[], colors:number[]=[];
  function face(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,tone:number) {
    for(const p of [a,b,c]){xyz.push(p.x,p.y,p.z);colors.push(tone,tone,tone);}
  }
  for(let b=0;b<points.length-1;b++) for(let i=0;i<n;i++) {
    const next=(i+1)%n, p=points[b]!, q=points[b+1]!;
    const v=.67+.31*((Math.sin(b*5.7+i*2.2)+1)/2);
    face(p[i]!,q[i]!,q[next]!,v);face(p[i]!,q[next]!,p[next]!,Math.max(.45,v-.11));
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
function radialMap(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d');
  if(ctx){const a=ctx.createRadialGradient(32,32,1,32,32,32);a.addColorStop(0,'rgba(255,255,255,1)');a.addColorStop(.24,'rgba(255,255,255,.52)');a.addColorStop(.66,'rgba(255,255,255,.085)');a.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=a;ctx.fillRect(0,0,64,64);}
  return new THREE.CanvasTexture(c);
}

/** Decorative geometry only: the SVG timing instrument is independent of
 * WebGL and remains fully usable after context loss or on low-end devices. */
export function MagicCoreThree({mood, low=false, reduced=false, onUnavailable}:{mood:CoreMood; low?:boolean; reduced?:boolean; onUnavailable?:()=>void}){
  const root=useRef<HTMLDivElement>(null), current=useRef(mood), quiet=useRef(reduced), unavailableCallback=useRef(onUnavailable);
  unavailableCallback.current=onUnavailable;
  current.current=mood;quiet.current=reduced;
  const [unavailable,setUnavailable]=useState(false);
  useEffect(()=>{
    const host=root.current;
    if(!host||low) return;
    setUnavailable(false);
    let renderer:THREE.WebGLRenderer;
    try{
      const canvas=document.createElement('canvas');
      const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
      if(!context){setUnavailable(true);unavailableCallback.current?.();return;}
      renderer=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true,powerPreference:'low-power'});
    }catch{setUnavailable(true);unavailableCallback.current?.();return;}
    renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.35));
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
    renderer.domElement.setAttribute('aria-hidden','true');host.appendChild(renderer.domElement);
    const scene=new THREE.Scene();
    // Small authored studio map: low-resolution reflective light panels, no
    // downloads and no runtime shadow/bloom passes. A PMREM is baked once.
    const envCanvas=document.createElement('canvas');envCanvas.width=128;envCanvas.height=64;
    const envCtx=envCanvas.getContext('2d');
    if(envCtx){const grad=envCtx.createLinearGradient(0,0,0,64);grad.addColorStop(0,'#1b2538');grad.addColorStop(.38,'#5d819b');grad.addColorStop(.61,'#0e2031');grad.addColorStop(1,'#080e16');envCtx.fillStyle=grad;envCtx.fillRect(0,0,128,64);envCtx.fillStyle='#b9defa';envCtx.fillRect(10,9,13,22);envCtx.fillStyle='#e3f7ff';envCtx.fillRect(74,7,8,26);envCtx.fillStyle='#c09966';envCtx.fillRect(107,26,12,10);}
    const envTexture=new THREE.CanvasTexture(envCanvas);envTexture.colorSpace=THREE.SRGBColorSpace;envTexture.mapping=THREE.EquirectangularReflectionMapping;
    let envTarget:THREE.WebGLRenderTarget|null=null;
    try{const gen=new THREE.PMREMGenerator(renderer);try{envTarget=gen.fromEquirectangular(envTexture);scene.environment=envTarget.texture;scene.environmentIntensity=.95;}finally{gen.dispose();}}catch{/* Low-end GL without framebuffer support still renders the direct lights. */}finally{envTexture.dispose();}
    const camera=new THREE.OrthographicCamera(-3,3,3,-3,.1,40);camera.position.set(0,1.3,9);camera.lookAt(0,-.12,0);
    const hemi=new THREE.HemisphereLight('#a9d9ff','#10243c',.68);scene.add(hemi);
    const key=new THREE.DirectionalLight('#e4faff',2.1);key.position.set(-4,7,5);scene.add(key);
    const rim=new THREE.DirectionalLight('#95adff',1.45);rim.position.set(4,3,-5);scene.add(rim);
    const innerLight=new THREE.PointLight('#86eaff',9,9,1.7);innerLight.position.set(.35,-.3,2);scene.add(innerLight);
    const cold=new THREE.MeshPhysicalMaterial({color:'#3a91a8',metalness:.22,roughness:.17,clearcoat:1,clearcoatRoughness:.16,flatShading:true,vertexColors:true,transparent:true,opacity:.94,emissive:'#145c66',emissiveIntensity:.28});
    const heart=new THREE.MeshBasicMaterial({color:'#70efff',transparent:true,opacity:.24,depthWrite:false,blending:THREE.AdditiveBlending});
    const edgeMat=new THREE.LineBasicMaterial({color:'#b8ffff',transparent:true,opacity:.26,depthWrite:false,blending:THREE.AdditiveBlending});
    const group=new THREE.Group();group.position.y=.12;scene.add(group);
    const gem=new THREE.Group();group.add(gem);
    const geo=crystalGeometry(1.02,.08);const main=new THREE.Mesh(geo,cold);gem.add(main);
    const edges=new THREE.LineSegments(new THREE.EdgesGeometry(geo,14),edgeMat);gem.add(edges);
    const coreGeo=crystalGeometry(.62,.44);const glowCore=new THREE.Mesh(coreGeo,heart);gem.add(glowCore);
    const shardGeo=crystalGeometry(.38,.5), shards=new THREE.Group();group.add(shards);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4+.2;
      const holder=new THREE.Group();holder.position.set(Math.cos(a)*(1.02+(i%2)*.18),-.52+(i%3)*.28,Math.sin(a)*.70);
      holder.rotation.set(Math.sin(a)*.27, a, -Math.cos(a)*.53);holder.scale.setScalar(.78+(i%3)*.11);
      holder.add(new THREE.Mesh(shardGeo,cold),new THREE.LineSegments(new THREE.EdgesGeometry(shardGeo,18),edgeMat));shards.add(holder);
    }
    const metal=new THREE.MeshStandardMaterial({color:'#4c504d',metalness:.88,roughness:.29,emissive:'#142c37',emissiveIntensity:.15});
    const silver=new THREE.MeshStandardMaterial({color:'#8e7854',metalness:.86,roughness:.3,emissive:'#2c4556',emissiveIntensity:.11});
    const stone=new THREE.MeshStandardMaterial({color:'#172d3a',metalness:.35,roughness:.54});
    const pedestal=new THREE.Group();pedestal.position.y=-1.52;scene.add(pedestal);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(1.22,1.48,.19,32),stone);pedestal.add(base);
    const bevel=new THREE.Mesh(new THREE.CylinderGeometry(1.12,1.24,.17,16),metal);bevel.position.y=.16;pedestal.add(bevel);
    const disk=new THREE.Mesh(new THREE.CylinderGeometry(1.14,1.14,.055,48),silver);disk.position.y=.26;pedestal.add(disk);
    const haloMat=new THREE.MeshBasicMaterial({color:'#8ffeff',transparent:true,opacity:.73});
    for(const [r,t,py] of [[1.24,.021,.0],[.96,.023,.285],[.60,.022,.3]]){
      const o=new THREE.Mesh(new THREE.TorusGeometry(r!,t!,6,64),haloMat);o.rotation.x=-Math.PI/2;o.position.y=py!;pedestal.add(o);
    }
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6, ornament=new THREE.Mesh(new THREE.BoxGeometry(.08,.075,.27),silver);ornament.rotation.y=-a;ornament.position.set(Math.cos(a)*1.17,.23,Math.sin(a)*1.17);pedestal.add(ornament);
    }
    // Ring fragments in actual perspective under the screen-space timing instrument.
    const orbit=new THREE.Group();group.add(orbit);
    for(let i=0;i<3;i++){
      const band=new THREE.Group();band.rotation.set(-1.06+i*.43,.25+i*.61,i*.35);
      const tor=new THREE.Mesh(new THREE.TorusGeometry(1.63+i*.18,.014,5,80,Math.PI*1.57),haloMat);band.add(tor);
      const track=new THREE.Mesh(new THREE.TorusGeometry(1.68+i*.18,.026,5,80,Math.PI*1.5),metal);track.rotation.z=.12;band.add(track);orbit.add(band);
    }
    const radial=radialMap();
    const contact=new THREE.Mesh(new THREE.PlaneGeometry(3.9,2.4),new THREE.MeshBasicMaterial({map:radial,color:'#00050b',transparent:true,opacity:.66,depthWrite:false}));contact.rotation.x=-Math.PI/2;contact.position.y=-1.64;scene.add(contact);
    for(let i=0;i<8;i++){const a=i*Math.PI/4;const foot=new THREE.Mesh(new THREE.BoxGeometry(.22,.15,.38),metal);foot.position.set(Math.cos(a)*1.21,-.055,Math.sin(a)*1.21);foot.rotation.y=-a;pedestal.add(foot);}
    const haloSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:radial,color:'#43cde1',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.25}));
    haloSprite.scale.set(3.9,3.9,1);haloSprite.position.z=-1.3;group.add(haloSprite);
    const particlesN=172, pArray=new Float32Array(particlesN*3), pSeed=Array.from({length:particlesN},(_,i)=>[(i*.618033988)%1,(i*.754877666)%1,(i*.569840296)%1]);
    const particleGeo=new THREE.BufferGeometry();particleGeo.setAttribute('position',new THREE.BufferAttribute(pArray,3));
    const pMaterial=new THREE.PointsMaterial({color:'#8eefff',size:.062,map:radial,transparent:true,opacity:.78,depthWrite:false,blending:THREE.AdditiveBlending});
    const particles=new THREE.Points(particleGeo,pMaterial);particles.frustumCulled=false;scene.add(particles);
    const wave=new THREE.Mesh(new THREE.RingGeometry(1,1.026,64),new THREE.MeshBasicMaterial({color:'#fff',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));wave.position.z=.2;scene.add(wave);
    const flashMat=wave.material;
    const target=new THREE.Color();const smooth=new THREE.Color('#8eefff');const white=new THREE.Color('#fff');const gold=new THREE.Color('#dba751');const steel=new THREE.Color('#8e7854');
    let frame=0,dead=false,lastPaint=0,lastInfo=0,start=performance.now(),lastMood='';
    const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h) return;renderer.setSize(w,h,false);const aspect=w/h;camera.left=-3*aspect;camera.right=3*aspect;camera.updateProjectionMatrix();};
    const ro=new ResizeObserver(resize);ro.observe(host);resize();
    const lost=(event:Event)=>{event.preventDefault();dead=true;cancelAnimationFrame(frame);setUnavailable(true);unavailableCallback.current?.();};renderer.domElement.addEventListener('webglcontextlost',lost,{once:true});
    function draw(ms:number){
      if(dead)return;frame=requestAnimationFrame(draw);if(document.hidden||ms-lastPaint<(quiet.current?32:15))return;lastPaint=ms;
      const s=current.current,t=quiet.current?0:(ms-start)/1000;
      target.set(s.color);const moodKey=`${s.stage}:${!!s.won}:${!!s.lost}:${!!s.perfect}`;if(moodKey!==lastMood){lastMood=moodKey;smooth.copy(target);}else smooth.lerp(target,.22);
      const e=s.intensity,perf=s.perfect||s.flash==='perfect';
      cold.color.copy(smooth).multiplyScalar(s.perfect?.64:s.stage===3?.27:.36);cold.emissive.copy(smooth).multiplyScalar(s.stage===3?.62:.42);cold.emissiveIntensity=.26+e*.75+(s.parryActive?.28:0);cold.metalness=s.perfect?.78:.22;cold.roughness=s.perfect?.24:.17;silver.color.copy(s.perfect?gold:steel);
      heart.color.copy(smooth);heart.opacity=.16+e*.32;edgeMat.color.copy(smooth).lerp(white,.52);edgeMat.opacity=.18+e*.28;
      haloMat.color.copy(smooth);haloMat.opacity=.42+e*.40+(s.parryActive?.09:0);innerLight.color.copy(smooth);innerLight.intensity=3+e*11;
      rim.color.copy(smooth);haloSprite.material.color.copy(smooth);haloSprite.material.opacity=.19+e*.27+(s.perfect?.22:0)+(s.parryActive?.12:0);
      pMaterial.color.copy(smooth);pMaterial.opacity=s.lost?.32:.76;
      gem.rotation.y=t*(s.overdrive?.28:.49);gem.rotation.z=.075*Math.sin(t*.75)+(s.lost?.21:0);gem.position.y=.08*Math.sin(t*1.9);
      shards.rotation.y=-t*.32;shards.position.y=gem.position.y;
      orbit.rotation.y=t*(s.stage===3?.29:s.stage===2?.22:.13);orbit.rotation.z=Math.sin(t*(s.stage===2?1.1:.31))*(s.stage===2?.16:.08);shards.scale.setScalar(s.stage===4?1.10:s.stage===3?1.06+.035*Math.sin(t*3):1);
      group.scale.setScalar(s.won?1.08+e*.08:s.lost?.91:1+e*.045);
      group.position.x=s.flash==='bad'&&!quiet.current?Math.sin(t*35)*e*.035:0;
      pSeed.forEach(([a,b,c],i)=>{const angle=a!*Math.PI*2+t*(.16+(c!*.13));const rr=1.1+b!*1.42;const height=((c!+t*(.09+.05*b!))%1)*3.9-1.6;pArray[i*3]=Math.cos(angle)*rr;pArray[i*3+1]=height;pArray[i*3+2]=Math.sin(angle)*rr;});
      particleGeo.attributes.position!.needsUpdate=true;
      wave.scale.setScalar(.6+(1-e)*2.65);flashMat.opacity=e>.06?(perf?.66:.43)*e:0;flashMat.color.copy(s.flash==='bad'?target.set('#ff5f66'):smooth);
      try{renderer.render(scene,camera);if(ms-lastInfo>1000){lastInfo=ms;renderer.domElement.dataset.drawCalls=String(renderer.info.render.calls);renderer.domElement.dataset.triangles=String(renderer.info.render.triangles);}}catch{dead=true;cancelAnimationFrame(frame);setUnavailable(true);unavailableCallback.current?.();}
    }
    frame=requestAnimationFrame(draw);
    return()=>{dead=true;cancelAnimationFrame(frame);ro.disconnect();renderer.domElement.removeEventListener('webglcontextlost',lost);
      const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>();scene.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.geometry)gs.add(mesh.geometry);if(mesh.material){if(Array.isArray(mesh.material))mesh.material.forEach(m=>ms.add(m));else ms.add(mesh.material);}});
      gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());radial.dispose();envTarget?.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();};
  },[low]);
  return <div className={styles.coreVisual} aria-hidden="true"><div className={styles.coreCanvas} style={{visibility:low||unavailable?'hidden':undefined}} ref={root}/>{(low||unavailable)&&<div className={styles.fallbackCrystal} data-fallback="true"><svg viewBox="0 0 180 250" aria-hidden><defs><linearGradient id="coreIce" x1="0" y1="0" x2="1" y2="1"><stop stopColor="white"/><stop offset=".24" stopColor={mood.color}/><stop offset=".65" stopColor="#223e60"/><stop offset="1" stopColor={mood.color}/></linearGradient></defs><g stroke={mood.color} strokeWidth="1.3" fill="url(#coreIce)"><path d="M90 8 148 83 152 157 91 239 22 161 32 73Z"/><path d="M90 8 71 83 65 168 91 239 111 164 112 77Z" fillOpacity=".72"/><path d="M32 73 71 83 90 8M148 83 112 77 90 8M22 161 65 168 91 239M152 157 111 164 91 239M71 83 112 77 111 164 65 168Z" fill="none"/><path d="m33 108-21 45 14 46 20-37Z M147 96l24 43-12 57-26-41Z" fillOpacity=".8"/></g></svg><span/></div>}</div>;
}
