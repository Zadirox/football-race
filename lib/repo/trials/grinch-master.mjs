// FR-FINAL-2026-12-12 · eight-trials/2.2.0
// games/grinch.js SHA-256: 79d0767581f1ea01c717c0a06f111d8b571de5617666a5a4c4551a4592f255e2
// service.js SHA-256: 0145995c594a12c1c2c7bc84dafbaf814e1f4b43ae0671eb69a476c273015280
// Generator and state transitions copied from Master. Rendering and browser storage stay outside the server.
export function seeded(seed){
 let x=2166136261;
 for(const c of String(seed)){x=Math.imul(x^c.codePointAt(0),16777619)>>>0;}
 return ()=>{x=(x+0x6d2b79f5)|0;let t=Math.imul(x^(x>>>15),1|x);
 t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
}

const palette=[['красный','Красный','#f27878'],['зелёный','Зелёный','#91d5a5'],['синий','Синий','#89baf2'],['фиолетовый','Фиолетовый','#c4a0f4']]
const byColor=Object.fromEntries([...palette,['золотой','Золотой','#f3c277'],['серебряный','Серебряный','#d1dce4']].map(([key,title,hex])=>[key,{title,hex}]))
const labels={gift:'Подарок',phone:'Телефон',sack:'Мешок',card:'Открытка',bauble:'Игрушка',foot:'Следы',bell:'Колокольчик',key:'Ключ',ribbon:'Лента'}

const shuffle=(xs,rng)=>{const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const span=(ms,cfg)=>Math.max(1,Math.round(ms*(Number.isFinite(cfg?.time)&&cfg.time>0?cfg.time:1)))
const clues=['card','bauble','foot','bell','key','ribbon']
const neighbors=[
 {offset:-1,allows:i=>i%4>0,label:'слева от'},
 {offset:1,allows:i=>i%4<3,label:'справа от'},
 {offset:-4,allows:i=>i>=4,label:'над'},
 {offset:4,allows:i=>i<8,label:'под'},
]
const countLabels={'красный':'красных','зелёный':'зелёных','синий':'синих','фиолетовый':'фиолетовых'}
function start(rng,cfg){
 const mode=Math.floor(rng()*3)
 const countColor=palette[Math.floor(rng()*palette.length)][0]
 const colors=palette.map(x=>x[0])
 const size=cfg?.expanded?16:12
 const goldAt=Math.floor(rng()*size)
 const valid=neighbors.filter(x=>x.offset===4?goldAt<size-4:x.allows(goldAt))
 const relation=valid[Math.floor(rng()*valid.length)]
 const clueAt=goldAt+relation.offset
 const traces=shuffle(clues,rng)
 const phone=palette[Math.floor(rng()*palette.length)][0]
 const amount=1+Math.floor(rng()*4)
 const fillerA=colors.filter(x=>x!==countColor)
 const chosenColor=mode===0?countColor:fillerA[Math.floor(rng()*fillerA.length)]
 const more=1+Math.floor(rng()*2)
 const inventory=[{id:'phone',color:phone},{id:'sack',color:'серебряный'}]
 const add=(id,color)=>inventory.push({id,color})
 for(let i=0;i<amount;i++)add(mode===1?'bauble':'gift',mode===1?'серебряный':chosenColor)
 for(let i=0;i<more;i++)add('gift',fillerA[Math.floor(rng()*fillerA.length)])
 const reserved=mode===1?traces.filter(x=>x!=='bauble'):traces
 const neighbor=reserved[0]
 const fillers=shuffle(reserved.slice(1),rng)
 for(let i=0;inventory.length<size-2;i++)add(fillers[i%fillers.length],'серебряный')
 const shuffled=shuffle(inventory,rng)
 const board=Array.from({length:size},(_,i)=>i===goldAt?{id:'gift',color:'золотой'}:i===clueAt?{id:neighbor,color:'серебряный'}:shuffled.shift())
 const countText=mode===0?'Сколько '+countLabels[countColor]+' подарков было на столе?':mode===1?'Сколько ёлочных игрушек было на столе?':'Сколько всего подарков было на столе, включая золотой?'
 const countValue=mode===2?amount+more+1:amount
 const countAnswers=mode===2?(countValue<=5?['3','4','5','6']:['5','6','7','8']):['1','2','3','4']
 const adjective={'красный':'красные','зелёный':'зелёные','синий':'синие','фиолетовый':'фиолетовые'}
 const beside=relation.label+' '+(Math.abs(relation.offset)===4?'золотой коробкой':'золотой коробки')
 const focus=[mode===0?'посчитай '+adjective[countColor]+' подарки':mode===1?'посчитай ёлочные игрушки':'посчитай все подарки, включая золотой','запомни цвет телефона','запомни, что лежит '+beside]
 const questions=shuffle([
  {kind:'count',countMode:mode,countColor,text:countText,answer:String(countValue),options:shuffle(countAnswers,rng)},
  {kind:'phone',text:'Какого цвета был телефон?',answer:byColor[phone].title,options:shuffle(palette.map(x=>x[1]),rng)},
  {kind:'neighbor',offset:relation.offset,text:'Что лежало сразу '+beside+'?',answer:labels[neighbor],options:shuffle(reserved.slice(0,4).map(id=>labels[id]),rng)},
 ],rng)
 return {phase:'study',board,questions,focus,index:0,correct:0,answers:[],presented:[],studied:false,deadline:span(Number.isFinite(cfg?.study)&&cfg.study>0?cfg.study:18000,cfg),answerTime:span(Number.isFinite(cfg?.answer)&&cfg.answer>0?cfg.answer:15000,cfg),...(cfg?.expanded?{recallTimes:[15000,13500,12000]}:{}),result:null}
}
function advance(s,at,answer){
 const good=answer===s.questions[s.index].answer
 s.answers.push({answer,correct:good})
 if(good)s.correct++
 s.index++
 if(s.index===3){
  s.phase='done';s.timedOut=answer===null
  const won=s.correct===3
  s.result={won,reason:won?'Все три ответа верны. Дело закрыто.':`Верных ответов: ${s.correct} из 3. Для победы нужны все три.`,score:`${s.correct}/3`,at}
  s.deadline=null
 }else s.deadline=at+(s.recallTimes?.[s.index]??s.answerTime)
}
function step(s,a,t){
 if(s.result)return false
 let changed=false
 if(s.phase==='study'&&t>=s.deadline){s.phase='recall';s.deadline+=s.answerTime;changed=true}
 if(s.phase==='recall'){
  while(!s.result&&t>=s.deadline){advance(s,s.deadline,null);changed=true}
  if(!changed&&!s.result&&a.type==='answer'&&a.index===s.index&&s.questions[s.index].options.includes(a.value)){advance(s,t,a.value);return true}
 }
 return changed
}

export { start, step };
