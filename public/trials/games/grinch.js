const palette=[['красный','Красный','#f27878'],['зелёный','Зелёный','#91d5a5'],['синий','Синий','#89baf2'],['фиолетовый','Фиолетовый','#c4a0f4']]
const byColor=Object.fromEntries([...palette,['золотой','Золотой','#f3c277'],['серебряный','Серебряный','#d1dce4']].map(([key,title,hex])=>[key,{title,hex}]))
const labels={gift:'Подарок',phone:'Телефон',sack:'Мешок',card:'Открытка',bauble:'Игрушка',foot:'Следы',bell:'Колокольчик',key:'Ключ',ribbon:'Лента'}
const asset=name=>new URL('../assets/game/memory-'+name+'.webp',import.meta.url).href
const art=Object.fromEntries(['gift-red','gift-gold','gift-green','gift-purple','phone','sack','card','bauble','foot','bell','key','ribbon','desk'].map(name=>[name,asset(name)]))
const giftArt={'красный':'gift-red','золотой':'gift-gold','зелёный':'gift-green','синий':'gift-green','фиолетовый':'gift-purple'}
const tintFor={'красный':140,'зелёный':276,'синий':0,'фиолетовый':53}
function evidence(o){
 const image=art[o.id==='gift'?giftArt[o.color]:o.id],shift=o.id==='phone'?tintFor[o.color]:o.id==='gift'&&o.color==='синий'?88:0
 return `<img class="memory-evidence" src="${image}" alt="" draggable="false"${shift?` style="--sprite-hue:${shift}deg"`:''}>`
}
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
 const goldAt=Math.floor(rng()*12)
 const valid=neighbors.filter(x=>x.allows(goldAt))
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
 for(let i=0;inventory.length<10;i++)add(fillers[i%fillers.length],'серебряный')
 const shuffled=shuffle(inventory,rng)
 const board=Array.from({length:12},(_,i)=>i===goldAt?{id:'gift',color:'золотой'}:i===clueAt?{id:neighbor,color:'серебряный'}:shuffled.shift())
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
 return {phase:'study',board,questions,focus,index:0,correct:0,answers:[],presented:[],studied:false,deadline:span(Number.isFinite(cfg?.study)&&cfg.study>0?cfg.study:18000,cfg),answerTime:span(Number.isFinite(cfg?.answer)&&cfg.answer>0?cfg.answer:15000,cfg),result:null}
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
 }else s.deadline=at+s.answerTime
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
// The common player calls present only after a successful visible paint.
function present(s){
 if(s.result)return false
 if(s.phase==='study'&&!s.studied){s.studied=true;return true}
 const shown=s.presented??(s.presented=[])
 if(s.phase!=='recall'||shown.includes(s.index))return false
 shown.push(s.index);return true
}
function review(s,context){
 if(!s||(!s.result&&!['win','loss','timeout'].includes(context?.status)))return null
 const shown=new Set(s.presented??[])
 // An accepted answer is evidence of a presented question in an older in-flight attempt.
 for(let i=0;i<s.answers.length;i++)if(s.answers[i]?.answer!=null)shown.add(i)
 const items=(s.studied||shown.size)?s.board.map((o,i)=>{
  const sprite=o.id==='gift'?giftArt[o.color]:o.id
  const tint=o.id==='phone'?tintFor[o.color]:o.id==='gift'&&o.color==='синий'?88:0
  return {id:'clue-'+i,label:['gift','phone'].includes(o.id)?labels[o.id]+' · '+byColor[o.color].title:labels[o.id],
   image:art[sprite],tint:tint||0,x:(i%4+.5)/4,y:(Math.floor(i/4)+.5)/3}
 }):[]
 const rows=[...shown].sort((a,b)=>a-b).flatMap(i=>{
  const q=s.questions[i];if(!q)return []
  const answer=s.answers[i],gold=s.board.findIndex(o=>o.id==='gift'&&o.color==='золотой')
  const positions=q.kind==='count'?s.board.flatMap((o,n)=>(q.countMode===1?o.id==='bauble':o.id==='gift'&&(q.countMode===2||o.color===q.countColor))?[n]:[]):q.kind==='phone'?[s.board.findIndex(o=>o.id==='phone')]:[gold,gold+q.offset]
  return [{title:q.text,player:answer?.answer??'Ответ не дан',correct:q.answer,ok:answer?.answer!=null?Boolean(answer.correct):undefined,
   explanation:q.kind==='count'?'Посчитай подсвеченные предметы на исходном столе.':q.kind==='phone'?'На столе подсвечен снимок телефона нужного цвета.':'На столе подсвечены золотой подарок и соседняя улика.',
   highlight:positions.filter(n=>n>=0&&n<12).map(n=>'clue-'+n)}]
 })
 return {version:1,game:'grinch',kind:'grinch',summary:rows.length?'Стол и вопросы этой попытки.':'В этой попытке ни один вопрос не успел появиться.',
  stats:[{label:'Верных ответов',value:s.correct+' / 3'},{label:'Показано вопросов',value:rows.length}],items,rows}
}
const caseMark='<svg viewBox="0 0 42 48" aria-hidden="true"><path d="M21 2 38 8v17c0 11-11 17-17 21C15 42 4 36 4 25V8z" fill="#691e1a" stroke="#f4b783" stroke-width="1.5"/><path d="M21 9v29m-13-7 26-15M8 16l26 15m-18-17 5 5 5-5m-10 19 5-5 5 5" fill="none" stroke="#f4b783" stroke-width="1.5" stroke-linecap="round"/></svg>'
const titleForColor=Object.fromEntries(palette.map(x=>[x[1],x[0]]))
const idForLabel=Object.fromEntries(Object.entries(labels).map(([id,label])=>[label,id]))
function caseTop(title,sub){
 return `<header class="memory-casehead"><div class="memory-stamp" aria-hidden="true">${caseMark}</div><div><span class="memory-kicker">${sub}</span><h2 tabindex="-1">${title}</h2></div><i class="memory-file-stamp" aria-hidden="true">АРХИВ<br>01 / СЕВЕР</i></header>`
}
function clue(o,i){
 return `<li style="--evidence:${byColor[o.color].hex};--clue-delay:${i*8}ms"><span class="memory-coord" aria-hidden="true">${String.fromCharCode(65+i%4)}${Math.floor(i/4)+1}</span>${evidence(o)}<span class="memory-tag"><b>${labels[o.id]}</b>${['gift','phone'].includes(o.id)?`<small>${byColor[o.color].title}</small>`:''}</span></li>`
}
function optionPicture(q,value){
 if(q.kind==='count'){
  return `<span class="memory-count-ink" aria-hidden="true">${value}</span>`
 }
 const o=q.kind==='phone'?{id:'phone',color:titleForColor[value]}:{id:idForLabel[value],color:'серебряный'}
 return o.id?evidence(o):''
}
function answerOptions(q,attr='data-option'){
 return `<div class="memory-options">${q.options.map((value,i)=>`<button type="button" class="memory-choice" ${attr}="${i}" aria-label="${value}" aria-keyshortcuts="${i+1}"><kbd>${i+1}</kbd>${optionPicture(q,value)}${q.kind==='count'?'':`<b>${value}</b>`}</button>`).join('')}</div>`
}
function bindAnswers(host,attribute,act){
 const buttons=[...host.querySelectorAll('['+attribute+']')]
 buttons.forEach((b,i)=>{b.onclick=()=>act(i)})
 const panel=host.querySelector('.memory-interview')
 if(panel)panel.onkeydown=e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||!/^[1-4]$/.test(e.key))return
  const i=+e.key-1
  if(!buttons[i])return
  e.preventDefault();act(i)
 }
}
function tutorial(host,api){
 let stage=0
 const examples=[{id:'key',color:'серебряный'},{id:'gift',color:'золотой'},{id:'bell',color:'серебряный'}]
 const example={kind:'neighbor',options:['Ключ','Колокольчик']}
 const draw=(error=false)=>{
  if(stage===0)host.innerHTML=`<article class="memory-file memory-v67 memory-practice memory-study-file" data-quiet="${api.reduced===true}" style="--memory-desk:url('${art.desk}')">
   ${caseTop('Что лежит рядом?','Бесплатная тренировка')}
   <p class="memory-brief">Запомни улику справа от золотого подарка.</p>
   <ol class="memory-clues practice" aria-label="Тренировочный стол">${examples.map(clue).join('')}</ol>
   <button type="button" class="memory-confirm" data-next>Скрыть улики <span aria-hidden="true">→</span></button></article>`
  else if(stage===1)host.innerHTML=`<article class="memory-file memory-v67 memory-interview memory-practice" data-quiet="${api.reduced===true}" style="--memory-desk:url('${art.desk}')">
   <div class="memory-question"><span class="memory-kicker">Проверка памяти</span><h2 tabindex="-1">Что было сразу справа от коробки?</h2>
   <p role="status">${error?'Не совпало. Попробуй ещё раз.':'Выбери улику.'}</p></div>${answerOptions(example,'data-guess')}
   <button type="button" class="memory-confirm" data-back>Показать стол снова</button></article>`
  else host.innerHTML=`<article class="memory-file memory-v67 memory-practice memory-interview" data-quiet="${api.reduced===true}" style="--memory-desk:url('${art.desk}')"><div class="memory-question"><span class="memory-kicker">Тренировка завершена</span><h2 tabindex="-1">Верно: колокольчик</h2><p>Теперь попробуй ответить на все три вопроса.</p></div><button type="button" class="memory-confirm" data-done>К испытанию</button></article>`
  const next=host.querySelector('[data-next]');if(next)next.onclick=()=>{api.sound('tap');stage=1;draw();host.querySelector('h2')?.focus({preventScroll:true})}
  const back=host.querySelector('[data-back]');if(back)back.onclick=()=>{stage=0;draw();host.querySelector('[data-next]')?.focus({preventScroll:true})}
  const finish=host.querySelector('[data-done]');if(finish)finish.onclick=api.done
  bindAnswers(host,'data-guess',i=>{
   if(i===1){api.sound('correct');stage=2;draw();host.querySelector('[data-done]')?.focus({preventScroll:true})}
   else{api.sound('wrong');host.querySelector('[role=status]').textContent='Не совпало. Попробуй ещё раз.';}
  })
 }
 draw()
}
function view(host,s,api){
 if(s.phase==='study'){
  host.innerHTML=`<article class="memory-file memory-v67 memory-study-file" data-quiet="${api.reduced===true}" style="--memory-desk:url('${art.desk}')">
   ${caseTop('Запомни улики','Украденное Рождество')}
   <div class="memory-stage"><aside class="memory-memo">
    <strong>На заметку</strong><p class="memory-brief">Потом ответь на три вопроса. Для победы нужны все три.</p>
    <div class="memory-focus" aria-label="На что обратить внимание">${(s.focus??['запомни расстановку предметов']).map((item,i)=>`<span><b>${i+1}</b>${item}</span>`).join('')}</div>
   </aside>
   <ol class="memory-clues" aria-label="Стол улик: строки слева направо">${s.board.map(clue).join('')}</ol></div></article>`
  return
 }
 if(s.phase==='done'){host.innerHTML='<article class="memory-file"><div class="memory-kicker">Украденное Рождество</div><h2>Проверка окончена</h2></article>';return}
 const index=s.index,q=s.questions[index]
 host.innerHTML=`<article class="memory-file memory-v67 memory-interview" data-quiet="${api.reduced===true}" style="--memory-desk:url('${art.desk}')">
   <div class="memory-question">
    <div class="memory-question-meta"><span class="memory-kicker">Вопрос ${index+1} / 3</span>
    <div class="memory-checks" aria-hidden="true">${[0,1,2].map(i=>`<i data-step="${i<s.index?'past':i===s.index?'now':'future'}">${i+1}</i>`).join('')}</div></div>
    <h2 tabindex="-1">${q.text}</h2><p>Один ответ. Подсказок больше нет.</p>
   </div>${answerOptions(q)}</article>`
 // The notebook title is the new phase's natural focus target for both Tab and 1–4.
 if(!api.preflight)host.querySelector('h2')?.focus({preventScroll:true})
 const soundKey='q'+s.index
 if(host.dataset.ssDossier!==soundKey){host.dataset.ssDossier=soundKey;if(!api.preflight)api.sound('dossier-page')}
 bindAnswers(host,'data-option',i=>{api.sound('tap');api.send({type:'answer',index,value:q.options[i]})})
}
export default {start,step,view,tutorial,present,review,assets:Object.values(art),css:'dossier-v67.css'}
