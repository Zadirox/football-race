'use client';
import { useEffect, useState } from 'react';
import type { LiveImpactView } from './live-view';

export function useLiveImpact(enabled:boolean,match?:string) {
  const [result,setResult]=useState<{match?:string;items:LiveImpactView[]}>({items:[]});
  useEffect(()=>{
    if(!enabled)return;
    let timer:ReturnType<typeof setTimeout>;
    let controller:AbortController|undefined;
    let active=true;
    let etag:string|null=null;
    let delay=20_000;
    const run=async()=>{
      if(!active||document.hidden||controller)return;
      const request=new AbortController();
      controller=request;
      try{
        const response=await fetch('/api/live-impact'+(match?'?match='+encodeURIComponent(match):''),{
          signal:request.signal,cache:'no-store',headers:etag?{'If-None-Match':etag}:{},
        });
        if(!active||request.signal.aborted)return;
        if(response.status===204||response.status===401){active=false;return;}
        if(response.status===304)return;
        if(!response.ok)throw Error('live_impact');
        const next=await response.json() as {items:LiveImpactView[];fast:boolean};
        if(!active||request.signal.aborted)return;
        delay=next.fast?20_000:120_000;
        etag=response.headers.get('etag');
        setResult({match,items:next.items});
      }catch{
        if(!active||request.signal.aborted)return;
        etag=null;
        setResult(old=>old.match===match?{match,items:old.items.map(item=>
          ['live','ft','waiting'].includes(item.state)?{...item,state:'unavailable'}:item)}:old);
      }finally{
        if(controller===request)controller=undefined;
        if(active&&!document.hidden&&!controller)timer=setTimeout(run,delay);
      }
    };
    const visibility=()=>{
      clearTimeout(timer);
      if(document.hidden){controller?.abort();controller=undefined;}
      else void run();
    };
    document.addEventListener('visibilitychange',visibility);
    void run();
    return()=>{active=false;clearTimeout(timer);controller?.abort();document.removeEventListener('visibilitychange',visibility);};
  },[enabled,match]);
  return enabled&&result.match===match?result.items:[];
}
