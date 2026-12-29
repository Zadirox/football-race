import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v)), ease=x=>1-Math.pow(1-clamp(x),3);
export async function makeScene(host,quality='auto'){
 const R=new T.WebGLRenderer({antialias:quality==='full',alpha:false,powerPreference:'high-performance'});
 const maxDpr=quality==='full'?1.5:1;R.setPixelRatio(Math.min(window.devicePixelRatio,maxDpr));R.outputColorSpace=T.SRGBColorSpace;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.1;host.append(R.domElement);
 try { const sc=new T.Scene();sc.background=new T.Color('#080c12');sc.fog=new T.FogExp2('#08131a',.038);
 const cam=new T.PerspectiveCamera(49,1,.1,95);
 const texture=document.createElement('canvas');texture.width=texture.height=128;
 const ctx=texture.getContext('2d'),im=ctx.createImageData(128,128);let s=420;for(let i=0;i<im.data.length;i+=4){s=(s*1664525+1013904223)>>>0;const n=85+(s>>>26);im.data[i]=n;im.data[i+1]=n;im.data[i+2]=n+5;im.data[i+3]=255}ctx.putImageData(im,0,0);
 const tex=new T.CanvasTexture(texture);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(8,21);tex.colorSpace=T.SRGBColorSpace;
 const wall=new T.MeshStandardMaterial({color:'#3d4851',roughness:.7,metalness:.18,map:tex}),beam=new T.MeshStandardMaterial({color:'#242e36',roughness:.38,metalness:.65}),floor=new T.MeshStandardMaterial({color:'#39464d',roughness:.61,metalness:.17,map:tex}),black=new T.MeshStandardMaterial({color:'#11171c',roughness:.7,metalness:.12}),white=new T.MeshBasicMaterial({color:'#89bfcf'}),lightMat=new T.MeshBasicMaterial({color:'#e4faff'}),redMat=new T.MeshBasicMaterial({color:'#527d92'});
 const stage=new T.Group();sc.add(stage);const cube=new T.BoxGeometry(1,1,1);
 function box(x,y,z,w,h,d,m=beam,p=stage){const o=new T.Mesh(cube,m);o.position.set(x,y,z);o.scale.set(w,h,d);p.add(o);return o}
 box(0,-.17,-14,8,.35,58,floor);box(-4.05,2.1,-14,.4,4.2,58,wall);box(4.05,2.1,-14,.4,4.2,58,wall);box(0,4.23,-14,8.5,.4,58,black);
 // recessed structural bays, skirting, overhanging lights and seam details
 for(let k=0;k<8;k++){let z=6-k*5.2;for(let sign of [-1,1]){
  box(sign*3.86,2.08,z,.40,4.2,.30,beam);
  box(sign*3.90,.35,z-2.5,.18,.65,4.8,black);
  box(sign*3.76,3.54,z-2.5,.20,.12,4.8,beam);
  box(sign*3.65,3.52,z-2.5,.03,.075,4.75,white);
  box(sign*3.70,.22,z-2.5,.03,.045,4.70,redMat);
  box(sign*2.85,.006,z-2.5,.045,.009,4.9,white);
  box(sign*3.9,1.80,z-2.5,.08,.08,4.8,beam);
 }box(0,4.01,z,7.7,.3,.38,beam);box(0,3.80,z,3.35,.055,.18,lightMat);}
 // central turf entrance and LED lines
 const end=new T.Mesh(new T.PlaneGeometry(13,7.3),new T.MeshBasicMaterial({map:await new T.TextureLoader().loadAsync('/assets/walkout/stadium04/field.webp').then(t=>{t.colorSpace=T.SRGBColorSpace;return t})}));end.position.set(0,3.0,-35.4);stage.add(end);
 const ambient=new T.HemisphereLight('#a0dcff','#29202a',1.45);sc.add(ambient);
 const key=new T.DirectionalLight('#e7f6ff',2.8);key.position.set(-5,5,6);sc.add(key);
 const rim=new T.PointLight('#55b9ff',42,17,1.8);rim.position.set(3.0,2.5,-2);sc.add(rim);
 const warm=new T.PointLight('#f0d7b2',34,16,1.8);warm.position.set(-3.1,2.4,1.5);sc.add(warm);
 const portal=new T.PointLight('#c0f1ff',58,25,1.3);portal.position.set(0,2,-25);sc.add(portal);
 const loader=new GLTFLoader();const gltf=await loader.loadAsync('/assets/packs/3d/club-pack.glb');const pack=new T.Group();pack.add(gltf.scene);sc.add(pack);const flap=gltf.scene.getObjectByName('flap'),tear=gltf.scene.getObjectByName('tear-line');
 const tearMat=tear&&tear.material?.clone();if(tear&&tearMat){tear.material=tearMat}
 const initial=flap?.position.clone();const bbox=new T.Box3().setFromObject(gltf.scene);const height=bbox.max.y-bbox.min.y;pack.scale.setScalar(2.15/height);
 const packKey=new T.PointLight('#fcf8df',24,8,1.4);packKey.position.set(-1.5,2.7,5.1);sc.add(packKey);
 let valid=true;let w=0,h=0;function resize(){const nw=host.clientWidth,nh=host.clientHeight;if(!nw||!nh)return;if(nw!==w||nh!==h){w=nw;h=nh;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}}resize();const obs=new ResizeObserver(resize);obs.observe(host);
 function frame(t,cue,phase,rarity,clubColor='#97d4ff',reduce=false){
  if(!valid)return;resize();const start=cue.tear;const packEnd=cue.tear+1.05;const pt=ease((t-start)/.65),isPack=t<packEnd;const travel=clamp((t-packEnd)/Math.max(.5,cue.club-packEnd));let cameraZ=7.6-9*ease(travel);
  if(!isPack)cameraZ=-1.4-22*clamp((t-cue.club)/Math.max(1,cue.reveal-cue.club));
  if(isPack){cam.position.set(0,1.9,7.6);cam.lookAt(0,1.88,-9);pack.visible=true;pack.position.set(w<600?0:.45,1.78+Math.sin(t*2.1)*.025+pt*.085,1.72);pack.rotation.set(.035*Math.sin(t*1.6),-.18+Math.sin(t*1.45)*.24+pt*.26,.025*Math.sin(t*2.2));pack.scale.setScalar(2.15/height*(w<600?1.06:1));
   if(flap&&initial){flap.position.copy(initial);flap.position.y+=pt*.16;flap.position.x+=pt*.94;flap.position.z+=pt*.4;flap.rotation.set(-pt*1.9,pt*.3,-pt*.6);flap.visible=pt<.99}
   if(tear){tear.visible=pt<.8;if(tear.material?.color)tear.material.color.set(pt>.01?'#ffffff':'#c3d7a1')}
   pack.position.z+=ease((t-start)/1.05)*-.7;
  }else{pack.visible=false;cam.position.set(Math.sin(t*.25)*.09,1.94,cameraZ);cam.lookAt(0,2.02,cameraZ-14);}
  const c=new T.Color(phase==='club'?clubColor:phase==='rarity'?({common:'#ffaf62',rare:'#54baff',epic:'#af72ff',legend:'#ffd68d'}[rarity]||'#95d7ed'):'#89c6e4');
  if(phase==='club'||phase==='rarity'){white.color.copy(c);redMat.color.copy(c).multiplyScalar(.58);rim.color.copy(c);portal.color.copy(c);rim.intensity=phase==='rarity'?65:42}else{white.color.set('#89bfcf');redMat.color.set('#527d92');rim.color.set('#55b9ff');portal.color.set('#c0f1ff');rim.intensity=42}
  R.render(sc,cam);
 }
 function dispose(){valid=false;obs.disconnect();R.dispose();sc.traverse(x=>{if(x.isMesh){if(x.geometry!==cube)x.geometry?.dispose();for(let m of (Array.isArray(x.material)?x.material:[x.material])){m?.map?.dispose();m?.dispose()}}});cube.dispose();tex.dispose();R.domElement.remove();}
 return {frame,dispose,renderer:R,scene:sc}; } catch(error) { R.dispose();R.domElement.remove();throw error; }
}
