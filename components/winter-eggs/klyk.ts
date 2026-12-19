// @ts-nocheck - verbatim Master artwork (eight-trials 2.2.0). Type-level tightening would edit accepted art.\r\nimport type {EggCue} from './types'

export type KlykTimes={
 warningsAt:readonly [number,number,number];ringAt:number;pickupAt:number;voiceAt:number;revealAt:number;statAt:readonly [number,number,number,number,number,number];countdownAt:number;finalAt:number;reactionAt:number;duration:number
}
export type KlykConfig={
 title:string;name:string;epithet:string;rarity:string;phrase:string;caller:string;finale:string;closing:string
 stats:readonly string[];warnings:readonly string[];portrait:string|null;originalPortrait?:string;times:KlykTimes;cues:readonly EggCue[]
}
export const DEFAULT_KLYK_TIMES:KlykTimes={warningsAt:[2.9,4.25,5.65],ringAt:18.05,pickupAt:19.03,voiceAt:19.24,revealAt:7.45,statAt:[9.1,10.68,12.28,13.89,15.51,17.13],countdownAt:17.62,finalAt:22.52,reactionAt:21.86,duration:24}
export const DEFAULT_KLYK:KlykConfig={
 title:'Клык, который украл Рождество',name:'Клык Морозович',epithet:'Человек, укравший Рождество раньше Гринча.',rarity:'ЗАКРЫТОЕ ДОСЬЕ № 847',
 phrase:'Ща я с малышкой на телефоне',caller:'Малышка',
 closing:'Гринч официально признал своё поражение',
 finale:'Рождество будет возвращено после завершения телефонного разговора.',
 stats:['Украдено подарков: 847','Пропущено звонков от друзей: 999+','Продолжительность разговора с малышкой: 184 часа','Доступность для друзей: 0%','Уровень новогодней угрозы: критический','Местонахождение: на телефоне'],
 warnings:['Рождество украдено','Гринч не является главным подозреваемым','Открывается секретное досье виновника'],
 portrait:null,times:DEFAULT_KLYK_TIMES,cues:[],
}
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{}
const string=(v:unknown,f:string,n=160)=>typeof v==='string'&&v.trim()?v.trim().slice(0,n):f
const number=(v:unknown,f:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,typeof v==='number'&&Number.isFinite(v)?v:f))
function strings(v:unknown,base:readonly string[]){return base.map((value,i)=>string(Array.isArray(v)?v[i]:null,value))}
const asset=(s:unknown,ext:RegExp)=>typeof s==='string'&&s.length<160&&/^(?:[\w-]+\/)*[\w-]+\.[a-z0-9]+$/i.test(s)&&ext.test(s)?s:null
export function normalizeKlyk(raw:unknown):KlykConfig {
 const cfg=record(raw),t=record(cfg.times), d=DEFAULT_KLYK_TIMES
 const w=Array.isArray(t.warningsAt)?t.warningsAt:[]
 const warn0=number(w[0],d.warningsAt[0],.25,4)
 const warn1=number(w[1],d.warningsAt[1],warn0+.40,6)
 const warn2=number(w[2],d.warningsAt[2],warn1+.40,8)
 const revealAt=number(t.revealAt,d.revealAt,warn2+.35,12)
 const stats=Array.isArray(t.statAt)?t.statAt:[]
 const seq=(i:number,min:number)=>number(stats[i],d.statAt[i],min,14+i*2)
 const s0=seq(0,revealAt+.6),s1=seq(1,s0+.36),s2=seq(2,s1+.36),s3=seq(3,s2+.36),s4=seq(4,s3+.36),s5=seq(5,s4+.36)
 const countdownAt=number(t.countdownAt,d.countdownAt,s5+.32,22)
 const ringAt=number(t.ringAt,d.ringAt,countdownAt+.35,25)
 const pickupAt=number(t.pickupAt,d.pickupAt,ringAt+.38,27)
 const voiceAt=number(t.voiceAt,d.voiceAt,pickupAt+.10,29)
 const reactionAt=number(t.reactionAt,d.reactionAt,voiceAt+1.30,31)
 const finalAt=number(t.finalAt,d.finalAt,reactionAt+.35,32)
 const duration=number(t.duration,d.duration,finalAt+1.20,35)
 const times:KlykTimes={warningsAt:[warn0,warn1,warn2],ringAt,pickupAt,voiceAt,revealAt,statAt:[s0,s1,s2,s3,s4,s5],countdownAt,finalAt,reactionAt,duration}
 const point=(key:unknown)=>{
  if(typeof key!=='string')return null
  const all=times as unknown as Record<string,unknown>
  if(/^stat[1-6]At$/.test(key))return times.statAt[Number(key[4])-1]
  return Object.hasOwn(all,key)&&typeof all[key]==='number'?all[key] as number:null
 }
 const cues:EggCue[]=Array.isArray(cfg.cues)?cfg.cues.slice(0,12).flatMap(entry=>{
  const c=record(entry), file=asset(c.file,/\.(?:mp3|wav|ogg)$/i)
  if(!file||!(/^(?:grinch\/klyk|sounds\/grinch)\//).test(file))return []
  const sync=point(c.sync)
  const at=number(sync??c.at,0,0,duration)
  if(at>=duration-.065)return []
  const stop=point(c.stopAt)??duration
  if(stop-at<.065)return []
  const length=number(c.length,stop-at,.065,stop-at)
  return [{file,at,length,gain:number(c.gain,1,0,1.3),pan:number(c.pan,0,-1,1)}]
 }):[]
 const validPortrait=asset(cfg.portrait,/\.(?:webp|png|jpe?g)$/i)
 const originalPortrait=asset(cfg.originalPortrait,/\.(?:webp|png|jpe?g)$/i)
 return {...DEFAULT_KLYK,...Object.fromEntries((['title','name','epithet','rarity','phrase','caller','finale','closing'] as const).map(k=>[k,string(cfg[k],DEFAULT_KLYK[k])])),
  warnings:strings(cfg.warnings,DEFAULT_KLYK.warnings),stats:strings(cfg.stats,DEFAULT_KLYK.stats),
  portrait:validPortrait?.startsWith('grinch/klyk/')?validPortrait:null,originalPortrait:originalPortrait?.startsWith('grinch/klyk/')?originalPortrait:undefined,times,cues}
}
