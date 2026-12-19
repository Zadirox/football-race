import {META} from './config.js'
import {trialMusicGain} from './audio.js'
export const TRIAL_MUSIC_KEY='footballrace:audio:trial-music:v1'
const store=()=>{try{return globalThis.localStorage}catch{return null}}
export function musicPreference(id,storage=store()){
 if(!Object.hasOwn(META,id))return false
 try{
  const prefs=JSON.parse(storage?.getItem(TRIAL_MUSIC_KEY)||'{}')
  if(prefs&&Object.hasOwn(prefs,id)&&typeof prefs[id]==='boolean')return prefs[id]
 }catch{}
 return trialMusicGain(id,'playing')>0
}
export function saveMusicPreference(id,on,storage=store()){
 if(!Object.hasOwn(META,id)||typeof on!=='boolean'||!storage)return false
 try{
  let previous
  try{previous=JSON.parse(storage.getItem(TRIAL_MUSIC_KEY)||'{}')}catch{}
  const clean=Object.create(null)
  for(const key of Object.keys(META))if(previous&&Object.hasOwn(previous,key)&&typeof previous[key]==='boolean')clean[key]=previous[key]
  clean[id]=on;storage.setItem(TRIAL_MUSIC_KEY,JSON.stringify(clean));return true
 }catch{return false}
}
