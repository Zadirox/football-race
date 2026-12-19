import {useEffect,useState} from 'react'
import {SRGBColorSpace,TextureLoader} from 'three'
import type {DetailMaps} from './map-environment'
export const HD='/art/map/environment/chapter-02/hd/'
/** The effect shaders borrow only local crops; the DOM pyramid owns all terrain tiles. */
export function useDetailMaps(){
 const [snapshot,setSnapshot]=useState<DetailMaps|undefined>()
 useEffect(()=>{
  let dead=false
  const stop=new AbortController(), routes=['station','market','park'] as const
  const textures:DetailMaps={}
  setSnapshot(undefined)
  if(location.protocol==='file:')return
  fetch(HD+'detail-maps.json',{signal:stop.signal}).then(r=>r.ok?r.json():{}).then(async(d:Record<string,string>)=>{
   const loader=new TextureLoader()
   await Promise.all(routes.map(async k=>{
    const f=d[k]
    if(typeof f!=='string'||!/^[-\w]+\.webp$/.test(f))return
    try{
     const t=await loader.loadAsync(HD+f)
     if(dead){t.dispose();return}
     t.colorSpace=SRGBColorSpace;t.anisotropy=4;t.needsUpdate=true
     textures[k]=t
    }catch{/* Original art is the texture fallback. */}
   }))
   if(!dead&&Object.keys(textures).length)setSnapshot(textures)
  }).catch(()=>{})
  return ()=>{dead=true;stop.abort();Object.values(textures).forEach(t=>t?.dispose())}
 },[])
 return snapshot
}
