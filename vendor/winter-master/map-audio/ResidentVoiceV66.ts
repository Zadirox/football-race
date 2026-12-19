import data from './ResidentVoiceV66.json'
type VoiceTake={ readonly seconds:number; readonly file:string; readonly caption:string }
// IDs are authored scene/beat pairs, never generated from displayed text.
const takes=data as Readonly<Record<string,VoiceTake>>
export const residentVoiceV66=(scene:string,beat:number):VoiceTake|undefined=>{
 const key=scene+':'+beat
 return Object.hasOwn(takes,key)?takes[key]:undefined
}
