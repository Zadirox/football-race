import {isEggId,type EggId} from './achievement'
import type {EggCue,EggDefinition,EggMedia} from './types'
import type {KlykConfig} from './klyk'

const cue=(name:string,at:number,gain:number,length:number,pan=0):EggCue=>({file:'audio/v692/'+name+'.ogg',at,gain,length,pan})
const arrivals:Record<EggId,EggCue>={
 grinch:cue('grinch',.045,.76,2.64,-.03),
 snowman:cue('snowman',.045,.84,2.25,.04),
 gift:cue('gift',.045,.8,6.23),
 fan:cue('fan',.045,.8,2.36,-.03),
 passenger:cue('passenger',.045,.86,4.34,.04),
 magic:cue('magic',.045,.84,8.67,.04),
 chimneySanta:cue('chimneySanta',.045,.82,3.96,-.03),
 manholeUltra:cue('manholeUltra',.045,.82,4.9),
}
export function winterFirstCue(id:string):EggCue|undefined {
 return isEggId(id)?{...arrivals[id]}:undefined
}

/** Native winter recordings replace unprotected effects, not visual/timing authority.
 * No crowd chant or parody dub is allowed to contradict a subtitle. */
export function winterSceneCues(def:EggDefinition,media:EggMedia,klyk?:KlykConfig):EggCue[]|undefined {
 if(!isEggId(def.id))return undefined
 const first=winterFirstCue(def.id)!
 if(def.id==='grinch'&&klyk){
  const voice=klyk.cues.filter(x=>/(?:^|\/)voice-personal\.ogg$/i.test(x.file))
  return [first,cue('klyk-call',klyk.times.ringAt,.68,.78,.06),...voice,cue('klyk-end',klyk.times.finalAt,.71,.98)]
 }
 if(def.id==='gift'){
  // Keep the approved item-reveal timings. The noisy legacy cap/drop and slapstick
  // layers are retired: the new motif contains a gentle lid/opening accent.
  return [first]
 }
 if(def.id==='chimneySanta'){
  const line=(media.cues??def.cues??[]).find(x=>x.file==='audio/v34/santa-line.mp3')
  return line?[first,{...line,gain:line.gain*.64,pan:line.pan*.75}]:[first]
 }
 return [first]
}
