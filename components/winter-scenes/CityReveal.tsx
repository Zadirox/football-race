import {useState,type CSSProperties,type ReactNode} from 'react'
import type {EggActivation} from '../winter-master/easter-eggs/types'
import {localEggURL} from '../winter-master/easter-eggs/config'
import {cityArtURL,heroDecoded} from './ArtAssets'
import {RevealFrame} from './RevealFrame'
import './city-reveal.css'

import {getCityStory} from './Stories'
import {EGG_COPY68} from './egg-copy68'
import {isEggId} from '../winter-master/easter-eggs/achievement'

const stockPhoto=/^photos\/(?:Gift(?:Potato|Slipper|Duck)|fan-placeholder|passenger-placeholder|gift-placeholder|gift-surprise)\.svg$/
function Hero({asset,custom,title}:{asset:string;custom?:string;title:string}){
 const [failed,setFailed]=useState(false)
 const [decoded,setDecoded]=useState(()=>heroDecoded(asset))
 const [noCustom,setNoCustom]=useState(false)
 return <figure className={'cr36-hero'+(custom&&!noCustom?' has-custom':'')} data-art={failed?'failed':decoded?'decoded':'pending'}>
  {!failed&&asset?<img className="cr36-key-art" src={asset} alt="" draggable={false} decoding="async" onLoad={e=>{const img=e.currentTarget;void img.decode().then(()=>setDecoded(true),()=>setDecoded(img.complete&&img.naturalWidth>0))}} onError={()=>setFailed(true)}/>:<div className="cr36-asset-offline" role="status">Арт недоступен</div>}
  {custom&&!noCustom&&<img className="cr36-custom-art" alt={title} src={custom} draggable={false} decoding="async" onError={()=>setNoCustom(true)}/>}
  <i aria-hidden="true" className="cr36-light"/>
 </figure>
}
export type CityRevealProps={play:EggActivation;base:string;reduced:boolean;onClose:()=>void;live:boolean;offer?:ReactNode}
export function CityReveal({play,base,reduced,onClose,live,offer}:CityRevealProps){
 const scene=play.definition.animation
 if(scene==='grinch')return null
 const art=getCityStory(scene,play.media.variantId)
 if(!art)return null
 const copy=isEggId(scene)?EGG_COPY68[scene]:null
 const [accent,metal,rgb,glow,plate]=art.colors
 const style={'--reveal-accent':accent,'--reveal-metal':metal,'--reveal-rgb':rgb,'--reveal-glow':glow,'--reveal-plate':plate} as CSSProperties
 const photo=play.media.photo
 const custom=localEggURL(base,photo&&!stockPhoto.test(photo)?photo:undefined)
 const asset=cityArtURL(base,scene,art.variantId)
 return <RevealFrame label={copy?.title??art.title} scene={scene} reduced={reduced} live={live} onClose={onClose} style={style} className={`cr-city cr36 cr36-${scene}`} offer={offer}>
  <article className="cr36-poster" aria-label="Раскрытие секрета" data-variant={art.variantId}>
   <header className="cr36-index"><span>{art.pin}</span><b>{art.code}</b></header>
   <div className="cr37-art">
    <Hero key={asset+'|'+custom} asset={asset} custom={custom} title={art.title}/>
    <div className="cr36-deck"><span>Восемь тайн Зимней столицы</span><h2>{copy?.title??art.title}</h2></div>
   </div>
   <div className="cr36-copy">
    {art.variantTitle&&<><p className="cr37-variant">{art.variantStat}</p><h3>{art.variantTitle}</h3></>}
    <p className="cr36-line">{copy?.teaser??art.intro}</p>
    <dl className="cr37-facts">{art.facts.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    <footer>{art.tag}</footer>
   </div>
  </article>
 </RevealFrame>
}
