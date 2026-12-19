import rows from './friends-v52-playable.json'
import times from './friends-v52-timing.json'
import type {Action, ResidentBeat, ResidentId, ResidentScene} from './catalog'
type Direction={id:string;speaker:ResidentId;text:string;style:string;scene?:string;title?:string;beat?:number;pauseAfterMs:number}
const script=rows as Direction[]
const actions:Record<string,Action>={boast:'Gesture',skeptical:'Nod',deadpan:'Point',dry:'Nod',casual:'Nod',urgent:'Gesture',tilt:'Gesture',frustrated:'Gesture',weary:'Sit',sarcastic:'Nod',accusatory:'Point',serious:'Point'}
const props:Record<string,string>={charity:'rematch-score',coup:'campaign-war-map',dumbbell:'dumbbell',dessert:'dessert',cape:'cape-verde-shirt',prescription:'training-mannequin',pings:'match-panel',conference:'open-tablet',gilticus:'open-tablet',shortcut:'delivery-bag'}
function spoken(row:Direction,at:number,prop?:string):ResidentBeat{
 const action=actions[row.style]??'Gesture'
 return {at,voice:row.id,actor:row.speaker,text:row.text,action,delivery:'speech',pauseAfter:row.pauseAfterMs/1000,...(prop?{prop}:{})}
}
const soloProps:Record<string,string>={
 'v52-solo-malder-01':'rematch-score','v52-solo-klyk-01':'training-mannequin','v52-solo-klyk-03':'phone-ring',
 'v52-solo-fazzy-01':'campaign-war-map','v52-solo-fazzy-02':'potato-crate','v52-solo-proxy-01':'dessert',
 'v52-solo-proxy-02':'dumbbell','v52-solo-proxy-03':'rashford-scarf','v52-solo-serge-01':'match-panel',
}
const reactionAfter:Readonly<Record<string,ResidentId>>={
 'v52-solo-malder-01':'malder','v52-shared-dumbbell-01':'proxy','v52-shared-pings-03':'serge',
}
function reaction(row:Direction,at:number):ResidentBeat[]{
 const actor=reactionAfter[row.id]
 if(!actor)return []
 const voice='v52-reaction-'+actor
 return Object.hasOwn(times,voice)?[{at,voice,actor,action:actor==='proxy'?'Sit':'Nod',delivery:'reaction',pauseAfter:.36}]:[]
}
const soloTitles:Record<string,string[]>={
 malder:['Благотворительный матч','Макс, а когда отдыхать?','Объяснение для своих'],
 klyk:['Консилиум','Неволшебник','Начинайте без меня'],
 fazzy:['Государственный переворот','Картофельная ЧС','Захвати Европу'],
 proxy:['Сил на Valorant','Моральная тренировка','Запомните этот день'],
 serge:['Ты с картой знаком?','Помощь населению','Спасибо за катку'],
}
export const friendsV52Solos:readonly ResidentScene[]=script.filter(row=>!row.scene).map(row=>{
 const [,,actor,ordinal]=row.id.split('-')
 return {id:row.id,title:soloTitles[actor]?.[Number(ordinal)-1]??'Реплика',kind:'individual',cast:[row.speaker],duration:1.55,
  beats:[spoken(row,.44,soloProps[row.id]),...reaction(row,.98)]}
})
const groups=new Map<string,Direction[]>()
for(const row of script)if(row.scene){const group=groups.get(row.scene)??[];group.push(row);groups.set(row.scene,group)}
export const friendsV52Shared:readonly ResidentScene[]=[...groups].map(([key,rows])=>{
 const slug=key.replace(/^v52-shared-/,'')
 const beats=rows.sort((a,b)=>(a.beat??0)-(b.beat??0)).flatMap((row,i)=>[spoken(row,.4+i*.48,i===0?props[slug]:undefined),...reaction(row,.68+i*.48)])
 return {id:'v52-shared-'+slug,title:rows[0].title??'Встреча друзей',kind:'shared',cast:[...new Set(beats.map(b=>b.actor))],beats,duration:1.16+beats.length*.48}
})
