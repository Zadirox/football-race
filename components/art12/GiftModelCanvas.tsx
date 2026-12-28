'use client';

import {useEffect,useRef} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

type Props={phase:number;onReady:()=>void;onFailure:()=>void;className?:string};
function disposeObject(object:THREE.Object3D){
  const textures=new Set<THREE.Texture>();
  const materials=new Set<THREE.Material>();
  object.traverse(node=>{
    if(node instanceof THREE.Mesh){
      node.geometry.dispose();
      const list=Array.isArray(node.material)?node.material:[node.material];
      for(const material of list){
        if(materials.has(material))continue;
        materials.add(material);
        for(const value of Object.values(material))if(value instanceof THREE.Texture) textures.add(value);
      }
    }
  });
  for(const material of materials)material.dispose();
  for(const texture of textures)texture.dispose();
}
/** Lazily imported, disposable and independent of outcome determination. */
export default function GiftModelCanvas({phase,onReady,onFailure,className}:Props){
  const host=useRef<HTMLDivElement>(null);
  const targetPhase=useRef(phase);
  const wake=useRef<(()=>void)|null>(null);
  useEffect(()=>{targetPhase.current=phase;wake.current?.();},[phase]);
  useEffect(()=>{
    const node=host.current;if(!node)return;
    let renderer:THREE.WebGLRenderer;
    try{
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    }catch{onFailure();return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.35));
    renderer.setClearColor(0x000000,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.25;
    node.appendChild(renderer.domElement);
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(36,1,.1,30);
    camera.position.set(4.0,2.65,5.15);
    camera.lookAt(0,1.1,0);
    const hemi=new THREE.HemisphereLight(0xfff0cc,0x243d61,2.5);
    scene.add(hemi);
    const key=new THREE.DirectionalLight(0xffe6bc,3.8);key.position.set(4,6,4);scene.add(key);
    const rim=new THREE.DirectionalLight(0xb7d8ff,3.0);rim.position.set(-5,3,-4);scene.add(rim);
    const fill=new THREE.DirectionalLight(0xffa853,1.8);fill.position.set(-3,1,2);scene.add(fill);
    const group=new THREE.Group();scene.add(group);
    // Real light at the mouth of the gift; it illuminates the inside/lid, not just a CSS halo.
    const interior=new THREE.PointLight(0xffc46a,0,4.2,2);interior.position.set(0,.92,0);group.add(interior);
    const target=new THREE.Vector3(0,1.1,0);
    let lastPhase=targetPhase.current,phaseTime=performance.now();
    let stopped=false,loaded=false,renderUntil=0,raf:number|null=null,last=0;
    let model:THREE.Object3D|null=null;
    let lid:THREE.Object3D|undefined;
    let ribbon:THREE.Object3D|undefined;
    let lidAt:THREE.Vector3|undefined;
    let ribbonAt:THREE.Vector3|undefined;
    let lidRotation:THREE.Euler|undefined;
    let ribbonRotation:THREE.Euler|undefined;
    const frame=(now:number)=>{
      raf=null;if(stopped||document.hidden||!loaded)return;
      if(now-last>30){
        const dt=Math.max(.016,Math.min(.075,(now-(last||now))/1000));
        last=now;
        const open=targetPhase.current>1;
        const untied=targetPhase.current>0;
        if(lastPhase!==targetPhase.current){lastPhase=targetPhase.current;phaseTime=now;}
        const phaseElapsed=Math.max(0,(now-phaseTime)/1000);
        const t=1-Math.pow(.008,dt);
        if(lid&&lidAt&&lidRotation){
          lid.position.x=THREE.MathUtils.lerp(lid.position.x,lidAt.x+(open?-.35:0),t);
          lid.position.y=THREE.MathUtils.lerp(lid.position.y,lidAt.y+(open?1.12:0),t);
          lid.position.z=THREE.MathUtils.lerp(lid.position.z,lidAt.z+(open?-.7:0),t);
          lid.rotation.x=THREE.MathUtils.lerp(lid.rotation.x,lidRotation.x+(open?-.52:0),t);
          lid.rotation.z=THREE.MathUtils.lerp(lid.rotation.z,lidRotation.z+(open?.2:0),t);
        }
        if(ribbon&&ribbonAt&&ribbonRotation){
          ribbon.position.x=THREE.MathUtils.lerp(ribbon.position.x,ribbonAt.x+(untied?.82:0),t);
          ribbon.position.y=THREE.MathUtils.lerp(ribbon.position.y,ribbonAt.y+(untied?.75:0),t);
          ribbon.position.z=THREE.MathUtils.lerp(ribbon.position.z,ribbonAt.z+(untied?-.4:0),t);
          ribbon.rotation.z=THREE.MathUtils.lerp(ribbon.rotation.z,ribbonRotation.z+(untied?-.55:0),t);
        }
        const desired=targetPhase.current>1?-.10:.12+Math.sin(now*.0005)*.11;
        group.rotation.y=THREE.MathUtils.lerp(group.rotation.y,desired,t*.65);
        const ignited=open?1-Math.exp(-phaseElapsed*4):0;
        interior.intensity=THREE.MathUtils.lerp(interior.intensity,ignited*(7.5+5*Math.exp(-phaseElapsed*2.7)),t);
        const view:readonly [number,number,number]=open?[3.6,3.05,5.9]:untied?[4.0,2.7,5.25]:[4.0,2.65,5.15];
        camera.position.x=THREE.MathUtils.lerp(camera.position.x,view[0],t*.42);
        camera.position.y=THREE.MathUtils.lerp(camera.position.y,view[1],t*.42);
        camera.position.z=THREE.MathUtils.lerp(camera.position.z,view[2],t*.42);
        target.y=THREE.MathUtils.lerp(target.y,open?1.27:1.1,t*.5);camera.lookAt(target);
        renderer.render(scene,camera);
      }
      if(now<renderUntil)raf=requestAnimationFrame(frame);
    };
    const start=()=>{if(stopped||document.hidden||!loaded)return;renderUntil=performance.now()+3600;if(raf===null)raf=requestAnimationFrame(frame);};
    wake.current=start;
    const resize=()=>{
      const width=Math.max(1,node.clientWidth),height=Math.max(1,node.clientHeight);
      renderer.setSize(width,height,false);
      camera.aspect=width/height;camera.updateProjectionMatrix();start();
    };
    const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(resize);ro?.observe(node);
    window.addEventListener('resize',resize);
    function onVisibility(){if(document.hidden&&raf!==null){cancelAnimationFrame(raf);raf=null;}else if(!document.hidden)start();}
    document.addEventListener('visibilitychange',onVisibility);
    const contextLost=(event:Event)=>{event.preventDefault();if(!stopped)onFailure()};
    renderer.domElement.addEventListener('webglcontextlost',contextLost);
    const loader=new GLTFLoader();
    loader.load('/art/secret-wish/gift.glb',gltf=>{
      if(stopped){disposeObject(gltf.scene);return;}
      model=gltf.scene;group.add(model);
      model.traverse(object=>{
        const name=object.name.toLowerCase();
        if(name==='lid')lid=object;
        if(name==='ribbon')ribbon=object;
      });
      if(lid){lidAt=lid.position.clone();lidRotation=lid.rotation.clone();}
      if(ribbon){ribbonAt=ribbon.position.clone();ribbonRotation=ribbon.rotation.clone();}
      const bbox=new THREE.Box3().setFromObject(model);
      const size=bbox.getSize(new THREE.Vector3());
      if(size.y>0&&Number.isFinite(size.y)){
        const scale=1.65/size.y;
        group.scale.setScalar(scale);
        const center=bbox.getCenter(new THREE.Vector3());
        model.position.x-=center.x;model.position.z-=center.z;model.position.y-=bbox.min.y;
      }
      loaded=true;resize();onReady();start();
    },undefined,()=>{if(!stopped)onFailure()});
    resize();
    return()=>{
      stopped=true;wake.current=null;ro?.disconnect();window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',onVisibility);
      if(raf!==null)cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener('webglcontextlost',contextLost);
      if(model)disposeObject(model);
      renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
    };
  },[onReady,onFailure]);
  return <div ref={host} className={className} data-testid="gift-model" aria-hidden="true"/>;
}
