/** V6.3 resident acting keys. Screen-plane radians; translations relative to atlas height. */
export type ActingId='malder'|'klyk'|'fazzy'|'proxy'|'serge'
export type ActingTier='hover'|'micro'|'ambient'|'rare'
export type ActingChannel=keyof typeof CHANNELS
export type ActingPose=Float32Array
export type ActingClip={id:string;label:string;resident:ActingId;tier:ActingTier;duration:number;weight:number;cue?:string;keys:readonly [number,ActingPose][]}
export const CHANNELS={t:0,h:1,l:2,r:3,f:4,g:5,L:6,R:7,S:8,T:9,x:10,y:11,w:12,j:13,k:14,p:15,e:16,c:17,d:18,n:19,v:20,b:21,q:22,o:23,z:24,u:25,s:26,i:27,m:28} as const
const N=Object.keys(CHANNELS).length
export const newActingPose=()=>new Float32Array(N)
function key(spec:string):ActingPose{
 const p=newActingPose()
 for(const field of spec.trim().split(/\s+/)){
  if(!field)continue
  const idx=CHANNELS[field[0] as ActingChannel],value=Number(field.slice(1));if(idx===undefined||!Number.isFinite(value))throw new Error('Bad acting channel: '+field)
  p[idx]=value
 }
 return p
}
export const IDLE:Record<ActingId,ActingPose>={
 malder:key('t-.085 h.061 x-.022 y.010 l.08 r-.15 f.12 g-.13 L-.10 R.042 S.11 T-.055 c1 d.90 n-.070 w.025'),
 klyk:key('t.055 h-.111 x.014 y-.006 l.33 f.54 r.23 g.35 L.030 R-.11 S-.04 T.12 p1 e1'),
 fazzy:key('t-.073 h.109 x-.011 y-.017 l-.52 f-1.42 r.43 g1.27 L.038 R.065 S-.055 T-.065'),
 proxy:key('t.114 h.096 x.025 y.012 s-.021 l-.36 r.41 f-.08 g.22 L-.045 R.105 S.11 T-.082'),
 serge:key('t-.144 h.093 x-.017 y.030 s-.018 l-.31 r.22 f-.37 g.40 L.166 R-.18 S-.24 T.225'),
}
const rows:ActingClip[]=[]
function author(resident:ActingId,src:string){
 for(const row of src.trim().split('\n')){
  const [id,label,kind,seconds,prob,cue,...body]=row.trim().split('|');
  const tier=({H:'hover',M:'micro',A:'ambient',R:'rare'} as const)[kind as 'H'|'M'|'A'|'R'];
  if(!tier)throw new Error('Bad acting tier: '+kind)
  const keys:[number,ActingPose][]=[[0,key('')]]
  for(const beat of body){const [t,...rest]=beat.trim().split(/\s+/),n=Number(t);if(!Number.isFinite(n)||n<=keys.at(-1)![0]||n>=1)throw new Error('Bad acting beat: '+id);keys.push([n,key(rest.join(' '))])}
  keys.push([1,key('')]);rows.push({id:resident+'-'+id,label,resident,tier,duration:Number(seconds),weight:Number(prob),cue:cue||undefined,keys})
 }
}
export function sampleActing(clip:ActingClip,phase:number,out:ActingPose){
 const t=Math.max(0,Math.min(1,phase));let i=0
 while(i<clip.keys.length-2&&t>clip.keys[i+1][0])i++
 const [a,p]=clip.keys[i],[b,q]=clip.keys[i+1],u=(t-a)/(b-a),v=u*u*(3-2*u)
 for(let k=0;k<N;k++)out[k]=p[k]+(q[k]-p[k])*v
 return out
}
export {rows as ACTING}
author('malder',`
horns|Рокерская коза|H|1.42|1|horns|.22 t.039 g.15 d-.45|.49 r-.38 g-1.42 h-.09 d-.90 n.12 j.48|.64 r-.36 g-1.40 h-.07 d-.9 n.12 j.65|.80 r-.22 g-.55 d-.65 n.06
smirk|Самодовольная ухмылка|H|1.55|1||.24 h.077 t-.027 k.60|.49 h-.15 t-.042 j.58 x-.011|.72 h-.106 j.49 w.053|.86 h.045 k.68
riff|Ответный аккорд|H|1.31|1|strum|.22 h.07 t.045 n.119|.39 h-.07 t-.12 n-.061 d-.08|.53 h-.025 t.035 n.069 d-.11|.74 h.04 t-.05 n-.035|.86 h.065 n.027
brow|Вскинутая бровь|H|1.20|.9||.24 h.046 x.007 k.63|.50 h-.119 m.83 t-.025 x-.009|.68 h-.10 m.52 k.12|.86 h.025 k.80
tune|Настраивает струны|M|2.20|1.25|strum|.22 h.09 t.05 n.09|.46 h.13 t.08 n.13 d-.14|.61 h.074 t.037 n.082|.73 h.097 n.095|.88 h.028 n.02
hair|Поправляет волосы|M|2.45|1|hair|.20 t.04 g.04 d-.32|.48 r-.43 g-1.28 h-.20 w.18 d-.88 n.10|.63 r-.45 g-1.06 h-.14 w.22 d-.84|.84 h.09 w-.11 d-.50
solo|Гитарное соло|A|4.65|1.25|strum|.13 h.11 t.071 n.15|.30 h-.12 t-.153 n-.20 x-.019|.46 h.06 t.06 n.14 x.014|.58 h-.11 t-.118 n-.17|.71 h.03 t.06 n.08|.82 h-.135 n-.11 j.55|.92 h.06 n.06
smoke|Молча затягивается|A|4.55|.65|cigarette|.18 t.077 h.06 d-.35|.41 h-.09 r-.31 g-1.37 d-.90 v.97 n.11|.57 h-.12 r-.28 g-1.38 d-.9 v1|.71 h-.17 t-.044 r-.22 g-.65 d-.75 v.90 u.43|.86 h.05 d-.48 v.52
explain|Затевает спор|A|3.80|.94||.17 t.09 h.07 d-.40|.35 t-.079 h-.105 r-.55 g-.48 d-.88 u.76|.48 t.03 h.044 r-.27 g-.87 d-.86 u.20|.63 t-.069 h-.13 r-.62 g-.30 d-.9 u.85|.77 t.036 h.033 r-.20 d-.52 u.25
shirt|Показывает футболку Кабо-Верде|A|3.30|.78|shirt|.18 t.067 h.07 d-.30 c-.25|.44 x-.026 t-.077 h.12 l-.55 f-.94 r.46 g.93 d-.9 c-1 n.20|.63 x-.022 t-.059 h-.113 l-.48 f-1.00 r.48 g1.03 d-.90 c-1 j.60|.81 h.04 l-.17 r.14 d-.55 c-.61
goal|Празднует гол|R|3.36|1||.17 t.082 h.08 y.022 s-.054 d-.56 c-.42|.34 t-.1 h-.13 y-.022 l.55 r-.60 f.91 g-.97 d-.9 c-1 j.93|.54 t.05 h.11 y.015 l.32 r-.36 f.80 g-.80 d-.9 c-1 j.70|.70 h-.095 r-.41 g-.86 d-.8 c-.81 j.79|.89 h.035 d-.39 c-.38
laugh|Злорадно смеётся|R|2.83|.72||.16 h.107 y.023 s-.057 k.42|.33 h-.148 y-.013 j.96 w.08|.46 h.070 y.019 s-.040 j.67|.62 h-.106 y-.019 j.84 w.13|.78 h.058 y.011 j.39 w-.04
`)
author('klyk',`
mute-mic|Прикрывает микрофон|H|1.39|1||.22 h.062 r-.08 g.13|.45 t-.048 h-.079 r-.62 g-1.28 e-.30 x-.013|.67 t-.046 h-.07 r-.62 g-1.23 e-.27 k.29|.85 t.024 r-.24 g-.52 e-.14
wave|Машет свободной рукой|H|1.63|1||.22 t.06 h.057 r.10 g.15|.42 t-.044 h-.073 r-.88 g-.72|.54 r-.85 g-.43 j.55|.69 r-.90 g-.87 h-.03 j.35|.83 r-.47 g-.44
smile|Улыбается в ответ|H|1.24|1||.18 h.071 k.50|.43 t.037 h-.092 j.72|.65 h-.068 j.55|.85 h.014 k.48
minute|Показывает «одну минуту»|H|1.60|1|one|.20 h.05 t.024 r-.07|.45 h-.11 r-.54 g-1.12 t-.045|.70 h-.075 r-.53 g-1.10 k.40|.87 r-.22 g-.43
screen|Проверяет смартфон|M|2.55|1.25|phone|.19 h-.04 l.10 f.19 e-.28|.45 h.185 t.065 l-.64 f-.46 e-1|.63 h.176 t.060 l-.62 f-.44 e-1|.80 h.078 l-.33 f-.20 e-.64
collar|Поправляет стетоскоп|M|2.35|1|stethoscope|.20 h.085 r.09 g.16|.47 t.04 h.17 r.30 g.77 e-.10|.60 t.03 h.11 r.34 g.84|.80 r.13 g.36 h-.03
incoming|Замечает входящий звонок|A|3.25|1.15|phone|.16 h-.09 t-.045 k.57|.38 h.169 t.058 l-.72 f-.49 e-1|.51 h.14 l-.71 f-.47 e-1|.66 h-.16 t-.056 l.21 f.32 e-.17|.86 h-.055 j.57
message|Смеётся над сообщением|A|3.92|1|phone|.15 h.025 l-.25 f-.20 e-.65|.37 h.195 t.066 l-.64 f-.44 e-1|.50 h-.115 t-.052 l-.57 f-.39 e-1 j.91|.65 h.113 y-.018 l-.56 e-.97 j.69|.81 h-.067 l-.34 e-.55 j.52
pacing|Переступает во время разговора|A|3.82|1||.16 t-.052 h.062 x-.020 L.10 R-.02 S-.12|.34 t.066 h-.067 x.030 L-.10 R.10 S.15 T-.10|.53 t-.064 h.077 x-.026 L.12 R-.06 S-.17 T.11|.73 t.048 h-.032 x.020 L-.05 R.11 S.08 T-.16|.88 t-.03 x-.011
pocket|Убирает и снова достаёт телефон|A|4.20|.75|phone|.14 h.079 t.040 l-.14 e-.34|.36 h.148 t.079 l-.64 f-.60 e-1 p-.34|.54 h.067 t.052 l-.41 f-.62 p-1 e-1|.72 h.136 l-.64 f-.49 p-.53 e-1|.89 h-.067 l.13 f.16 e-.26
bad-call|Обрывают звонок на полуслове|R|3.15|.83|phone|.18 h-.113 k.57 t-.035|.42 h.184 t.126 l-.61 f-.49 e-1 u.69|.55 h.163 l-.70 f-.39 e-1 r-.33 g-.57 u.23|.73 h-.113 t-.077 l.10 f.18 r-.26 g-.42 e-.31
`)
author('fazzy',`
glasses|Поправляет очки|H|1.38|1||.22 h.084 l.22 f.40|.43 t.035 h-.071 l.78 f1.73 i.88|.61 h-.08 l.75 f1.69 i.72|.81 h.035 l.31 f.78
flash|Аниме-блик на очках|H|1.56|1|lens|.22 h.089 t.041|.45 h-.121 t-.076 i1 k.25|.57 h-.107 t-.064 i.69|.81 h-.032 i.17
brow|Недоверчиво вскидывает бровь|H|1.32|1||.22 h.046 k.59|.46 h-.173 m.88 t.035|.66 h-.132 m.56|.86 h.025 k.42
shake|Качает головой|H|1.76|1||.16 h.043 t.04|.32 h-.17 t.02|.48 h.15 t-.02|.64 h-.13 x-.009|.81 h.06 t.03
sigh|Мысленно перепроверяет расчёт|M|2.23|1||.19 h-.04 t.045 k.35|.41 h.17 t.083 s-.023|.60 h.13 t.03 s-.019|.79 h-.058 t-.036 i.24
pelmeni|Ест пельмени|A|4.50|1.24|pelmeni|.16 t.064 h.077 l.58 f1.16 r-.25 g-.62|.37 t.06 h.052 l.53 f1.05 r-.21 g-.77 q.96|.53 h-.111 r-.94 g-1.10 l.55 f1.15 q.96 u.55|.66 h.084 r-.39 g-.68 q.93 k.50|.82 r-.24 g-.51 q.63
soda|Пьёт тархун|A|4.02|1.10|soda|.17 t.072 h.101 l.57 f1.12|.37 h.10 l.51 f1.06 b.88|.54 t-.049 h-.12 l.91 f2.20 b1|.68 h-.066 l.86 f2.03 b1|.82 h.079 l.58 f1.20 b.64
atlas|Изучает карту Европы|A|4.72|1|map|.16 t.074 h.085 l.45 r-.43 f.91 g-.85|.37 t.117 h.173 l.56 r-.58 f1.04 g-1.25 i.28|.54 h.114 l.59 r-.58 f.94 g-1.21 i.47|.70 h.20 l.53 r-.67 f.97 g-1.16|.88 h.088 l.39 r-.36 f.65 g-.63
furious|Молча возмущается|A|3.28|.8||.17 t.083 h.072 f-.12 g.09|.37 t-.117 h-.139 l1.08 r-.94 f2.16 g-2.26 u.79|.49 t.075 h.08 l.85 r-.78 f1.85 g-1.91 u.31|.63 t-.094 h-.124 l1.2 r-1.18 f2.20 g-2.30 u.86|.82 h.05 l.35 r-.33 f.70 g-.67
strategy|Рисует стратегию в воздухе|A|4.03|.92|strategy|.18 h.13 t.079 r-.44 g-1.18|.36 h-.05 t-.059 r-.92 g-1.77 i.45|.49 h.086 r-.76 g-1.54 i.60|.64 h-.11 t-.027 r-1.08 g-1.83 i.71|.81 h.057 r-.42 g-.71
mistake|Аниме-реакция на промах|R|3.29|.95|lens|.18 h.083 t.079 x.007|.37 h-.20 t-.117 x-.027 i1 l.52 f1.37|.57 h.15 t.11 i.57 l.35 f.7 u.60|.69 h-.13 t-.066 j.59 r-.63 g-1.37|.83 h.037 i.21
`)
author('proxy',`
sigh|Театрально вздыхает|H|1.78|1||.23 t-.059 h-.095 y-.011 s.021|.53 t.13 h.16 y.020 s-.045 u.48|.67 t.109 h.137 s-.038|.84 h.040 t.038
stomach|Хватается за живот|H|1.69|1||.22 t-.046 h-.034 y-.013|.48 t.169 h.14 l-.45 f-.74 r.41 g.79 y.017|.65 t.140 h.14 l-.49 f-.78 r.38 g.76 s-.032|.84 t.07 h.06 l-.18 f-.31
wave|Устало машет|H|1.59|1||.18 h.06 l.16 f.20|.38 t.043 h.14 l.72 f.67|.54 l.74 f.38|.66 l.70 f.69 h.079|.84 l.35 f.24 k.28
thumb|Обречённый большой палец вверх|H|1.67|1|thumb|.20 t.031 h.09 y.006|.43 t-.057 h.15 l.36 f1.18|.68 t-.045 h.14 l.37 f1.18 k.57|.86 t.023 h.05 l.14 f.55
headset|Поправляет наушники|M|2.42|1.11||.18 t.049 h.09 l.11 f.29|.44 t-.043 h-.104 l.75 f1.30|.62 t.027 h.09 l.66 f1.41|.82 l.23 f.58 k.62
rest|Уже мысленно сел отдыхать|M|2.83|.99||.20 h-.075 s.026 y-.011|.49 h.155 s-.053 y.024 t.151 x.016 L.065 T-.097|.65 h.149 s-.044 t.138|.84 h.057 t.07 y.009
curl|Один подъём гантели|A|4.12|1.21|dumbbell|.17 t.078 h.081 l-.17 f-.14 o.86|.33 t.052 l.31 f.66 o.96|.49 t-.066 h-.097 l.50 f1.22 o1 u.55|.57 t-.063 l.50 f1.17 o1|.74 t.064 h.088 l.06 f.27 o1|.88 t.108 h.12 l-.12 f-.18 o.50
pulse|Проверяет пульс|A|3.63|1||.18 h.045 l.11 f.05|.37 h.164 t.079 l-.35 f-.63 r.35 g.81|.56 h.16 t.073 l-.33 f-.61 r.32 g.86|.71 h-.071 t-.046 l-.27 r.22|.85 h.046 l-.16 f-.26
phone|Проверяет телефон|A|3.22|.81|proxy-phone|.20 t.044 h.058 r.16 g.29|.46 t.081 h.181 r.54 g.97 p.94|.64 t.059 h.165 r.52 g1.01 p.99|.85 h.072 r.26 g.51 p.55
celebrate|Имитирует футбольное празднование|R|4.28|.84||.14 t.116 h.15 y.028 s-.064 L.11 R-.14|.31 t-.112 h-.16 y-.023 l.78 r-.92 f.93 g-.96 j.83|.48 t.028 h.03 l.48 r-.52 f.77 g-.76 j.61|.64 t.061 h.121 y.013 l.29 r-.43 f.38 g-.41|.84 t.12 h.18 y.025 s-.042
spent|Драматически сдаётся|R|3.48|1||.20 t-.066 h-.096 y-.008|.43 x.031 t.20 h.19 y.047 s-.063 l-.32 r.32 f-.45 g.47 u.76|.63 x.026 t.173 h.16 y.042 s-.056 l-.28 r.31 u.53|.83 t.086 h.088 y.018
`)
author('serge',`
clap|Саркастически аплодирует|H|1.78|1||.18 t.047 h.035 l.36 r-.30 f.16 g-.17|.36 t-.07 h-.055 l-.44 r.48 f-.77 g.86 j.35|.48 l.25 r-.22 f-.15 g.16|.60 t-.064 h-.071 l-.48 r.49 f-.81 g.91 j.46|.74 l.23 r-.20 f-.17 g.12
approval|Показывает, что сойдёт|H|1.55|1|thumb|.21 t.07 h.064 r.07|.43 t-.055 h-.111 r-.56 g-.82 j.46|.63 t-.047 h-.087 r-.53 g-.85|.84 h.04 r-.24 g-.31
roll|Закатывает глаза|H|1.36|1||.20 h.085 t.057 k.46|.46 h-.173 t-.073 x-.017 m.94|.61 h-.14 m.54|.85 h.023 k.64
smile|Саркастически улыбается|H|1.38|1||.20 t.032 h.088|.42 t-.074 h-.123 j.76 x-.012|.69 h-.088 j.61|.85 h.036 k.52
edge|Переносит вес на ребро|M|2.51|1.15|rink-edge|.20 t.074 h-.035 x.017 L.024 R-.08 T.134|.46 t-.114 h.111 x-.036 L.172 R-.091 S-.21 T.10|.64 t-.097 h.086 x-.032 L.143 S-.18|.82 t.043 h.027 x.014
check|Проверяет доставку|M|2.98|1|parcel|.17 t.047 h.07 r.08 g.11|.39 t.091 h.174 r.48 g.81 z.97|.61 h.138 t.064 r.40 g.97 z1|.80 h-.049 r.21 g.39 z.64
glide|Скользит по катку|A|4.82|1.13|rink-glide|.13 t.09 x.024 y.02 L.12 R-.09 S-.114 T.16|.33 t-.14 x-.06 h.10 l-.16 r-.20 L.23 R-.17 S-.25 T.25|.49 t-.09 x-.047 L.16 R-.11 S-.18 T.15|.65 t.145 x.063 h-.09 l.24 r.22 L-.15 R.23 S.18 T-.25|.80 t.095 x.035 L-.09 R.15 S.10 T-.18|.91 t-.037 x-.014
head-hands|Хватается за голову|A|3.79|.92||.17 t.071 h.081 l-.14 r.16|.37 t-.09 h-.10 l.78 r-.82 f1.44 g-1.47 y.014 u.85|.57 t-.06 h.055 l.77 r-.79 f1.50 g-1.4 y.019 u.44|.72 h-.082 l.66 r-.68 f1.18 g-1.2 k.53|.87 h.05 l.29 r-.33 f.65 g-.64
candy|Угощается сладостями|A|3.63|.92|candy|.16 h.061 t.055 r.17 g.32 z.50|.36 h.123 t.10 r.43 g.83 z.97|.51 h-.075 t-.05 l.63 f1.32 r.43 g.8 z.96 u.53|.65 h.067 r.37 g.61 z.84 k.53|.84 h.04 l.23 f.48 z.48
rage|Горит из-за воображаемой катки|A|3.56|.92||.16 t.099 h.108 y.014|.35 t-.13 h-.15 x-.027 l.59 r-.93 f.84 g-1.09 u.96|.49 t.083 h.086 l.34 r-.65 f.68 g-.70 u.24|.61 t-.141 h-.136 l.77 r-.97 f1.05 g-1.25 u.95|.83 h.041 t.04 l.26 r-.31 f.43 g-.44
spin|Входит в поворот и тормозит|R|4.40|1|rink-turn|.15 t.111 h-.053 x.020 L.076 R-.113 S-.12 T.13|.32 t-.21 h.14 x-.056 y.022 l.27 r-.28 L.170 R-.20 S-.28 T.22|.53 t-.19 h.11 x-.031 L.121 R-.084 S-.18 T.18|.68 t.14 h-.12 x.045 L-.11 R.23 S.19 T-.22|.84 t.084 h-.049 x.024 y.014
victory|Победно поднимает руки|R|3.38|.81||.17 t.084 h.091 y.018 l-.21 r.20|.37 t-.10 h-.128 y-.022 l.99 r-1.04 f.77 g-.85 j.89|.55 t-.047 h-.081 l.84 r-.91 f.78 g-.74 j.79|.72 t.05 h.042 l.62 r-.61 f.65 g-.58|.85 t.027 h.069 l.26 r-.32
laugh|Не выдерживает и смеётся|A|2.90|.83||.16 t.067 h.081 x.013 k.53|.32 t-.09 h-.138 x-.021 j.95|.44 h.09 t.07 x.008 y.013 j.71|.59 t-.111 h-.14 x-.013 j.85|.80 h.031 t.026 j.38
`)
export const ACTING_REGISTRY=Object.fromEntries((Object.keys(IDLE) as ActingId[]).map(id=>[id,{hover:rows.filter(c=>c.resident===id&&c.tier==='hover'), micro:rows.filter(c=>c.resident===id&&c.tier==='micro'),ambient:rows.filter(c=>c.resident===id&&c.tier==='ambient'),rare:rows.filter(c=>c.resident===id&&c.tier==='rare') }])) as unknown as Record<ActingId,Record<ActingTier,readonly ActingClip[]>>
