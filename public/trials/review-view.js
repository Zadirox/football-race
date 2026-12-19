import {reviewLabels68 as lang} from './copy68.js'
/** Terminal-only review surface. The caller must pass the saved, completed result. */
const arr=(v,n=240)=>Array.isArray(v)?v.slice(0,n):[]
const txt=(v,f='')=>['string','number'].includes(typeof v)?String(v):f
const n=(v,min,max,f=min)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):f
function E(tag,klass,text){
 const e=document.createElement(tag);if(klass)e.className=klass;if(text!=null)e.textContent=txt(text);return e
}
function asset(s){
 // Archived/demo content is data, never raw HTML or remote image requests.
 if(typeof s!=='string'||s.length>240)return null
 try{
  const base=new URL('./',import.meta.url), url=new URL(s,base)
  if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname+'assets/')||!/^\.(?:webp|svg|png|jpe?g|avif)$/i.test(url.pathname.slice(url.pathname.lastIndexOf('.'))))return null
  return url.href
 }catch{return null}
}
function image(path,klass,alt='',defer=true){
 const url=asset(path)
 if(!url)return null
 const img=E('img',klass)
 img.src=url;img.alt=alt;img.decoding='async';if(defer)img.loading='lazy';img.draggable=false
 img.addEventListener('error',()=>img.remove(),{once:true})
 return img
}
const vals=v=>v==null||v===''?[]:Array.isArray(v)?v:[v]
const obj=v=>v&&typeof v==='object'?v:{label:v}
const empty=s=>!vals(s).length||s==='Ответ не дан'
const indicator=(s)=>{
 if(s==='ok')return ['✓','Верно']
 if(s==='wrong')return ['×','Ошибка']
 if(s==='missed')return ['—','Без ответа']
 if(s==='unseen')return ['—','Нет записи']
 return ['•','Подробности']
}
const rowStatus=r=>r.status??(r.ok===true?'ok':r.ok===false?(empty(r.player)?'missed':'wrong'):r.player==='Ответ не дан'?'missed':'info')
function chip(raw,position){
 const v=obj(raw);const cell=E('div','r53-chip')
 if(v.ok===false)cell.dataset.ok='false'
 if(v.ok===true)cell.dataset.ok='true'
 const art=image(v.image,'r53-thumb')
 if(art)cell.append(art)
 const marks=E('span','r53-marks'),badge=image(v.badge??v.clubMark,'r53-mark'),flag=image(v.flag,'r53-flag')
 if(badge)marks.append(badge);if(flag)marks.append(flag)
 const part=E('span','r53-chip-text')
 if(position!==undefined)part.append(E('small','r53-position',position))
 part.append(E('span',null,txt(v.label??v.value,'—')))
 if(marks.children.length)part.append(marks)
 cell.append(part)
 return cell
}
function comparison(label,value,cls){
 const part=E('div','r53-answer '+cls)
 part.append(E('strong','r53-answer-label',label))
 const stack=E('div','r53-chips')
 for(const v of arr(vals(value),32))stack.append(chip(v))
 if(!stack.childNodes.length)stack.append(E('span','r53-noanswer','Ответ не дан'))
 part.append(stack)
 return part
}
// Terminal results may be loaded from archived local data. Only the trusted
// football source host is linkable; no arbitrary links, credentials or schemes.
function footballSource(value,game){
 if(!['fan','manholeUltra'].includes(game)||typeof value!=='string'||value.length>2048)return null
 try{
  const url=new URL(value)
  if(url.origin!=='https://www.uefa.com'||url.username||url.password||!url.pathname.startsWith('/uefa'))return null
  return url.href
 }catch{return null}
}
function listFacts(facts,cls='r53-facts'){
 const table=E('dl',cls)
 for(const f of arr(facts,32)){
  const a=E('div')
  const label=cls==='r53-stats'&&f.label==='Полученный урон'?'Попадания по тебе':cls==='r53-stats'&&f.label==='Не долетели до конца'?'Снежки не успели долететь':f.label
  a.append(E('dt',null,label),E('dd',null,txt(f.value,'—')));table.append(a)
 }
 return table
}
function codeReview(code){
 const block=E('section','r53-block r53-lock'),caption=E('h3',null,'Механический замок')
 block.append(caption)
 const sides=E('div','r53-compare')
 for(const [which,title] of [['player',code.neverSubmitted?'Положение барабанов · код не отправлен':'Твоя комбинация'],['correct','Код, открывающий замок']]){
  const pane=E('div','r53-answer r53-answer-'+which);pane.append(E('strong','r53-answer-label',title))
  const value=txt(code[which]), wheels=E('div','r53-wheels')
  wheels.setAttribute('aria-label',value||'Не заполнено')
  for(const [i,digit] of [...value.padEnd(4,'·').slice(0,4)].entries()){
   const d=E('span','r53-wheel',digit);d.setAttribute('aria-hidden','true')
   if(which==='player'&&/\d/.test(digit))d.dataset.ok=String(digit===txt(code.correct)[i])
   wheels.append(d)
  }
  pane.append(wheels);sides.append(pane)
 }
 block.append(sides)
 if(code.correct&&/^\d{4}$/.test(txt(code.correct))){
  const open=E('button','ft2-secondary','Открыть замок')
  open.type='button';open.onclick=()=>{block.dataset.open='true';open.textContent='Замок открыт';open.disabled=true}
  block.append(open)
 }
 return block
}
function clawReview(claw,scope){
 const block=E('section','r53-block r53-claw-log'),targets=E('div','r53-chips')
 block.append(E('h3',null,'Целевые игрушки'),targets)
 for(const target of arr(claw.targets,5))targets.append(chip({label:txt(target.name)+(target.caught?' · в отсеке':' · осталась'),image:target.image,ok:target.caught===true}))
 const captures=arr(claw.captures,7)
 if(captures.length){
  block.append(E('h3',null,'Что достала клешня'))
  const make=entry=>{
   const tile=E('article','r53-cl-shot')
   tile.dataset.status=entry.target?'ok':entry.cleared?'cleared':entry.name?'info':'missed'
   tile.append(E('span','r53-cl-n','№ '+txt(entry.n)))
   const thumbnail=image(entry.image,'r53-thumb')
   if(thumbnail)tile.append(thumbnail);else tile.append(E('span','r53-cl-miss','×'))
   const facts=E('div','r53-cl-facts')
   const note=entry.cleared?'Открыта цель: '+txt(entry.cleared):entry.target?'Цель засчитана':entry.name?'Не из списка целей':'Проверь центр игрушки и глубину'
   facts.append(E('strong',null,txt(entry.name,'Пустой захват')),E('small','r53-cl-note',note))
   tile.append(facts);return tile
  }
  block.append(captures.length===1?make(captures[0]):recordPager(captures,make,{label:'Захваты',unit:'Захват',scope,verdict:r=>r.target?'ok':r.name?'info':'missed'}))
 }
 return block
}
function evidenceReview(items,scope){
 const block=E('section','r53-block r53-case'),label=E('h3',null,'Стол расследования'),desk=E('div','r53-desk')
 block.append(label,desk)
 desk.style.backgroundImage='url("'+asset('assets/game/memory-desk.webp')+'")'
 const keyed=[]
 for(const item of arr(items,70)){
  const mark=E('div','r53-evidence');mark.title=txt(item.label);mark.setAttribute('aria-label',txt(item.label))
  mark.style.left=n(item.x,0,1,.5)*100+'%';mark.style.top=n(item.y,0,1,.5)*100+'%'
  if(Number.isFinite(item.width))mark.style.width=n(item.width,.03,.35)*100+'%'
  if(Number.isFinite(item.height))mark.style.height=n(item.height,.03,.35)*100+'%'
  const figure=image(item.image,'r53-evidence-art',txt(item.label),false)
  if(figure){if(Number.isFinite(item.tint))figure.style.filter='hue-rotate('+n(item.tint,-360,360)+'deg)';mark.append(figure)}
  else mark.append(E('span','r53-evidence-name',txt(item.label)))
  desk.append(mark);keyed.push([txt(item.id),mark])
 }
 const status=E('p','r53-detail','Исходная раскладка этой попытки.')
 const toggle=E('button','ft2-secondary r69-desk-toggle','Показать весь стол')
 toggle.type='button';toggle.hidden=true
 const heading=E('header','r69-desk-head')
 heading.append(label,toggle);block.prepend(heading);block.append(status)
 let keys=[],all=false
 function paint(){
  const quoted=new Set(keys)
  const relevant=keyed.filter(([id])=>quoted.has(id))
  for(const [id,el] of keyed)el.dataset.highlight=String(!all&&quoted.has(id))
  desk.dataset.hasHighlights=String(!all&&relevant.length>0)
  status.textContent=!all&&relevant.length?'Улики по вопросу: '+relevant.map(([,e])=>e.title).join(', ')+'.':'Исходная раскладка этой попытки.'
  toggle.hidden=!relevant.length
  toggle.textContent=all?'Подсветить улики':'Показать весь стол'
  toggle.setAttribute('aria-pressed',String(all))
 }
 toggle.onclick=()=>{all=!all;paint()}
 scope.focusEvidence=next=>{keys=arr(next,70).map(k=>txt(k));all=false;paint()}
 return block
}

let pageSeq=0
/** A bounded page: only the current saved record is mounted, never copied or inferred. */
function recordPager(records,make,{label='Записи',unit='Запись',onMount=()=>{},verdict=rowStatus,scope}={}){
 const area=E('section','r69-pager'), toolbar=E('nav','r69-tabs'), panel=E('div','r69-page')
 area.setAttribute('aria-label',label)
 toolbar.setAttribute('aria-label',label)
 panel.id='fr-r69-entry-'+(++pageSeq)
 const status=E('span','r69-counter')
 status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true')
 const selected=[]
 let index=0,local={cleanup:[]}
 const short=records.length<=8, direct=short?E('div','r69-quick'):E('select','r69-select')
 const button=(legend,spoken,fn)=>{
  const el=E('button','r69-tab',legend)
  el.type='button';el.setAttribute('aria-label',spoken);el.setAttribute('aria-controls',panel.id);el.onclick=fn
  return el
 }
 const prev=button('‹','Предыдущая запись',()=>show(index-1)),next=button('›','Следующая запись',()=>show(index+1))
 const stop=()=>{for(const cleanup of local.cleanup)cleanup();local={cleanup:[]}}
 scope.cleanup.push(stop)
 for(const [i,r] of records.entries()){
  const [glyph,reading]=indicator(verdict(r))
  const tag=unit+' '+(i+1)+(glyph==='•'?'':' · '+reading)
  if(short){
   const el=button(String(i+1)+(glyph==='•'||unit==='Ошибка'?'':' '+glyph),tag,()=>show(i))
   el.dataset.verdict=verdict(r);direct.append(el);selected.push(el)
  }else{
   const option=E('option',null,(i+1)+' · '+txt(r.title??r.label,unit).slice(0,100))
   option.value=String(i);direct.append(option)
  }
 }
 if(!short){direct.setAttribute('aria-label',label);direct.onchange=()=>show(Number(direct.value))}
 function show(i){
  if(i<0||i>=records.length)return
  stop()
  index=i
  panel.replaceChildren(make(records[index],index,local))
  for(const [n,b] of selected.entries())b.setAttribute('aria-current',n===index?'true':'false')
  if(!short)direct.value=String(index)
  // Keep the focused navigation control usable at the boundary, also with a keyboard.
  prev.setAttribute('aria-disabled',String(index===0))
  next.setAttribute('aria-disabled',String(index===records.length-1))
  status.textContent=unit+' '+(index+1)+' / '+records.length
  onMount(records[index],index)
 }
 toolbar.append(prev,direct,next,status)
 area.append(toolbar,panel)
 if(short){
  direct.addEventListener('keydown',e=>{
   const i={ArrowLeft:Math.max(0,index-1),ArrowRight:Math.min(records.length-1,index+1),Home:0,End:records.length-1}[e.key]
   if(i===undefined)return
   e.preventDefault();show(i);selected[i]?.focus({preventScroll:true})
  })
 }
 show(0)
 return area
}
const warehouseKinds={deadline:'Истёк срок заказа',miss:'Товар уехал с ленты',sort:'Неверная сортировка',sent:'Заказ отправлен',sorted:'Верно отсортировано'}
function warehouseKind(r){
 if(Object.hasOwn(warehouseKinds,r.whKind))return r.whKind
 // Old reviews can report a missed deadline without saying whether it
 // charged a strike. Map only the type; do not reconstruct an ordinal.
 const player=txt(obj(r.player).label)
 if(player==='Не отправлен'&&txt(obj(r.correct).label).startsWith('Отправить до '))return 'deadline'
 if(player==='Пропущен')return 'miss'
 return r.player!==undefined&&r.correct!==undefined?'sort':null
}
const boundedWhole=x=>Number.isSafeInteger(x)&&x>=0&&x<10000
const statRatio=(r,rx)=>{
 const v=arr(r?.stats,32).find(x=>x&&rx.test(x.label))?.value
 const m=txt(v).match(/^(\d+)\s*\/\s*(\d+)$/u)
 return m&&[+m[1],+m[2]].every(boundedWhole)?[+m[1],+m[2]]:null
}
/** A compact headline for result and review. For legacy data trust only saved totals. */
export function warehouseOutcome(review){
 if(!review||(review.game??review.kind)!=='passenger')return null
 const w=review.warehouse
 const plan=w&&boundedWhole(w.shipped)&&boundedWhole(w.goal)?[w.shipped,w.goal]:statRatio(review,/^Отправлено заказов$/u)
 const strikes=w&&boundedWhole(w.errors)&&boundedWhole(w.maxErrors)?[w.errors,w.maxErrors]:statRatio(review,/^Ошибки$/u)
 if(!plan||!strikes||plan[1]===0)return null
 const [shipped,goal]=plan,[errors,maxErrors]=strikes
 const planMet=shipped>=goal,withinLimit=errors<=maxErrors
 const won=typeof w?.won==='boolean'?w.won:review.outcome==='win'
 const heading=won?'Смена закрыта':!withinLimit?(planMet?'План выполнен, но смена не зачтена':'Смена остановлена из-за ошибок'):!planMet?'Заказов не хватило':'Итог смены'
 const text=won?'К концу смены план выполнен, лимит ошибок не превышен.':
  !withinLimit?'Допустимо '+maxErrors+' ошибки. Ошибка №'+(maxErrors+1)+' останавливает смену, даже если план уже выполнен.':
  !planMet?'Нужно отправить минимум '+goal+' заказов до конца смены.':'Нужно выполнить оба условия: отправить минимум '+goal+' заказов и не превысить лимит ошибок.'
 return {heading,text,shipped,goal,errors,maxErrors,won,planMet,withinLimit}
}
function warehouseScore(outcome){
 const block=E('section','r69-wh-score');block.setAttribute('aria-label','Условия победы')
 const rule=E('p','r69-wh-rule','Для победы выполни оба условия к концу смены.')
 const gates=E('div','r69-wh-gates')
 for(const [caption,value,ok,label] of [
  ['План заказов',outcome.shipped+' / '+outcome.goal,outcome.planMet,outcome.planMet?'Выполнен':'Не выполнен'],
  ['Ошибки',String(outcome.errors)+' · допустимо '+outcome.maxErrors,outcome.withinLimit,outcome.withinLimit?'Лимит соблюдён':'Лимит превышен'],
 ]){
  const card=E('div','r69-wh-gate');card.dataset.met=String(ok)
  card.append(E('small',null,caption),E('b',null,value),E('span',null,(ok?'✓ ':'× ')+label));gates.append(card)
 }
 block.append(E('h3',null,outcome.heading),rule,gates,E('p','r53-detail',outcome.text))
 return block
}
function rowReview(r,i,opts={}){
  const block=E('article','r53-block r53-question')
  const s=rowStatus(r),[glyph,generic]=indicator(s);block.dataset.status=s
  const name=opts.game==='gift'?({ok:'Поймано',missed:'Пусто',info:'Не цель'}[s]??generic):
   opts.game==='passenger'&&s==='missed'?'Пропущено':generic
  const whKind=opts.game==='passenger'?warehouseKind(r):null
  const head=E('header','r53-q-head')
  const words=E('div'), headTitle=E('h3',null,txt(r.title??r.label,'Вопрос '+(i+1)))
  // Older saves can contain internal question types. The title is sufficient.
  if(whKind){
   const ordinal=Number.isInteger(r.charge)&&r.charge>0?'Ошибка №'+r.charge:warehouseKinds[whKind]
   words.append(E('small','r69-wh-type',ordinal+(r.when?' · '+txt(r.when):'')))
  }
  words.append(headTitle)
  const whStatus=r.charged===true?'+1 ошибка':r.charged===false&&whKind==='deadline'?'Без штрафа':whKind==='sent'?'В план':whKind==='sorted'?'Верно':null
  const flag=E('span','r53-verdict',whStatus??(whKind==='deadline'?'Срок истёк':glyph+' '+name))
  head.append(words,flag);block.append(head)
  if(r.prompt&&r.prompt!==headTitle.textContent)block.append(E('p','r53-prompt',r.prompt))
  if(arr(r.clues).length)block.append(listFacts(r.clues))
  if(r.player!==undefined||r.correct!==undefined||r.playerImage||r.correctImage){
   const comparisons=E('div','r53-compare')
   const a=r.playerImage?{label:r.player,image:r.playerImage}:r.player
   const b=r.correctImage?{label:r.correct,image:r.correctImage,flag:r.flag,badge:r.clubMark}:r.correct
   const side=whKind==='deadline'?'Что случилось':whKind==='miss'?'Что случилось':whKind?'Куда отправил':lang.player
   const target=whKind==='deadline'?'До какого срока':whKind?'Нужно было':'Нужно было выбрать'
   if((opts.game==='fan'||opts.game==='manholeUltra')&&s==='ok'){
    comparisons.dataset.single='true'
    comparisons.append(comparison('Твой верный ответ',a??b,'r53-answer-correct'))
   }else{
    if(!whKind||r.player!==undefined||r.playerImage)comparisons.append(comparison(side,a,'r53-answer-player'))
    if(!whKind||r.correct!==undefined||r.correctImage)comparisons.append(comparison(target,b,'r53-answer-correct'))
   }
   block.append(comparisons)
  }
  if(arr(r.options).length){
   const variants=E('details','r53-options'), wrap=E('div','r53-chips')
   variants.append(E('summary',null,lang.variants),wrap)
   for(const v of arr(r.options,18))wrap.append(chip(v));block.append(variants)
  }
  if(r.explanation||r.note)block.append(E('p','r53-detail',r.explanation??r.note))
  const source=footballSource(r.source,opts.game)
  if(source){
   const link=E('a','r53-source',lang.source)
   link.href=source;link.target='_blank';link.rel='noopener noreferrer'
   link.setAttribute('aria-label','Источник УЕФА для раунда '+(i+1)+' (новая вкладка)')
   block.append(link)
  }
  return block
}
function rowsReview(rows,scope,opts={}){
 const data=arr(rows,70)
 if(data.length===1)return rowReview(data[0],0,opts)
 const game=opts.game
 const unit=game==='passenger'?(opts.unit??'Запись'):game==='grinch'?'Вопрос':game==='snowman'?'Условие':'Раунд'
 const label={passenger:opts.label??'Журнал смены',grinch:'Вопросы расследования',snowman:'Условия победы'}[game]??'Раунды попытки'
 return recordPager(data,(r,i)=>rowReview(r,i,opts),{label,unit,scope,onMount:r=>scope.focusEvidence?.(r.highlight)})
}
function sequenceReview(sequence,scope,opts={}){
 const block=E('article','r53-block r53-sequence')
 block.append(E('h3',null,txt(sequence.title,'Последовательность')))
 const layout=E('div','r53-compare')
 const lookup=entries=>new Map(arr(entries,32).map((v,i)=>[Number(obj(v).position)||i+1,obj(v)]))
 const player=lookup(sequence.player), correct=lookup(sequence.correct)
 const positions=[...new Set([...player.keys(),...correct.keys()])].filter(x=>x>=1&&x<=32).sort((a,b)=>a-b)
 const correctCells=[]
 for(const [side,title,entries] of [['player',txt(sequence.playerLabel,lang.playerSequence),player],['correct',txt(sequence.correctLabel,'Нужно было собрать'),correct]]){
  const pane=E('div','r53-answer r53-answer-'+side), slots=E('div','r53-seq')
  pane.append(E('strong','r53-answer-label',title),slots)
  for(const position of positions){
   const value=entries.get(position)
   const fallback=side==='player'?'—':'Нет данных'
   const c=chip(value??{label:fallback},position)
   if(side==='player'&&sequence.firstMismatch===position-1)c.dataset.firstMismatch='true'
   if(side==='player'&&opts.game==='passenger'&&value?.ok===false)c.append(E('small','r53-position-note','Не совпало'))
   if(side==='correct'&&value)correctCells.push(c)
   slots.append(c)
  }
  if(!positions.length)slots.append(E('p','r53-noanswer','Ты не успел ввести ни одного знака.'))
  layout.append(pane)
 }
 block.append(layout)
 const first=sequence.firstMismatch
 const actual=player.get(first+1),expected=correct.get(first+1)
 if(opts.game==='magic'&&Number.isInteger(first)&&first>=0&&actual?.label&&expected?.label){
  const para=E('p','r53-detail fr68-mismatch')
  para.append(E('strong',null,'Знак №'+(first+1)+': '),document.createTextNode('ты нажал «'+txt(actual.label)+'», нужен был «'+txt(expected.label)+'».'))
  block.append(para)
 }else if(sequence.detail)block.append(E('p','r53-detail',sequence.detail))
 if(Number.isFinite(sequence.unseen)&&sequence.unseen>0)block.append(E('p','r53-detail','Знаки, которые игра не успела показать, не раскрываются.'))
 if(correctCells.length&&opts.game==='magic'){
  const button=E('button','ft2-secondary','Показать по очереди');button.type='button';block.append(button)
  let timer=0,position=0
  const stop=()=>{clearTimeout(timer);timer=0;button.disabled=false;for(const c of correctCells)delete c.dataset.active}
  const tick=()=>{
   for(const [i,cell] of correctCells.entries())cell.dataset.active=String(i===position)
   position++
   if(position<=correctCells.length)timer=setTimeout(tick,1050)
   else stop()
  }
  button.onclick=()=>{stop();position=0;button.disabled=true;tick()}
  scope.cleanup.push(stop)
 }
 return block
}
function boardReview(board,scope,opts={}){
 const steps=arr(board.steps,100),cols=Math.round(n(board.width,2,12,6)),rows=Math.round(n(board.height,2,12,6))
 if(!steps.length)return null
 const block=E('section','r53-block r53-board-wrap')
 const grid=E('div','r53-board'), info=E('p','r53-step'), controls=E('div','r53-board-actions')
 block.append(E('h3',null,'Решение по ходам'),grid,info,controls)
 grid.style.setProperty('--cols',cols);grid.style.setProperty('--rows',rows)
 info.setAttribute('aria-live','polite')
 const shapes=new Map()
 const button=(label,fn)=>{const b=E('button','ft2-secondary',label);b.type='button';b.onclick=fn;controls.append(b);return b}
 let index=0, timer=0
 const prev=button('← Назад',()=>{stop();update(index-1)}),next=button('Вперёд →',()=>{stop();update(index+1)})
 const play=button('Воспроизвести',()=>{if(timer){stop();return}if(index>=steps.length-1)update(0);auto()})
 if(steps.length===1)play.disabled=true
 function stop(){clearTimeout(timer);timer=0;play.textContent='Воспроизвести'}
 function auto(){
  if(index>=steps.length-1){stop();return}
  play.textContent='Пауза'
  timer=setTimeout(()=>{update(index+1);auto()},opts.reduced?1100:810)
 }
 function update(i){
  index=Math.max(0,Math.min(steps.length-1,i))
  grid.dataset.step=String(index)
  const current=steps[index],live=new Set()
  for(const p of arr(current.pieces,40)){
   const id=txt(p.id);if(!id)continue
   live.add(id)
   let tile=shapes.get(id)
   if(!tile){
    tile=E('div','r53-piece');tile.title=txt(p.label)
    const img=image(p.image,'r53-piece-art',txt(p.label),false)
    if(img)tile.append(img);else tile.append(E('span',null,txt(p.label)))
    grid.append(tile);shapes.set(id,tile)
   }
   const x=n(p.x,0,cols-1),y=n(p.y,0,rows-1),w=n(p.w,1,cols-x,1),h=n(p.h,1,rows-y,1)
   tile.style.left=x/cols*100+'%';tile.style.top=y/rows*100+'%';tile.style.width=w/cols*100+'%';tile.style.height=h/rows*100+'%'
   tile.dataset.role=txt(p.role);tile.dataset.moved=String(txt(current.moved)===id)
  }
  for(const [id,node] of shapes)if(!live.has(id)){node.remove();shapes.delete(id)}
  info.textContent=(index===0?'Начальная позиция':('Ход '+index+' / '+(steps.length-1)))+(current.label?' · '+current.label:'')
  prev.disabled=index===0;next.disabled=index===steps.length-1
 }
 update(0);scope.cleanup.push(stop)
 return block
}
export function normalizeTrialReview(review,id){
 if(!review||typeof review!=='object'||Array.isArray(review)||review.version!==1||(review.game??review.kind)!==id)return null
 const sections=arr(review.sections,30)
 const boards=sections.flatMap(s=>s.board?[s.board]:[])
 const props={...review}
 if(!props.items)props.items=boards.find(b=>b.kind==='grinch')?.items
 if(!props.sequences)props.sequences=boards.find(b=>b.kind==='magic')?.rings
 if(!props.code)props.code=boards.find(b=>b.kind==='gift')
 if(!props.rows)props.rows=sections.flatMap(s=>arr(s.rows,70).map(r=>({...r,highlight:r.highlight??s.board?.highlight})))
 return props
}
export function mountTrialReview(host,review,id,opts={}){
 if(!host)return ()=>{}
 const scope={cleanup:[]}
 const payload=normalizeTrialReview(review,id)
 host.replaceChildren()
 if(!payload){
  host.append(E('section','r53-block r53-empty','Для этой попытки нет разбора: она сыграна в старой версии или ответы не сохранились.'))
  return ()=>{}
 }
 host.classList.add('r69-review')
 host.toggleAttribute('data-r69-football',id==='fan'||id==='manholeUltra')
 const outcome=id==='passenger'?warehouseOutcome(payload):null
 if(outcome)host.append(warehouseScore(outcome))
 const stats=arr(payload.stats,32).filter(x=>!outcome||!['Отправлено заказов','Ошибки','Ошибок'].includes(x?.label))
 if((payload.summary&&!outcome)||stats.length){
  const summary=E('section','r69-overview');summary.setAttribute('aria-label','Итоги попытки')
  if(payload.summary&&!outcome)summary.append(E('p','r53-summary',payload.summary))
  if(stats.length&&!outcome)summary.append(listFacts(stats.slice(0,4),'r53-stats'))
  if(stats.length>(outcome?0:4)){
   const more=E('details','r53-options r69-metrics')
   more.append(E('summary',null,outcome?'Показатели сортировки':'Все показатели · '+stats.length),listFacts(stats.slice(outcome?0:4),'r53-stats'))
   summary.append(more)
  }
  host.append(summary)
 }
 const desk=arr(payload.items).length?evidenceReview(payload.items,scope):null
 if(payload.code)host.append(codeReview(payload.code))
 if(payload.claw&&id==='gift')host.append(clawReview(payload.claw,scope))
 const allRows=arr(payload.rows,70)
 let rows=allRows
 let other=[]
 const journal=id==='passenger'&&payload.warehouse
 if(journal){
  const charged=allRows.filter(r=>r.charged===true)
  const exact=payload.warehouse.exactCharges===true&&charged.length===outcome?.errors
  rows=exact?charged:allRows.filter(r=>!['sent','sorted'].includes(warehouseKind(r)))
  const shown=new Set(rows)
  other=allRows.filter(r=>!shown.has(r))
  const banner=E('h3','r69-wh-journal',exact?(rows.length?'Ошибки, засчитанные в лимит · '+rows.length:'Нет засчитанных ошибок'):'События с отклонениями')
  host.append(banner)
 }
 if(rows.length&&!(id==='gift'&&payload.claw&&payload.taskRevision==='claw-hard-v66'&&arr(payload.claw.captures).length)){
  const exact=journal&&payload.warehouse.exactCharges===true&&rows.every(r=>r.charged===true)
  const content=rowsReview(rows,scope,{...opts,game:id,...(exact?{unit:'Ошибка',label:'Засчитанные ошибки'}:{})})
  if(desk){
   if(rows.length===1)scope.focusEvidence?.(rows[0].highlight)
   const dossier=E('div','r69-dossier')
   dossier.append(content,desk);host.append(dossier)
  }else host.append(content)
 }else if(desk)host.append(desk)
 if(other.length){
  const more=E('details','r53-options r69-wh-log')
  more.append(E('summary',null,'Остальные события смены · '+other.length),
   rowsReview(other,scope,{...opts,game:id,label:'Остальные события смены',unit:'Событие'}))
  host.append(more)
 }
 const sequences=arr(payload.sequences,14)
 if(sequences.length===1)host.append(sequenceReview(sequences[0],scope,{...opts,game:id}))
 else if(sequences.length>1)host.append(recordPager(sequences,(s,_i,local)=>sequenceReview(s,local,{...opts,game:id}),{
  label:id==='magic'?'Кольца попытки':'Последовательности',unit:id==='magic'?'Кольцо':'Этап',scope
 }))
 if(payload.board){const b=boardReview(payload.board,scope,opts);if(b)host.append(b)}
 if(id==='chimneySanta'&&arr(payload.actions).length){
  const first=arr(payload.board?.steps,1)[0]
  const pieces=new Map(arr(first?.pieces,32).map(p=>[String(p.id),p]))
  const history=E('details','r53-options fr68-move-history'), log=E('ol','fr68-move-log')
  history.append(E('summary',null,'Твои ходы'),log)
  const actions=arr(payload.actions,240)
  for(const a of actions){
   if(!a||!Number.isInteger(a.piece)||!Number.isInteger(a.delta)||!a.delta||Math.abs(a.delta)>8)continue
   const piece=pieces.get(String(a.piece)), thing=txt(piece?.label,'Предмет')
   const direction=piece?(piece.h>piece.w?(a.delta>0?'вниз':'вверх'):(a.delta>0?'вправо':'влево')):(a.delta>0?'+':'−')
   log.append(E('li',null,(a.type==='undo'?'Отмена: ':'')+thing+' · ' + direction+' '+Math.abs(a.delta)+' кл.'))
  }
  if(log.childNodes.length)host.append(history)
 }
 if(!host.childNodes.length)host.append(E('section','r53-block r53-empty','В этой попытке разбирать пока нечего.'))
 return ()=>{for(const stop of scope.cleanup)stop()}
}
