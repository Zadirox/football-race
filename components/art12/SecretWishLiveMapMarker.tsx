'use client';
import {useEffect,useState} from 'react';
import {getMySecretWishMapStatusAction} from '@/lib/actions/secret-wish-map';
import {SecretWishMapMarker,type SecretWishMapState} from './SecretWishMapMarker';
/** Only small letter-status projection; the New Year show lives in the game shell. */
export function SecretWishLiveMapMarker({onOpen}:{onOpen:()=>void}){
 const [stage,setStage]=useState<SecretWishMapState|null>(null);
 useEffect(()=>{let alive=true,serial=0,timer:number|undefined;
 const check=async()=>{const token=++serial;if(timer)clearTimeout(timer);const result=await getMySecretWishMapStatusAction().catch(()=>({ok:false} as const));if(!alive||token!==serial)return;
 if(result.ok){setStage(result.stage);timer=window.setTimeout(check,result.nextCheckMs);}else{setStage(null);timer=window.setTimeout(check,60_000);}};
 const wake=()=>{if(!document.hidden)void check();};void check();window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
 return()=>{alive=false;serial++;if(timer)clearTimeout(timer);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);};},[]);
 return stage&&stage!=='closed'?<SecretWishMapMarker state={stage} onOpen={onOpen}/>:null;
}
