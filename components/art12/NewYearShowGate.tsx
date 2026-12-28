'use client';
import {useEffect,useState} from 'react';
import {getMyNewYearShowStatusAction} from '@/lib/actions/new-year-show';
import {isRewardCinematicActive} from '@/lib/audio';
import {winterStoryRoomFree} from '@/lib/ui/winter-story-room';
import {WISH_MIDNIGHT_AT} from '@/lib/secret-wish/model';
import {MidnightCityCelebration} from './MidnightCityCelebration';
const roomFree=()=>winterStoryRoomFree(document);
const canStartNow=()=>roomFree()&&!isRewardCinematicActive();
/** One shell-level ceremony, from every authenticated game route, including late arrivals.
 * Existing game and reward presentation have priority. */
export function NewYearShowGate({nickname}:{nickname?:string|null}={}){
 const [status,setStatus]=useState<{profileId:string;serverNow:number}|null>(null);
 useEffect(()=>{let alive=true,timer:number|undefined,serial=0,afterMidnight=false;
  const check=async()=>{if(afterMidnight)return;if(timer!==undefined)clearTimeout(timer);const token=++serial;
   const result=await getMyNewYearShowStatusAction().catch(()=>({ok:false} as const));if(!alive||token!==serial)return;
   if(result.ok){setStatus({profileId:result.profileId,serverNow:result.serverNow});afterMidnight=result.serverNow>=WISH_MIDNIGHT_AT;if(!afterMidnight)timer=window.setTimeout(check,result.nextCheckMs);}
   else{setStatus(null);timer=window.setTimeout(check,60_000);}};
  const wake=()=>{if(!document.hidden)void check();};void check();window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
  return()=>{alive=false;serial++;if(timer!==undefined)clearTimeout(timer);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);};
 },[]);
 return status?<MidnightCityCelebration key={status.profileId} serverNow={status.serverNow} storageScope={'live:'+status.profileId} canStartNow={canStartNow} roomFree={roomFree} nickname={nickname}/>:null;
}
