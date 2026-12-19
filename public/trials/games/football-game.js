import {clubBadgeURL} from './football-club-crests.js';
import {footballPrompts68} from '../copy68.js';
import {markPresented} from './present-trial.js';
import {flagFor,footballReview} from './football-review.js';
import {generateFan,generateUltra,oddPrompt,same} from './football-questions.js';
import {player,players,clubs,nations} from './football-2026.js';
import {assetsFor,backdrop,photosCredit,portrait,tutorialIds,preloadFootball} from './football-art.js';

const COPY={
 fan:{name:'Футбольный гений',network:'Студия у поля',zone:'Прямой эфир',clock:'До свистка',progress:'Верно',win:4},
 manholeUltra:{name:'Подземный ультрас',network:'Закрытая трибуна',zone:'Подземный архив',clock:'На ответ',progress:'Зачтено',win:5},
};
const TYPES={
 profile:{...footballPrompts68.profile,code:'ЭФИР'},
 order:{...footballPrompts68.order,code:'ЛИНИЯ'},
 odd:{...footballPrompts68.odd,code:'ТРИ ИЗ ЧЕТЫРЁХ'},
 match:{...footballPrompts68.match,code:'КОММУТАТОР'},
 transfer:{...footballPrompts68.transfer,code:'ТАБЛО ПЕРЕСАДОК'},
 cross:{...footballPrompts68.cross,code:'ПРОПУСК'},
};
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const pad=n=>String(n).padStart(2,'0');
const crest=id=>{
 const src=clubBadgeURL(id);
 return src?`<span class="ft-club-crest" aria-hidden="true"><img src="${esc(src)}" alt="" width="28" height="28" decoding="async" draggable="false"></span>`:'';
};

const glyph={
 pitch:'<svg viewBox="0 0 36 22"><rect x="1" y="1" width="34" height="20" rx="1"/><path d="M18 1v20M1 6h6v10H1m34-10h-6v10h6"/><circle cx="18" cy="11" r="4"/></svg>',
 flight:'<svg viewBox="0 0 24 24"><path d="M2 14l8-2 2-9 2 0 1 8 6 3v2l-6-1-2 5h-2v-5l-9 1z"/></svg>',
};
const icon=(name)=>`<i class="ft-glyph" aria-hidden="true">${glyph[name]??''}</i>`;

const optionLetters='АБВГ';
const duration=(v,f)=>Number.isFinite(Number(v))&&Number(v)>0?Number(v):f;
function roundMs(s){const k=s.questions[s.index].kind;return s.timing[k==='order'?'order':k==='match'?'match':'choose']}
function showQuestion(s,at){s.phase='question';s.questionAt=at;s.deadline=at+roundMs(s);}
function finish(s,at){
 const won=s.right>=s.required;
 s.result={won,timedOut:!won&&s.reviewAnswers?.length>0&&s.reviewAnswers.every(x=>!x.submitted),reason:won?'Испытание пройдено':`Для победы нужно ${s.required} правильных ответов из ${s.questions.length}.`,score:`${s.right} / ${s.questions.length}`,at};
 s.phase='done';s.deadline=at;
}
function advance(s,at){
 if(s.index===s.questions.length-1){finish(s,at);return}
 s.index++;s.phase='brief';s.deadline=at+s.timing.brief;s.questionAt=null;
 s.order=[];s.pairs=['','',''];s.last=null;
}
function answer(s,given,t){
 const q=s.questions[s.index],ok=given!==null&&(Array.isArray(q.correct)?same(q.correct,given):q.correct===given);
 s.right+=Number(ok);s.outcomes.push(ok);
 const input=given??(q.kind==='order'?[...s.order]:q.kind==='match'?[...s.pairs]:null);
 (s.reviewAnswers??=[]).push({index:s.index,input,ok,submitted:given!==null,at:t});
 s.last={given,ok,timedOut:given===null};s.phase='review';s.deadline=t+s.timing.review;
}
function overdue(s,t){
 let changed=false;
 while(!s.result&&t>=s.deadline){
  changed=true;const at=s.deadline;
  if(s.phase==='brief')showQuestion(s,at);
  else if(s.phase==='question')answer(s,null,at);
  else advance(s,at);
 }
 return changed;
}
const playerPhoto=(id,small=false)=>`<img class="ft-portrait${small?' ft-portrait-small':''}" data-ft-photo="${id}" src="${portrait(id)}" alt="" decoding="async" draggable="false">`;
const nationFlag=code=>{
 const asset=flagFor(code);
 return asset?`<img class="ft-flag" src="${new URL('../'+asset,import.meta.url).href}" alt="" draggable="false">`:'';
};
const actions=(body)=>`<div class="ft-actions">${body}</div>`;
const button=(kind,label,disabled=false)=>`<button type="button" class="${kind==='submit'?'ft-submit':'ft-back'}" data-ft-do="${kind}" data-ft-key="${kind}" ${disabled?'disabled':''}>${esc(label)}</button>`;
function optCard(o,i,{over=false,last=null}={}){
 return `<button type="button" class="ft-card ${over&&last?.given===o.id?'chosen':''}" data-ft-do="pick" data-ft-id="${o.id}" data-ft-key="pick-${i}" ${over?'disabled':''}>
 <span class="ft-photo">${playerPhoto(o.id)}<i class="ft-letter" aria-hidden="true">${optionLetters[i]}</i><i class="ft-card-reflect" aria-hidden="true"></i></span>
 <span class="ft-card-name">${esc(o.label)}</span></button>`;
}
const zoneBg=id=>` style="--ft-image:url('${backdrop(id)}')"`;
const hint=(label,value,extra='')=>`<div class="ft-hint"><dt>${esc(label)}</dt><dd>${extra}${esc(value)}</dd></div>`;
function uniqueAssetKey(index,label){
 const matches=Object.entries(index).filter(([,name])=>name===label);
 return matches.length===1?matches[0][0]:undefined;
}
function clueArt(a){
 // The live server deliberately withholds the answer object's ID. Resolve
 // artwork only from the club/country names already visible in the clue.
 if(['Страна','Страна в заявке'].includes(a.label)){
  const id=uniqueAssetKey(nations,a.value);
  return id?nationFlag(id):'';
 }
 if(['Клуб','Клуб в ЛЧ'].includes(a.label)){
  const id=uniqueAssetKey(clubs,a.value);
  return id?crest(id):'';
 }
 if(['Позиция','Амплуа','Амплуа в заявке'].includes(a.label))return icon('pitch');
 if(a.label==='Ранее выступал')return icon('flight');
 if(['Подсказка','Карьерный факт'].includes(a.label))return '<span class="ft-medal-icon" aria-hidden="true">✦</span>';
 return '';
}
function profile(q){
 return `<dl class="ft-hints">${q.clues.map(a=>hint(a.label,a.value,clueArt(a))).join('')}</dl>`;
}
function transfer(q){
 return `<div class="ft-transfer-clues"><small id="ft-transfer-clue-title">Подсказки · клубы по порядку</small><ol class="ft-chain" aria-labelledby="ft-transfer-clue-title">${q.archiveClubIds.map((id,i)=>`<li class="ft-chain-node"><i aria-hidden="true">${pad(i+1)}</i>${crest(id,clubs[id])}<b>${esc(clubs[id])}</b></li>`).join('')}</ol><small class="ft-footnote">Показаны не все переходы.</small></div>`;
}
function odd(q){
 return `<div class="ft-archive"><span aria-hidden="true">3+1</span><strong>${esc(oddPrompt(q.league))}</strong></div>`;
}
function cross(q){
 return `<dl class="ft-requirements">${q.clues.map(a=>`<div><dt>${esc(a.label)}</dt><dd>${clueArt(a)}${esc(a.value)}</dd></div>`).join('')}</dl>`;
}
function order(q,s,over){
 const name=q.clues.find(a=>a.label==='Игрок')?.value??'';
 const byName=players.filter(p=>p.name===name);
 const p=byName.length===1?byName[0]:undefined, assigned=s.order.length;
 return `<div class="ft-id-strip">${p?playerPhoto(p.id,true):''}<strong>${esc(name)}</strong>${p?nationFlag(p.nation):''}</div>
 <div class="ft-order" role="group" aria-label="Текущий порядок клубов">${q.choices.map((_,i)=>{const a=q.choices.find(x=>x.id===s.order[i]);return `<div class="${a?'is-filled':''}"><em>${pad(i+1)}</em><span>${a?crest(a.id,a.label):'<b aria-hidden="true">···</b>'}${esc(a?.label??'Свободно')}</span></div>`}).join('')}</div>
 <div class="ft-order-buttons" role="group" aria-label="Доступные клубы">${q.choices.map(({id,label})=>`<button type="button" class="ft-club" data-ft-do="order" data-ft-id="${id}" data-ft-key="${id}" ${over||s.order.includes(id)?'disabled':''}>${crest(id,label)}<span>${esc(label)}</span></button>`).join('')}</div>
 ${actions(button('undo','Убрать последний',over||!assigned)+button('submit','Готово',over||assigned!==3))}`;
}
const matchStatus=s=>`Выбрано: ${s.pairs.filter(Boolean).length} из ${s.pairs.length}`;
function attribute(el,name,value){
 if(el.getAttribute(name)!==value)el.setAttribute(name,value);
}
function blocked(el,blocked){
 if(blocked)attribute(el,'aria-disabled','true');
 else el.removeAttribute('aria-disabled');
}
function showMatchRow(stage,index){
 for(const [i,row] of [...stage.querySelectorAll('.ft-match-row')].entries())row.toggleAttribute('data-ft-focused-row',i===index);
 for(const step of stage.querySelectorAll('[data-ft-step]')){
  if(Number(step.dataset.ftStep)===index)attribute(step,'aria-current','step');
  else step.removeAttribute('aria-current');
 }
}
function wireMatch(stage){
 if(!stage)return;
 const steps=[...stage.querySelectorAll('[data-ft-step]')];
 const rows=[...stage.querySelectorAll('.ft-match-row')];
 steps.forEach((step,i)=>{
  step.addEventListener('click',()=>showMatchRow(stage,i));
  step.addEventListener('keydown',event=>{
   const index=event.key==='Home'?0:event.key==='End'?steps.length-1
    :event.key==='ArrowRight'?(i+1)%steps.length:event.key==='ArrowLeft'?(i+steps.length-1)%steps.length:-1;
   if(index<0)return;
   event.preventDefault();showMatchRow(stage,index);steps[index].focus({preventScroll:true});
  });
 });
 rows.forEach((row,i)=>row.addEventListener('focusin',()=>showMatchRow(stage,i)));
}
function updateMatch(stage,s,submitting){
 for(const el of stage.querySelectorAll('button[data-ft-do=pair]')){
  attribute(el,'aria-pressed',String(s.pairs[Number(el.dataset.ftRow)]===el.dataset.ftId));
  blocked(el,submitting);
 }
 for(const [i,row] of [...stage.querySelectorAll('.ft-match-row')].entries()){
  row.querySelector('.ft-match-join').classList.toggle('is-linked',Boolean(s.pairs[i]));
 }
 for(const [i,step] of [...stage.querySelectorAll('[data-ft-step]')].entries()){
  const selected=Boolean(s.pairs[i]), panel=stage.querySelectorAll('.ft-match-row')[i];
  step.toggleAttribute('data-ft-chosen',selected);
  attribute(step,'aria-label','Связка '+(i+1)+': '+panel.getAttribute('aria-label')+(selected?' · клуб выбран':' · нет выбора'));
 }
 const submit=stage.querySelector('[data-ft-do=submit]');
 submit.disabled=s.pairs.some(x=>!x);
 blocked(submit,submitting);
 const count=stage.querySelector('.ft-match-status'), label=matchStatus(s);
 if(count.textContent!==label)count.textContent=label;
}
function updateOrder(stage,q,s,submitting){
 for(const [i,slot] of [...stage.querySelectorAll('.ft-order>div')].entries()){
  const club=q.choices.find(x=>x.id===s.order[i]);
  if(slot.dataset.ftClub!==(club?.id??'')){
   slot.dataset.ftClub=club?.id??'';
   slot.querySelector('span').innerHTML=club?crest(club.id)+esc(club.label):'<b aria-hidden="true">···</b>Свободно';
  }
  slot.classList.toggle('is-filled',!!club);
 }
 for(const el of stage.querySelectorAll('[data-ft-do=order]')){
  // An answer can become unavailable while it owns keyboard focus; keep focus
  // on the same node so arrows/Tab never jump to the beginning of the dialog.
  el.disabled=false;
  blocked(el,submitting||s.order.includes(el.dataset.ftId));
 }
 const undo=stage.querySelector('[data-ft-do=undo]'),submit=stage.querySelector('[data-ft-do=submit]');
 undo.disabled=!s.order.length;
 submit.disabled=s.order.length!==3;
 blocked(undo,submitting);blocked(submit,submitting);
}
const boards=new WeakMap();
function updateBoard(context){
 const {root,api,s}=context;
 if(!root||s.phase!=='question')return;
 const pending=api.pending?.().find(a=>a.round===s.index&&(a.type==='pick'||a.type==='submit'));
 const submitting=Boolean(pending);
 const controls=api.projectFootball?.()??s,q=s.questions[s.index];
 const question=root.querySelector('[data-ft-question]');
 if(q.kind==='match')updateMatch(question,controls,submitting);
 if(q.kind==='order')updateOrder(question,q,controls,submitting);
 for(const el of question.querySelectorAll('button[data-ft-do=pick]')){
  blocked(el,submitting);
  el.toggleAttribute('data-ft-pending',pending?.id===el.dataset.ftId);
 }
 attribute(question,'aria-busy',String(submitting));
 const status=question.querySelector('[data-ft-submit-status]');
 if(status) {
  const name=submitting?'Отправляем ответ…':'';
  if(status.textContent!==name)status.textContent=name;
 }
}
function match(q,s,over){
 const steps=over?'':`<nav class="ft-match-steps" aria-label="Связки раунда">${q.rows.map((row,i)=>`<button type="button" data-ft-step="${i}" aria-controls="ft-match-g${s.index}-${i}" ${i===0?'aria-current="step"':''} aria-label="${esc('Связка '+(i+1)+': '+row.label)}"><span>Связка ${i+1}</span><b aria-hidden="true">✓</b></button>`).join('')}</nav>`;
 return `${steps}<div class="ft-match">${q.rows.map((row,i)=>`<div class="ft-match-row" id="ft-match-g${s.index}-${i}" ${i===0?'data-ft-focused-row':''} role="group" aria-label="${esc(row.label)}">
 <span class="ft-id-strip"><em aria-hidden="true">${pad(i+1)}</em>${playerPhoto(row.id,true)}<strong>${esc(row.label)}</strong></span><i class="ft-match-join ${s.pairs[i]?'is-linked':''}" aria-hidden="true"></i>
 <div>${q.choices.map(({id,label})=>`<button type="button" class="ft-club" aria-pressed="${s.pairs[i]===id}" aria-label="${esc(row.label+' · '+label)}" data-ft-do="pair" data-ft-id="${id}" data-ft-row="${i}" data-ft-key="pair-${i}-${id}" ${over?'disabled':''}>${crest(id,label)}<span class="ft-pair-label">${esc(label)}</span><svg class="ft-pair-check" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3.2 3.2L13 4.8"/></svg></button>`).join('')}</div></div>`).join('')}</div>
 ${actions(`<p class="ft-match-status" role="status">${matchStatus(s)}</p>`+button('submit','Готово',over||s.pairs.some(x=>!x)))}`;
}
const viewKind=(q,s,over)=>({
 profile:()=>profile(q),
 order:()=>order(q,s,over),
 odd:()=>odd(q),
 match:()=>match(q,s,over),
 transfer:()=>transfer(q),
 cross:()=>cross(q),
}[q.kind])();

export function footballSpec(id){
 const copy=COPY[id], fan=id==='fan';
 return {css:'football-v67.css',assets:assetsFor(id),preload:preloadFootball,
 present:s=>markPresented(s,s.phase==='question'?'football:'+s.index:null),
 review:s=>footballReview(s,TYPES),
 start(rng,cfg={}){
  const pace=duration(cfg.time,1),ms=(v,f)=>Math.max(1,Math.round(duration(v,f)*pace));
  const rounds=Number.isInteger(cfg.rounds)&&cfg.rounds>0?Math.min(fan?12:5,cfg.rounds):5;
  const required=Math.min(rounds,Number.isInteger(cfg.required)&&cfg.required>0?cfg.required:copy.win);
  const timing={choose:ms(cfg.round,15000),order:ms(cfg.order,20000),match:ms(cfg.match,25000),
   brief:Math.round(Math.min(5000,Math.max(1700,duration(cfg.brief,2400)))),review:1000};
  return {trial:id,phase:'brief',index:0,timing,required,deadline:timing.brief,questionAt:null,questions:fan?generateFan(rng,rounds):generateUltra(rng).slice(0,rounds),right:0,outcomes:[],order:[],pairs:['','',''],last:null,result:null};
 },
 step(s,action,t){
  if(s.result)return false;
  const changed=overdue(s,t);
  if(changed||s.phase!=='question'||action?.round!==s.index||action.type==='tick')return changed;
  const q=s.questions[s.index];
  if(action.type==='pick'&&q.opts?.some(o=>o.id===action.id)){answer(s,action.id,t);return true}
  if(q.kind==='order'){
   if(action.type==='order'&&q.choices.some(o=>o.id===action.id)&&!s.order.includes(action.id)){
    s.order.push(action.id);return true;
   }
   if(action.type==='undo'&&s.order.length){s.order.pop();return true}
   if(action.type==='submit'&&s.order.length===3){answer(s,[...s.order],t);return true}
  }
  if(q.kind==='match'){
   if(action.type==='pair'&&Number.isInteger(action.row)&&action.row>=0&&action.row<q.rows.length&&q.choices.some(o=>o.id===action.id)){
    const row=action.row,id=action.id,other=s.pairs.indexOf(id);
    if(other===row)s.pairs[row]='';
    else {if(other>=0)s.pairs[other]='';s.pairs[row]=id}
    return true;
   }
   if(action.type==='submit'&&s.pairs.every(Boolean)){answer(s,[...s.pairs],t);return true}
  }
  return false;
 },
 view(host,s,api){
  const round=s.index,q=s.questions[round],type=TYPES[q.kind],old=host.contains(host.ownerDocument.activeElement)?host.ownerDocument.activeElement?.dataset.ftKey:null;
  const key=id+':'+round+':'+s.phase+':'+s.deadline;
  const mounted=boards.get(host);
  if(mounted?.key===key&&mounted.root===host.firstElementChild){
   mounted.api=api;mounted.s=s;updateBoard(mounted);
   api.timer?.(s.deadline,s.phase==='brief'?'Готовься':s.phase==='review'?'Следующий раунд':copy.clock);
   return;
  }
  if(!api.preflight&&(s.phase==='brief'||s.phase==='review'))void preloadFootball(s).catch(()=>{});
  const over=s.phase==='review'||s.phase==='done',brief=s.phase==='brief',review=s.last;
  const trail=s.questions.map((_,i)=>{
   const played=i<s.outcomes.length, active=i===round;
   const state=played?(fan?(s.outcomes[i]?'scored':'missed'):'recorded'):'pending';
   const description=played?(fan?(s.outcomes[i]?'Верно':'Ошибка'):'Записано'):active?'В процессе':'Ещё не начат';
   const mark=played&&fan?(s.outcomes[i]?'✓':'×'):pad(i+1);
   return `<li class="ft-round-mark ${state}${active?' current':''}"${active?' aria-current="step"':''} aria-label="Раунд ${i+1}: ${description}"><span aria-hidden="true">${mark}</span></li>`;
  }).join('');
  const report=over&&review?`<div class="ft-review ${fan?(review.ok?'is-goal':'is-miss'):''}" role="status"><b>${review.timedOut?'Время вышло':fan?(review.ok?'Точно!':'Мимо'):'Ответ принят'}</b><span>${fan?(s.right+' верно · цель '+s.required):'Разбор после финала'}</span></div>`:'';
  const briefing=`<article class="ft-brief" data-ft-brief><div><span>${type.code} · РАУНД ${pad(round+1)}</span><h3 tabindex="-1">${type.name}</h3><p>${type.verb}</p><small>Победа: ${s.required} из ${s.questions.length}</small></div></article>`;
  const content=brief?briefing:`<div class="ft-round" data-ft-question data-ft-kind="${q.kind}"${q.kind==='match'&&!over?` data-ft-match-round="${round}"`: ''}>
   <div class="ft-task"><h3 tabindex="-1" data-ft-key="stage">${type.name}</h3><p>${type.verb}</p></div>
   ${viewKind(q,s,over)}
   ${q.opts?`${q.kind==='transfer'?'<p class="ft-answer-label" id="ft-transfer-answer-title">Выбери футболиста</p>':''}<div class="ft-options" role="group" ${q.kind==='transfer'?'aria-labelledby="ft-transfer-answer-title"':'aria-label="Варианты ответа"'}>${q.opts.map((o,i)=>optCard(o,i,{over,last:review})).join('')}</div>`:''}
   ${report}${!over?'<p class="ft-input-status" data-ft-submit-status role="status"></p>':''}</div>`;
  host.innerHTML=`<section class="ft-board ft-v66 ft-v67 ${fan?'ft-stadium':'ft-bunker'} ${over?'ft-revealing':''}" data-layout="${q.kind}"${zoneBg(id)} aria-label="${copy.name}">
   <div class="ft-horizon" aria-hidden="true"></div><div class="ft-print-plate" aria-hidden="true"></div>
   <div class="ft-livebar"><span class="ft-network"><i></i>${copy.network}</span><b>${fan?'ФУТБОЛ · ПРЯМОЙ ЭФИР':'СЕКТОР 08 · ТОЛЬКО СВОИ'}</b></div>
   <div class="ft-score"><div class="ft-round-label"><small>Раунд</small><strong>${pad(round+1)}</strong><em>/ ${pad(s.questions.length)}</em></div><div class="ft-progress" aria-label="Раунд ${round+1} из ${s.questions.length}"><ol class="ft-round-track" aria-label="Ход раундов">${trail}</ol><span>${fan?'Верно: '+s.right+' / '+s.required:'Итог в конце'}</span></div></div>
   ${content}
   <div class="ft-colophon"><a href="${photosCredit}" target="_blank" rel="noopener">Фото, флаги и эмблемы</a></div>
  </section>`;
  const context={key,root:host.firstElementChild,api,s};
  boards.set(host,context);updateBoard(context);
  if(q.kind==='match'&&!over&&!brief)wireMatch(context.root?.querySelector('[data-ft-kind=match]'));
  host.querySelectorAll('button[data-ft-do]').forEach(el=>el.addEventListener('click',()=>{
   if(el.getAttribute('aria-disabled')==='true'||el.disabled)return;
   const kind=el.dataset.ftDo;
   // The live action schema is strict: never attach pair-only fields to other moves.
   const action=(kind==='pick'||kind==='order')?{type:kind,id:el.dataset.ftId,round}
    :kind==='pair'?{type:kind,id:el.dataset.ftId,row:Number(el.dataset.ftRow),round}:{type:kind,round};
   if(context.api.send(action)===false)return;
   updateBoard(context);
   context.api.sound?.(kind==='pair'||kind==='order'?'sport-pair':'sport-pick');
  }));
  if(!over&&!brief&&host.dataset.ssQuestion!==String(round)){
   host.dataset.ssQuestion=String(round)
   if(!api.preflight)api.sound?.('sport-question')
  }
  api.timer?.(s.deadline,brief?'Готовься':over?'Следующий раунд':copy.clock);
  if(over&&review&&!s.result)api.sound?.(fan?(review.ok?'success':'error'):'click');
  if(old){const active=[...host.querySelectorAll('button')].find(x=>x.dataset.ftKey===old&&!x.disabled);
    if(active)active.focus({preventScroll:true});
    else if(!over&&!brief)host.querySelector('.ft-submit:not(:disabled),button:not(:disabled)')?.focus({preventScroll:true});
    else if(brief||over)host.querySelector('h3')?.focus({preventScroll:true});
  }
 },
 dispose:host=>{boards.delete(host);delete host.dataset.ssQuestion;},
 tutorial:(host,api)=>footballTutorial(id,host,api),
 };
}
function footballTutorial(id,host,api){
 const fan=id==='fan';
 let stage=0,steps=[],picked='',message='';
 const portraits=tutorialIds.map(x=>({id:x,label:player[x].name}));
 const target=portraits[2],opts=[...portraits];
 const finishNow=()=>{api.sound?.('success');api.done();};
 function draw(){
  const title=stage===0?'Попробуй выбрать карточку':stage===1?'Попробуй расставить номера': 'Попробуй соединить пару';
  const body=stage===0
   ? `<p>Нажми на карточку «${esc(target.label)}». В игре нужно будет узнать игрока по подсказкам.</p><div class="ft-options">${opts.map((o,i)=>optCard(o,i).replace('class="ft-card ', 'class="ft-card '+(o.id===target.id?'ft-training-focus ':''))).join('')}</div>`
   : stage===1
   ? `<p>Нажми карточки по порядку: 1, 2, 3.</p><div class="ft-chain">${playerPhoto(target.id,true)}</div><div class="ft-order">${[0,1,2].map(i=>`<div class="${steps[i]?'is-filled':''}"><em>${pad(i+1)}</em>${steps[i]?`№${steps[i]}`:'—'}</div>`).join('')}</div><div class="ft-order-buttons">${[3,1,2].map(n=>`<button type="button" class="ft-club" data-tut-number="${n}" ${steps.includes(n)?'disabled':''}>№${n}</button>`).join('')}</div><div class="ft-actions"><button type="button" class="ft-back" data-tut-undo>Отменить</button><button type="button" class="ft-submit" data-tut-next ${steps.length!==3?'disabled':''}>Подтвердить</button></div>`
   : `<p>Для карточки №7 выбери раздевалку №7, затем нажми «Готово».</p><div class="ft-chain"><span class="ft-chain-node">${playerPhoto(target.id,true)}<i>07</i><b>Карточка №7</b></span><button type="button" class="ft-club" aria-pressed="${picked==='7'}" data-tut-pair="7">Раздевалка №7</button><button type="button" class="ft-club" aria-pressed="${picked==='4'}" data-tut-pair="4">Раздевалка №4</button></div><div class="ft-actions"><button type="button" class="ft-submit" data-tut-finish ${!picked?'disabled':''}>Готово</button></div>`;
  host.innerHTML=`<section class="ft-board ft-v66 ft-v67 ft-tutorial ${fan?'ft-stadium':'ft-bunker'}" data-layout="${stage===0?'profile':stage===1?'order':'match'}"${zoneBg(id)}><div class="ft-horizon" aria-hidden="true"></div><div class="ft-print-plate" aria-hidden="true"></div><div class="ft-ticker"><span><i></i>Тренировка</span><b>${fan?'1 / 1':(stage+1)+' / 3'}</b></div><div class="ft-round"><div class="ft-task"><h3>${title}</h3></div>${body}<p class="ft-tut-message" role="status">${esc(message)}</p></div><div class="ft-colophon"><a href="${photosCredit}" target="_blank" rel="noopener">Фото, флаги и эмблемы</a></div></section>`;
  host.onclick=e=>{
   const el=e.target.closest('button');
   if(!el||el.disabled)return;
   message='';
   if(stage===0&&el.dataset.ftId){if(el.dataset.ftId===target.id){if(fan)return finishNow();stage++}else{api.sound?.('error');message='Найди: '+target.label+'.'}}
   if(stage===1&&el.dataset.tutNumber){steps.push(Number(el.dataset.tutNumber));api.sound?.('click')}
   if(stage===1&&el.hasAttribute('data-tut-undo'))steps.pop();
   if(stage===1&&el.hasAttribute('data-tut-next')){if(same(steps,[1,2,3])){stage++;api.sound?.('success')}else{steps=[];message='Попробуй ещё раз: 1 → 2 → 3.';api.sound?.('error')}}
   if(stage===2&&el.dataset.tutPair)picked=el.dataset.tutPair;
   if(stage===2&&el.hasAttribute('data-tut-finish')){if(picked==='7')return finishNow();message='У карточки и раздевалки должен быть один номер.';api.sound?.('error')}
   draw();
   host.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  };
 }
 draw();
 return ()=>{host.onclick=null;};
}
