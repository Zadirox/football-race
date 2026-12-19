import media from './friends-v68-takes.json'
import type {Action, ResidentBeat, ResidentId, ResidentScene} from './catalog'

type Take = {seconds:number; file:string}
const takes:Readonly<Record<string,Take>>=media
export const voiceTakeV68=(id:string)=>Object.hasOwn(takes,id)?takes[id]:undefined

type Line=readonly [ResidentId,Action,string|null,number,sound?:string]
type Draft={id:string;title:string;cast:readonly ResidentId[];beats:readonly Line[]}
const drafts:readonly Draft[]=[
 {id:'negotiations',title:'Переговоры',cast:['malder','klyk','fazzy','proxy','serge'],beats:[
  ['proxy','Gesture','Мужики, у меня есть предложение.',.15],
  ['serge','Nod','Нет.',.21],
  ['proxy','Gesture','Я ещё не сказал.',.16],
  ['serge','Gesture','А, ну извини. Давай.',.18],
  ['proxy','Point','В Валорант…',.15],
  // The existing meeting exit plays immediately after the final line.
 ]},
 {id:'concert',title:'Концерт',cast:['malder','fazzy'],beats:[
  ['malder','Strum',null,.94,'v65-guitar-tick'],
  ['fazzy','Gesture','А ты можешь…',.09],
  ['malder','Stand','Нет.',.22],
  ['malder','Strum',null,1.26,'v65-guitar-tick'],
 ]},
]
const round=(n:number)=>Math.round(n*1000)/1000
export const friendsV68Shared:readonly ResidentScene[]=drafts.map(row=>{
 let cursor=.42
 let spoken=0
 const beats:ResidentBeat[]=row.beats.map(([actor,action,text,pauseAfter,sound])=>{
  const base:ResidentBeat={at:round(cursor),actor,action,...(sound?{sound}:{})}
  if(!text){cursor+=.18+pauseAfter;return base}
  const voice='v68-line-'+row.id+'-'+String(spoken++).padStart(2,'0')
  const take=voiceTakeV68(voice)
  cursor+=(take?.seconds??Math.max(1.05,Math.min(3.2,.65+text.length*.052)))+pauseAfter
  return take?{...base,text,voice,pauseAfter,delivery:'speech'}:{...base,text,delivery:'caption'}
 })
 return {id:'v68-shared-'+row.id,title:row.title,kind:'shared',cast:row.cast,beats,duration:round(cursor+.18)}
})
