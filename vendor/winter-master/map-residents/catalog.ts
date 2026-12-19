import {dialogues41} from './dialogues-v41'
import {residentVoiceV66} from '../map-audio/ResidentVoiceV66'
import {friendsV65Shared} from './friends-v65'
import {friendsV68Shared} from './friends-v68'
import selectionV65 from './friends-v65-selection.json'
import {friendsV51Solos,friendsV51Shared} from './friends-v51'
import {friendsV52Solos,friendsV52Shared} from './friends-v52'
import v52Timings from './friends-v52-timing.json'
import friendsVoiceTimes from './friends-v51-timing.json'
export type UV=readonly [number,number]
const uv=(x:number,y:number):UV=>[x/1774,y/887]
export type ResidentId='malder'|'klyk'|'fazzy'|'proxy'|'serge'
export type Action='Idle'|'Walk'|'Sit'|'SitDown'|'Stand'|'Strum'|'StrumStanding'|'Smoke'|'Phone'|'Eat'|'Lift'|'Skate'|'Point'|'Nod'|'Gesture'
export type ResidentBeat={at:number;actor:ResidentId;action:Action;text?:string;sound?:string;voice?:string;prop?:string;pauseAfter?:number;delivery?:'speech'|'caption'|'reaction'}
export type ResidentScene={id:string;title:string;kind:'individual'|'shared'|'event';cast:readonly ResidentId[];duration:number;beats:readonly ResidentBeat[];final?:string}
export type ResidentRole={id:ResidentId;name:string;title:string;home:UV;trail:readonly UV[];scale:number;yaw:number;accent:string;idle:readonly Action[]}
export const residents:readonly ResidentRole[]=[
 {id:'malder',name:'Вова Малдер',title:'Лорд духоты',home:uv(870,753),trail:[uv(870,753),uv(873,760),uv(879,766)],scale:.35,yaw:-.58,accent:'#e5b981',idle:['Sit','Strum','Smoke','Nod','Point']},
 {id:'klyk',name:'Клык',title:'Главврач любовных отношений',home:uv(471,751),trail:[uv(471,751),uv(485,748),uv(492,752)],scale:.36,yaw:-.58,accent:'#ade1d9',idle:['Phone','Nod','Gesture']},
 {id:'fazzy',name:'Фаззи',title:'Архимаг Тархуна',home:uv(677,466),trail:[uv(677,466),uv(687,472),uv(691,479)],scale:.35,yaw:1.04,accent:'#abd986',idle:['Eat','Phone','Nod','Point']},
 {id:'proxy',name:'Макс Прокси',title:'Амбассадор завтрашнего дня',home:uv(1472,266),trail:[uv(1472,266),uv(1456,265),uv(1448,266)],scale:.37,yaw:.54,accent:'#f2ab83',idle:['Lift','Phone','Sit','Nod']},
 {id:'serge',name:'Серж',title:'Повелитель сладкого рейтинга',home:uv(1494,680),trail:[uv(1494,680),uv(1504,677),uv(1509,682),uv(1503,687),uv(1494,680)],scale:.34,yaw:.20,accent:'#d9b7ff',idle:['Skate','Eat','Phone','Gesture']},
]
export const roleById=Object.fromEntries(residents.map(v=>[v.id,v])) as Record<ResidentId,ResidentRole>
const b=(at:number,actor:ResidentId,action:Action,text?:string,sound?:string):ResidentBeat=>({at,actor,action,text,sound})
const i=(id:string,title:string,id0:ResidentId,duration:number,beats:readonly ResidentBeat[],final?:string):ResidentScene=>({id,title,kind:'individual',cast:[id0],duration,beats,final})
const legacyScenes:readonly ResidentScene[]=[
 i('malder-meta','Душный разбор','malder',14.85,[b(.3,'malder','Point','Вообще-то в Deadlock всё не так однозначно'),b(3.80,'malder','Gesture','Ты не понимаешь макро'),b(5.65,'malder','Point','Это не имба, это ты плохо играешь'),b(8.35,'malder','Point','Сейчас объясню, почему твой билд — мусор'),b(11.55,'malder','Nod','Это не душность, это аналитика')]),
 i('malder-guitar','Гитарное соло','malder',10.6,[b(.45,'malder','Strum',undefined,'guitar'),{...b(3.85,'malder','Nod','Буду лаять, как собака, только меня попроси'),voice:'malder-layat'}],'На бис пока обойдёмся гитарой'),
 i('malder-conference','Аналитическая конференция','malder',6.9,[b(.48,'malder','Point','Разбор пока только вводный','tablet'),b(3,'malder','Gesture','Подробности после короткого вступления')],'Конференция продлена ещё на 40 минут'),
 i('klyk-consult','Срочная консультация','klyk',11,[{...b(.38,'klyk','Nod','Ничего. Нормально.'),voice:'klyk-normalno'},b(2.3,'klyk','Phone',undefined,'phone'),b(3.34,'klyk','Phone','Ща я с малышкой на телефоне'),b(6.72,'klyk','Nod','Приём переносится')],'Приём перенесён на неопределённый срок'),
 i('klyk-voice','Приглашение в игру','klyk',12.4,[b(.5,'klyk','Phone','Ща, ребят, минутку'),b(3.24,'klyk','Nod','Да, я сейчас зайду','join'),b(6.12,'klyk','Phone','Погодите, я микрофон выключу'),b(9.58,'klyk','Nod',undefined,'mute')],'Клык присоединился. Клык недоступен'),
 i('klyk-miracle','Новогоднее чудо','klyk',13.2,[b(.32,'klyk','Gesture',undefined,'miracle'),b(2.32,'klyk','Phone',undefined,'phone'),b(3.29,'klyk','Phone','Да-да, я вас слышу'),b(5.77,'klyk','Phone','Ща я с малышкой на телефоне'),b(8.81,'klyk','Phone','Ща договорю и вернусь')],'Чудо отменено'),
 i('fazzy-iq','Режим 300 IQ','fazzy',7.3,[{...b(.52,'fazzy','Point','Я прочитал в чате.','formula'),voice:'fazzy-prochital'},b(3.83,'fazzy','Gesture','Я тебе сейчас объясню, почему ты неправ')]),
 i('fazzy-sign','Спор с табличкой','fazzy',6.5,[b(.3,'fazzy','Point','Тут уже в заголовке ошибка'),b(2.5,'fazzy','Gesture','Давай начнём с определения')],'Аргументы оппонента исчерпаны'),
 i('fazzy-tarragon','Священный тархун','fazzy',6.6,[b(.8,'fazzy','Eat',undefined,'bottle'),b(2.2,'fazzy','Gesture','Интеллект временно повышен','formula')]),
 i('proxy-workout','Легендарная тренировка','proxy',7,[b(.65,'proxy','Lift',undefined,'weight'),b(2.58,'proxy','Sit','На сегодня достаточно','rest')],'Тренировка завершена. Восстановление — 72 часа'),
 i('proxy-flirt','Мастер обольщения','proxy',6.6,[b(.7,'proxy','Nod','Привет'),b(2.5,'proxy','Gesture',undefined,'roundlost'),b(3.35,'proxy','Sit','Да она просто не мой типаж')]),
 i('proxy-career','Карьерный режим','proxy',6.6,[b(.51,'proxy','Phone','Так, вакансии…'),b(2.50,'proxy','Gesture',undefined,'game')],'Карьерный режим перенесён на следующий сезон'),
 i('proxy-football','Футбольный эксперт','proxy',6.6,[b(.6,'proxy','Point',undefined,'tablet'),b(1.8,'proxy','Gesture','Почему тренер опять не закрыл этот фланг?')]),
 i('serge-rank','Рейтинговый каток','serge',6.8,[b(.6,'serge','Skate',undefined,'skate'),{...b(2.4,'serge','Gesture','+25 рейтинга','rank'),delivery:'caption'},b(3.8,'serge','Nod','Мог бы лучше')]),
 i('serge-sweet','Сладкий буст','serge',7.5,[b(.45,'serge','Eat',undefined,'delivery'),{...b(2.1,'serge','Gesture','Скорость реакции: +150%','rank'),delivery:'caption'},{...b(3.75,'serge','Gesture','Концентрация: +200%. Калории не обнаружены'),delivery:'caption'}]),
 i('serge-business','Московский бизнесмен','serge',10.3,[b(.4,'serge','Phone',undefined,'delivery'),b(1.2,'serge','Phone','Продажи продажами, а рейтинг сам себя не поднимет','rank'),{...b(5.85,'serge','Nod','Что думаешь вообще по этому поводу?'),voice:'serge-chto-dumaesh'}]),
 i('serge-top','Даже здесь потеет','serge',6.8,[b(.5,'serge','Skate',undefined,'skate'),b(3,'serge','Gesture',undefined,'rank')],'ТОП-1 ЗИМНЕЙ СТОЛИЦЫ'),
 ...dialogues41,
]
const voiceTimes:Record<string,number>={...friendsVoiceTimes,...v52Timings}
function withVoiceTiming(s:ResidentScene):ResidentScene{
 let cursor=-1,shift=0,previous=-1
 const beats=s.beats.map((b,index)=>{
  const rec=residentVoiceV66(s.id,index)
  const authored=b.at+shift
  const at=Math.round(Math.max(authored,previous+.05,b.voice?cursor+(.30):previous+.05)*1000)/1000
  shift+=at-authored;previous=at
  if(b.voice)cursor=at+(b.sound?.065:0)+(rec?.seconds??voiceTimes[b.voice]??1.4)
  return {...b,at,...(b.text?.includes('Сученыш')?{text:b.text.replaceAll('Сученыш','Сучёныш')}:{})}
 })
 return {...s,beats,duration:Math.round(Math.max(s.duration+shift,cursor+.62,previous+.46)*1000)/1000}
}
const retainedV65=new Set<string>(selectionV65.keep)
const shortenedV65=selectionV65.revise as Readonly<Record<string,{end:number;keep:number[];title?:string}>>
const retainedLegacy=legacyScenes.flatMap<ResidentScene>(s=>{
 const edit=Object.hasOwn(shortenedV65,s.id)?shortenedV65[s.id]:undefined
 if(!edit)return retainedV65.has(s.id)?[s]:[]
 // Preserve authored beat indices for original voice cue routing.
 return [{...s,title:edit.title??s.title,final:undefined,duration:edit.end,
  beats:s.beats.flatMap<ResidentBeat>((beat,index)=>edit.keep.includes(index)?[beat]:
   index<Math.max(...edit.keep)?[{at:beat.at,action:'Idle',actor:beat.actor}]:[])}]
})
const scheduledLegacy=[...friendsV51Shared,...friendsV52Shared].filter(s=>retainedV65.has(s.id)).map(withVoiceTiming)
export const scheduledShared=[...friendsV65Shared,...scheduledLegacy,...friendsV68Shared]
const manual=[...friendsV51Solos,...friendsV52Solos].filter(s=>retainedV65.has(s.id)).map(withVoiceTiming)
export const scenes:readonly ResidentScene[]=[...retainedLegacy,...manual,...scheduledShared].map(scene=>{
 if(!scene.beats.some((_,i)=>Boolean(residentVoiceV66(scene.id,i))))return scene
 return {...scene,beats:scene.beats.map((b,i)=>{
  const take=residentVoiceV66(scene.id,i)
  return take?{...b,text:take.caption}:b
 })}
})
export const sceneById=Object.fromEntries(scenes.map(v=>[v.id,v])) as Record<string,ResidentScene|undefined>
export const solos=Object.fromEntries(residents.map(r=>[r.id,manual.filter(s=>s.cast[0]===r.id)])) as Record<ResidentId,ResidentScene[]>
export const shared=scenes.filter(s=>s.kind==='shared')
export const ids=residents.map(x=>x.id)
/** Five steps at the foot of the trophy terrace, separate from the route arc. */
export const meetingPoint:UV=uv(921,554)
export const meetingSpots:Record<ResidentId,{at:UV;entry:UV;yaw:number}>={
 malder:{at:uv(875,560),entry:uv(868,563),yaw:.96},
 klyk:{at:uv(898,554),entry:uv(887,567),yaw:.44},
 fazzy:{at:uv(921,551),entry:uv(918,566),yaw:.08},
 proxy:{at:uv(945,555),entry:uv(956,568),yaw:-.42},
 serge:{at:uv(970,562),entry:uv(977,564),yaw:-.92},
}
