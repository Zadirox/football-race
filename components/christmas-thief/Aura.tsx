'use client';
import {useEffect,useRef,type RefObject} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {Frustum,Matrix4,Sphere,Vector3,type Object3D} from 'three';
import {getVfxReadability,type VfxReadability} from '../vfx-readability/profile';
import {createChristmasThiefAura,type ThiefDetail,type ThiefQuality} from './AuraEngine';
export {createChristmasThiefAura,type ThiefDetail,type ThiefQuality} from './AuraEngine';
type VecInput=Vector3|RefObject<Vector3|null>;
type BoolInput=boolean|RefObject<boolean>;
export interface ChristmasThiefAuraProps{
 target?:RefObject<Object3D|null>;
 position?:VecInput;
 direction?:VecInput;
 radius?:number;
 moving?:BoolInput;
 intensity?:number;
 quality?:ThiefQuality;
 enabled?:boolean;
 paused?:boolean;
 reducedMotion?:boolean;
 detail?:ThiefDetail;
 rareSignal?:number;
 crown?:boolean;
 readability?:VfxReadability;
}
const from=(p:VecInput|undefined)=>p&&'current'in p?p.current:p;
export function ChristmasThiefAura({target,position,direction,radius=.38,moving=false,quality='medium',intensity=1,
 enabled=true,paused=false,reducedMotion,detail='map',rareSignal,crown=true,readability}:ChristmasThiefAuraProps){
 const scene=useThree(x=>x.scene),gl=useThree(x=>x.gl);
 const state=useRef<{
  e:ReturnType<typeof createChristmasThiefAura>;
  position:Vector3;last:Vector3;d:Vector3;fresh:boolean;maxSize:number;
  cameraDirection:Vector3;sphere:Sphere;view:Frustum;vp:Matrix4;visible:boolean
 }|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  const e=createChristmasThiefAura({quality,detail,crown});
  const gpu=gl.getContext(),range=gpu.getParameter(gpu.ALIASED_POINT_SIZE_RANGE) as Float32Array|undefined;
  scene.add(e.group);
  state.current={e,position:new Vector3(),last:new Vector3(),d:new Vector3(),fresh:true,maxSize:range?.[1]??48,
   cameraDirection:new Vector3(),sphere:new Sphere(),view:new Frustum(),vp:new Matrix4(),visible:true};
  return()=>{state.current=null;scene.remove(e.group);e.dispose()};
 },[enabled,scene,gl,quality,detail,crown]);
 useFrame(({camera})=>{
  const s=state.current;if(!s)return;
  const o=target?.current,fixed=from(position),pos=o?o.getWorldPosition(s.position):fixed;
  if(pos&&pos!==s.position)s.position.copy(pos);
  if(!pos||intensity<.004){s.visible=false;s.e.group.visible=false;s.fresh=true;return;}
  const profile=detail==='map'&&readability?.enabled?getVfxReadability(readability.zoom):null;
  const scale=Math.max(.014,Number.isFinite(radius)?radius:.38)*(profile?.auraScale??1);
  s.e.group.position.copy(s.position);
  camera.getWorldPosition(s.cameraDirection).sub(s.position);
  s.e.group.scale.setScalar(scale);
  s.sphere.center.copy(s.position);
  s.sphere.radius=scale*(detail==='close'?2.8:1.95);
  s.view.setFromProjectionMatrix(s.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  s.visible=s.view.intersectsSphere(s.sphere);
  s.e.group.visible=s.visible;
  if(s.fresh||s.position.distanceToSquared(s.last)>scale*scale*25)s.d.set(0,0,0);
  else s.d.subVectors(s.position,s.last);
  s.last.copy(s.position);s.fresh=false;
 },-2);
 useFrame(({size,gl},dt)=>{
  const s=state.current;if(!s?.visible)return;
  if(paused)return;
  const isMoving=typeof moving==='boolean'?moving:moving.current;
  s.e.update({dt,moving:isMoving,direction:from(direction)??s.d,cameraDirection:s.cameraDirection,intensity,reducedMotion:reducedMotion??false,
   quota:s.e.demand,viewport:size.height*gl.getPixelRatio(),maxSize:s.maxSize,rareSignal,readability});
 });
 return null;
}
