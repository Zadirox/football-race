// WALKOUT 0.3 — визуальная постановка. Все зафиксированные данные берутся только из полученной карточки.
// Шкала времени — реальное media.currentTime. Никаких случайных ставок, повторной выдачи или изменения результата.
const clubs = ['ac-milan','arsenal','aston-villa','atletico-madrid','barcelona','bayern-munich','borussia-dortmund','brighton','chelsea','como','fenerbahce','galatasaray','inter','juventus','lille','liverpool','manchester-city','manchester-united','napoli','psg','rb-leipzig','real-madrid','roma','tottenham'];
const positions = {'ВРТ':[150,245],'ЛЗ':[74,205],'ПЗ':[226,205],'ЦЗ':[150,203],'ЦОП':[150,164],'ЦП':[150,135],'ЛП':[71,135],'ПП':[229,135],'ЦАП':[150,100],'ЛВ':[72,64],'ПВ':[228,64],'ФРВ':[150,44]};
const names={'ВРТ':'Вратарь','ЛЗ':'Левый защитник','ПЗ':'Правый защитник','ЦЗ':'Центральный защитник','ЦОП':'Опорный полузащитник','ЦП':'Центральный полузащитник','ЛП':'Левый полузащитник','ПП':'Правый полузащитник','ЦАП':'Атакующий полузащитник','ЛВ':'Левый вингер','ПВ':'Правый вингер','ФРВ':'Центральный нападающий'};
const grade={common:'Обычная',rare:'Редкая',epic:'Эпическая',legend:'Легендарная'};
const title={common:'НОВЫЙ ИГРОК',rare:'НОЧНОЙ МАТЧ',epic:'ЭПИЧЕСКИЙ ВЫХОД',legend:'ВЫХОД ЛЕГЕНДЫ'};
const clamp=(x)=>Math.max(0,Math.min(1,x)),ease=x=>1-Math.pow(1-clamp(x),2.6);
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a};
const crest=(slug)=>{const im=el('img');im.src='/crests/'+slug+'.png';im.alt='';im.decoding='async';return im};
export function directorPlan(c, merged=false) {
 if(merged){
  // Треки не редактируем: выбираем измеренные атаки исходной дорожки.
  const attacks=[...new Set([...(c.accentCandidates||[]),c.club,c.position,c.rating,c.rarity])].filter(Number.isFinite);
  const snap=(target,lo,hi)=>attacks.filter(t=>t>=lo&&t<=hi).sort((a,b)=>Math.abs(a-target)-Math.abs(b-target))[0]??Math.max(lo,Math.min(hi,target));
  const reel=c.tear+.27;
  const rating=snap(c.reveal-2.65,c.reveal-3.1,c.reveal-2.15),span=rating-reel;
  const club=snap(reel+Math.min(6.6,Math.max(4.5,span*.37)),reel+4.25,rating-6.5);
  const pitch=club+.9;
  const position=snap(rating-Math.min(5.2,Math.max(3.35,span*.28)),pitch+2.35,rating-3.3);
  const count=position+.85;
  return {merged:true,reel,club,pitch,position,count,rating,rarity:rating,lights:Infinity,blackout:c.reveal-Math.min(.67,(c.reveal-rating)*.25),reveal:c.reveal};
 }
 return {reel:Math.max(.65,c.tear+.35,c.club-3.15), club:c.club,
  pitch:c.position-Math.min(2.4,(c.position-c.club)*.53), position:c.position,
  count:c.rating-Math.min(2.75,(c.rating-c.position)*.63), rating:c.rating,
  lights:c.rarity-Math.min(1.05,(c.rarity-c.rating)*.33), rarity:c.rarity,
  blackout:c.reveal-Math.min(.67,(c.reveal-c.rarity)*.25),reveal:c.reveal};
}
export function shotAt(t,q){return t>=q.reveal?'hero':t>=q.lights?'lights':t>=q.count?'rating':t>=q.pitch?'pitch':t>=q.reel?'reel':'intro'}
export function scoreAt(t,q,overall,reduced=false){
 if(t>=q.rating)return overall;
 if(reduced)return null;
 const x=clamp((t-q.count)/(q.rating-q.count));
 if(q.tuned){
  // Только постановочный счётчик. До фиксации не показываем 88+, чтобы
  // легендарный результат, его цвет и подпись раскрылись одним кадром.
  const ceiling=Math.min(overall-1,overall>=88?87:overall-1);
  return Math.min(ceiling,Math.floor((ceiling+1)*Math.pow(x,1.05)));
 }
 return Math.min(overall-1,Math.floor(overall*ease(x)))
}
export function reelCountFor(q){
 return q.tuned?Math.max(8,Math.min(12,Math.round((q.club-q.reel)*1.8))):q.merged?22:14;
}
export function reelAt(t,q,count,reduced=false){
 const x=clamp((t-q.reel)/(q.club-q.reel));if(reduced)return count;
 if(q.tuned){
  // Скорость не "разгоняется" скачком и не держится у результата:
  // короткий разгон, длинная равномерная лента, плавное торможение.
  const a=.08,b=.30,peak=1/(1-(a+b)/2);
  const u=x<a?peak*x*x/(2*a):x<=1-b?peak*(x-a/2):1-peak*(1-x)*(1-x)/(2*b);
  return count*clamp(u);
 }
 return count*(q.merged?1-Math.pow(1-x,1.55):ease(x))
}
const pitchArt = '<svg viewBox="0 0 300 288" role="img" aria-label="Футбольное поле"><defs><linearGradient id="turf2" x2="0" y2="1"><stop stop-color="#1b5346"/><stop offset="1" stop-color="#0d282b"/></linearGradient><pattern id="stripes2" width="300" height="46" patternUnits="userSpaceOnUse"><rect width="300" height="23" fill="#b9ffd4" opacity=".055"/></pattern></defs><rect x="21" y="12" width="258" height="264" rx="5" fill="url(#turf2)" stroke="#577e85"/><rect x="21" y="12" width="258" height="264" fill="url(#stripes2)"/><g stroke="#c1efd3" stroke-opacity=".62" fill="none" stroke-width="1.2"><rect x="28" y="20" width="244" height="248"/><path d="M28 144h244M95 20v40h110V20M95 268v-40h110v40M126 20v18h48V20M126 268v-18h48v18"/><circle cx="150" cy="144" r="30"/><circle cx="150" cy="144" r="2"/><path d="M126 20v-9h48v9M126 268v9h48v-9"/></g><g class="position-dots"></g><g class="confirmed-dot" visibility="hidden"><circle r="24" fill="#70ffce" opacity=".16"/><circle r="15" fill="none" stroke="#adffe1" stroke-width="1.5"/><circle r="8" fill="#a6ffdd" stroke="#fff" stroke-width="2"/><circle r="2.8" fill="white"/></g><rect class="pitch-scan" x="28" y="20" width="244" height="5" rx="1" fill="#adffe1" opacity=".65"/></svg>';
export function makeDirector(host, arena, onTick) {
 let r=null,q=null,shot='',previousBeat=-1,previousScore=-1,locked={},reel=null,rail=null,label=null;
 let pitch=null,scan=null,marker=null,rating=null,bar=null,light=null,reelItems=[],reelCells=[],reelCount=14,reelWrap=null,scanMarker=null,rarityLabel=null,prepared=null,atlasOK=false,preloaded=[],atlasImage=null,reelCanvas=null,reelCtx=null;
 const strip=el('div','director-strip'),panel=el('div','director-panel'),header=el('div','director-header');
 const kicking=el('span','director-kicker','FOOTBALLRACE  /  CLUB SERIES');const sequence=el('span','director-index','01');header.append(kicking,sequence);
 const results=el('div','director-results');results.setAttribute('aria-label','Подтверждённые характеристики');
 const bank=el('div','flood-bank');for(let i=0;i<8;i++){const lamp=el('div','flood');lamp.style.setProperty('--i',i);bank.append(lamp)}
 const ribbon=el('div','stadium-ribbon');ribbon.setAttribute('aria-hidden','true');
 host.replaceChildren(bank,ribbon,header,strip,panel,results);host.hidden=true;
 const badges={};
 for(const [key,caption] of [['club','КЛУБ'],['position','ПОЗИЦИЯ'],['rating','РЕЙТИНГ'],['rarity','РЕДКОСТЬ']]){
  const box=el('div','director-result'),v=el('div','confirmed-value','—');box.append(el('small','',caption),v);results.append(box);badges[key]={box,v}
 }
 function warmImage(src,timeout=6500){const img=new Image();img.decoding='async';img.src=src;preloaded.push(img);let timer;return Promise.race([img.decode().then(()=>true).catch(()=>false),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),timeout)})]).finally(()=>clearTimeout(timer));}
 function preload(){if(prepared)return prepared;prepared=warmImage('/assets/walkout/crest-atlas.webp').then(async ok=>{atlasOK=ok;atlasImage=ok?preloaded[0]:null;if(!ok){const fallback=await Promise.all(clubs.map(x=>warmImage('/crests/'+x+'.png',5000)));if(!fallback.every(Boolean))throw Error('Эмблемы не загрузились. Обновите страницу.')}arena.dataset.crestReady=atlasOK?'atlas':'individual';return arena.dataset.crestReady});return prepared}
 function reset(){r=null;host.hidden=true;shot='';arena.dataset.reelStartedMedia='';arena.dataset.ratingLockedMedia='';arena.dataset.rarityLockedMedia='';arena.dataset.reelCount='';arena.dataset.directorShot='';arena.dataset.directorLock='';arena.dataset.directorDark='false';arena.style.removeProperty('--beat-flash');arena.style.removeProperty('--flood-level');panel.replaceChildren();ribbon.replaceChildren();strip.replaceChildren();reelWrap=null;reelCells=[];reelItems=[];reelCanvas=null;reelCtx=null;for(const b of Object.values(badges)){b.box.classList.remove('locked');b.v.replaceChildren('—')}}
 function start(run){reset();r=run;q=run.plan||directorPlan(run.cue);previousBeat=-1;previousScore=-1;locked={};host.hidden=false;arena.dataset.directorShot='intro';if(q.merged)buildReel(); 
  for(let i=0;i<9;i++)ribbon.append(el('span','','FOOTBALLRACE  •  CLUB SERIES'));
 }
 function lock(key,t){
  if(locked[key])return;locked[key]=true;
  const b=badges[key],p=r.player;b.box.classList.add('locked');
  if(key==='club'){b.v.replaceChildren(crest(p.clubSlug),document.createTextNode(p.clubNameRu));ribbon.querySelectorAll('span').forEach(x=>x.textContent=p.clubNameRu.toUpperCase()+'  •  FOOTBALLRACE')}
  else b.v.textContent=key==='position'?p.mainPos:key==='rating'?p.overall:grade[p.rarity];
  if(key==='rating')arena.dataset.ratingLockedMedia=t.toFixed(3);if(key==='rarity')arena.dataset.rarityLockedMedia=t.toFixed(3);arena.dataset.directorLock=key;arena.style.setProperty('--lock-time',String(t));
 }
 function buildReel(){
  const p=r.player;reelWrap=el('div','club-carousel');rail=el('div','club-rail');reel=el('div','club-window');
  const shuffled=clubs.filter(x=>x!==p.clubSlug),offset=(r.id*7)%shuffled.length;reelCount=reelCountFor(q);arena.dataset.reelCount=String(reelCount);
  const content=Array.from({length:reelCount},(_,i)=>shuffled[(offset+i)%shuffled.length]);content.push(p.clubSlug);
  reelItems=[...shuffled.slice(0,3),...content,'','',''];
  reelCells=Array.from({length:7},()=>{const cell=el('div','crest-cell');const img=el('span','crest-tile');img.setAttribute('aria-hidden','true');cell.append(img);rail.append(cell);return {cell,img,slug:null}});
  reel.append(rail);
  if(q.merged&&atlasOK){reelCanvas=el('canvas','reel-canvas');reelCanvas.setAttribute('aria-hidden','true');reelCtx=reelCanvas.getContext('2d',{alpha:true});if(reelCtx){rail.style.display='none';reel.append(reelCanvas);}}
  reelWrap.append(reel,el('div','club-lock-frame'));
 }
 function drawReel(index,confirmed){
  if(!reelCtx||!atlasImage||!reelCanvas)return false;
  const w=reel.clientWidth,h=reel.clientHeight;if(!w||!h)return false;
  const d=Math.min(devicePixelRatio||1,1.5),cw=Math.round(w*d),ch=Math.round(h*d);
  if(reelCanvas.width!==cw||reelCanvas.height!==ch){reelCanvas.width=cw;reelCanvas.height=ch;}
  reelCtx.setTransform(d,0,0,d,0,0);reelCtx.clearRect(0,0,w,h);
  const step=reelWrap.querySelector('.club-lock-frame').getBoundingClientRect().width||Math.min(w*.36,224);
  const size=Math.min(step*.88,h*.72,196),base=Math.floor(index);
  for(let i=base-3;i<=base+3;i++){
   const slug=reelItems[i],k=clubs.indexOf(slug);if(k<0)continue;
   const center=w/2+(i-index)*step,win=confirmed&&i===reelCount+3,scale=win?1.13:confirmed?.88:1,sz=size*scale;
   reelCtx.globalAlpha=confirmed&&!win?.28:1;
   reelCtx.drawImage(atlasImage,(k%6)*256,Math.floor(k/6)*256,256,256,center-sz/2,(h-sz)/2,sz,sz);
  }
  reelCtx.globalAlpha=1;
  return true;
 }
 function change(next){
  shot=next;arena.dataset.directorShot=next;panel.replaceChildren();strip.replaceChildren();label=null;
  const p=r.player;
  sequence.textContent={intro:'01',reel:'02',pitch:'03',rating:'04',lights:'05',hero:'06'}[next]; 
  kicking.textContent={intro:'FOOTBALLRACE  /  CLUB SERIES',reel:'КЛУБ  /  FOOTBALLRACE',pitch:'ПОЗИЦИЯ  /  FOOTBALLRACE',rating:'РЕЙТИНГ  /  FOOTBALLRACE',lights:'РЕДКОСТЬ  /  FOOTBALLRACE',hero:'FOOTBALLRACE  /  WALKOUT'}[next];
  if(next==='intro'||next==='hero'){if(next==='hero')host.hidden=true;return}
  if(next==='reel'){
   arena.dataset.reelStartedMedia=String(r.time.toFixed(3));if(!reelWrap)buildReel();
   label=el('h2','director-headline','Кто выходит?');panel.append(reelWrap,label,el('p','director-caption','Клубная презентация'));
  }else if(next==='pitch'){
   const layout=el('div','director-pitch-layout');pitch=el('div','director-pitch');pitch.innerHTML=pitchArt;scan=pitch.querySelector('.pitch-scan');marker=pitch.querySelector('.confirmed-dot');const [x,y]=positions[p.mainPos]||[150,138];marker.setAttribute('transform','translate('+x+' '+y+')');if(q.merged){scanMarker=document.createElementNS('http://www.w3.org/2000/svg','circle');scanMarker.setAttribute('r','12');scanMarker.setAttribute('fill','none');scanMarker.setAttribute('stroke','#b7ffe6');scanMarker.setAttribute('stroke-width','2');scanMarker.setAttribute('opacity','.8');pitch.querySelector('.position-dots').append(scanMarker);}
   for(const [x,y] of Object.values(positions)){const s=document.createElementNS('http://www.w3.org/2000/svg','circle');s.setAttribute('cx',x);s.setAttribute('cy',y);s.setAttribute('r','3.5');s.setAttribute('fill','#bce3d6');s.setAttribute('opacity','.35');pitch.querySelector('.position-dots').append(s)}
   const copy=el('div','director-copy');label=el('div','director-pos','··');copy.append(el('span','director-overline',q.merged?'Сканирование поля':'Точная позиция'),label,el('h2','director-headline','Где играет?'));layout.append(pitch,copy);panel.append(layout)
  }else if(next==='rating'){
   const wrap=el('div','score-wrap');rating=el('div','score-digits','—');bar=el('div','score-meter');for(let i=0;i<20;i++)bar.append(el('i'));rarityLabel=el('div','merged-rarity');rarityLabel.hidden=!q.tuned;
   if(q.tuned){rarityLabel.classList.add('tuned-pending');rarityLabel.setAttribute('aria-hidden','true');rarityLabel.textContent='Редкость';wrap.append(el('span','director-overline','Общий рейтинг'),rating,rarityLabel,bar,el('p','director-caption','Общий показатель футболиста'))}
   else wrap.append(el('span','director-overline','Общий рейтинг'),rating,bar,rarityLabel,el('p','director-caption','Общий показатель футболиста'));
   panel.append(wrap)
  }else if(next==='lights'){
   const wrap=el('div','rarity-reveal');light=el('div','rarity-light-bars');for(let i=0;i<5;i++)light.append(el('span'));label=el('h2','director-headline','До выхода');wrap.append(light,label,el('p','director-caption','Готовится выход игрока'));panel.append(wrap)
  }
 }
 function update(t,reduced=false){
  if(!r)return;const next=shotAt(t,q);if(next!==shot)change(next);
  const c=r.cue,p=r.player;
  for(const key of ['club','position','rating','rarity'])if(t>=q[key])lock(key,t);
  if(next==='hero')return;
  host.classList.toggle('is-intro',next==='intro');
  const oldBeat=previousBeat;const beatList=c.accentCandidates||[];while(previousBeat+1<beatList.length&&beatList[previousBeat+1]<=t)previousBeat++;
  const delta=previousBeat>=0?t-beatList[previousBeat]:1;
  if(!reduced&&oldBeat!==previousBeat&&delta<.12&&((next==='reel'&&t<q.club)||(next==='rating'&&t<q.rating)||(next==='pitch'&&t<q.position)))onTick?.(t);
  arena.style.setProperty('--beat-flash',reduced?0:Math.max(0,1-delta/.24));
  arena.style.setProperty('--flood-level', q.merged?(t>=q.rating?clamp((t-q.rating)/.45):0):t>=q.rarity?1:clamp((t-q.lights)/(q.rarity-q.lights)));
  if(next==='reel'){
   const n=reelAt(t,q,reelCount,reduced);
   if(reduced&&t<q.club){reel.style.visibility='hidden';label.textContent='Подготовка эмблемы'}else{reel.style.visibility='visible';const index=n+3,base=Math.floor(index);const canvasDrawn=drawReel(index,t>=q.club);if(!canvasDrawn)for(let i=0;i<reelCells.length;i++){const slot=reelCells[i],j=base+i-3,slug=reelItems[j]||'';if(slot.slug!==slug){slot.slug=slug;if(slug){const k=clubs.indexOf(slug);if(atlasOK){slot.img.style.backgroundPosition=((k%6)*20)+'% '+(Math.floor(k/6)*100/3)+'%'}else{slot.img.style.backgroundImage='url(/crests/'+slug+'.png)';slot.img.style.backgroundPosition='center';slot.img.style.backgroundSize='contain'}}slot.cell.style.visibility=slug?'visible':'hidden'}const rel=j-index;slot.cell.style.setProperty('--offset',String(rel));slot.cell.classList.toggle('winner',t>=q.club&&j===reelCount+3);}
      label.textContent=t>=q.club?p.clubNameRu:'Кто выходит?'}
   reel.classList.toggle('confirmed',t>=q.club);if(t>=q.club)panel.querySelector('.director-caption').textContent='Клуб подтверждён';
  } else if(next==='pitch'){
   const progress=clamp((t-q.pitch)/(q.position-q.pitch));scan.setAttribute('y',20+(reduced?0:progress*242));scan.setAttribute('opacity',t>=q.position||reduced?'0':'.75');
   marker.setAttribute('visibility',t>=q.position&&positions[p.mainPos]?'visible':'hidden');
   if(q.merged&&scanMarker){const posList=Object.keys(positions),idx=Math.min(posList.length-1,Math.floor(progress*(posList.length-1))),code=posList[idx],xy=positions[code];scanMarker.setAttribute('cx',xy[0]);scanMarker.setAttribute('cy',xy[1]);scanMarker.setAttribute('visibility',t>=q.position||reduced?'hidden':'visible');label.textContent=t>=q.position?p.mainPos:reduced?'··':code;}else label.textContent=t>=q.position?p.mainPos:'··';panel.querySelector('.director-headline').textContent=t>=q.position?(names[p.mainPos]||p.mainPos):'Где играет?';if(q.merged)panel.querySelector('.director-overline').textContent=t>=q.position?'Точная позиция':'Сканирование поля';pitch.classList.toggle('confirmed',t>=q.position);
  } else if(next==='rating'){
   const score=scoreAt(t,q,p.overall,reduced);if(previousScore!==score){previousScore=score;rating.textContent=score===null?'—':String(score).padStart(2,'0');[...bar.children].forEach((n,i)=>n.classList.toggle('lit',score!==null&&i<Math.ceil(score/5)));}
   rating.classList.toggle('confirmed',t>=q.rating);if(t>=q.rating){panel.querySelector('.director-caption').textContent=q.merged?'Готовится выход игрока':'Рейтинг подтверждён';if(q.merged){rarityLabel.hidden=false;if(!rating.parentElement.classList.contains('rarity-confirmed')){rarityLabel.textContent=grade[p.rarity]+' карточка';rarityLabel.classList.remove('tuned-pending');rarityLabel.removeAttribute('aria-hidden');rating.parentElement.classList.add('rarity-confirmed');}}}
  } else if(next==='lights'){
   label.textContent=t>=q.rarity?grade[p.rarity].toUpperCase():'До выхода';light.classList.toggle('confirmed',t>=q.rarity);panel.querySelector('.director-caption').textContent=t>=q.rarity?title[p.rarity]:'Готовится выход игрока';
  }
  arena.dataset.directorDark=String(!reduced&&(p.rarity==='legend'||p.rarity==='epic')&&t>=q.blackout&&t<q.reveal);
 }
 return {start,update,reset,preload};
}
