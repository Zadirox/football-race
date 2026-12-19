import {META,modeConfig,TIMINGS} from './config.js'
import {durationLabel,seeded} from './service.js'
import {icon,asset,esc,theme,fullStyle} from './presentation.js'
import {createTrialAudio} from './audio.js'
import {TRIAL_MUSIC_KEY,musicPreference,saveMusicPreference} from './music-pref.js'
import {mountTrialReview,warehouseOutcome} from './review-view.js'
import {copy68,goal68,timing68,phaseCopy68 as ui} from './copy68.js'

const TIER_MEDAL=new Map([['Бронза','bronze'],['Серебро','silver'],['Золото','gold'],['Бриллиант','diamond']])
const tierMedal=(label)=>{
 const tier=TIER_MEDAL.get(label)
 return tier?'<img class="ft2-tier-medal" data-achievement-medal="'+tier+'" width="96" height="96" alt="" draggable="false" src="'+new URL('../art/reward/tiers/'+tier+'.svg',import.meta.url).href+'">':''
}

const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve))
const get=(root,sel)=>root.querySelector(sel)
const file=(path)=>new URL(path,import.meta.url).href
const style=(url,parent=document.head)=>{
 const el=document.createElement('link')
 el.rel='stylesheet';el.href=url
 const loaded=new Promise((res,rej)=>{el.onload=res;el.onerror=()=>rej(new Error('Не загрузилось оформление площадки.'))})
 parent.append(el)
 return {el,loaded}
}
const decode=async url=>{
 const im=new Image();im.decoding='async';im.src=url;await im.decode();return im
}
const bounded=(p,ms=12000)=>{
 let timer
 return Promise.race([p,new Promise((_,no)=>timer=setTimeout(()=>no(new Error('Ресурсы не готовы. Попробуй ещё раз.')),ms))]).finally(()=>clearTimeout(timer))
}
const loadShell=()=>{
 const sheets=[['fr-v2-trials-style','./player.css'],['fr-v66-chapters','./chapter66.css'],['fr-v67-editorial','./editorial67.css'],['fr-v68-polish','./polish68.css'],['fr-v69-night','./night69.css'],['fr-v69-review','./review69.css'],['fr-trial-music','./music-control.css'],['fr-director-shell-style','./director-shell.css'],['fr-round2-deferred-interiors','./round2-deferred-interiors.css']]
 const inserted=sheets.filter(([id])=>!document.getElementById(id)).map(([id,path])=>{
  const st=style(file(path));st.el.id=id;return st
 })
 return Promise.all(inserted.map(st=>st.loaded)).catch(e=>{inserted.forEach(st=>st.el.remove());throw e})
}
const shellBox=()=>`position:fixed;inset:0;margin:auto;box-sizing:border-box;padding:0;min-width:0;min-height:0;max-width:none;max-height:none;overflow:hidden;width:min(1560px,calc(100vw - clamp(12px,3vw,48px)));height:min(1040px,calc(100dvh - clamp(12px,3vh,36px)))`
function warmFonts(){
 if(!document.fonts)return Promise.resolve()
 const families=new Set(['FR Trial Display','FR67 Display','FR67 Body'])
 // Wait for these exact declared faces, independently of the current
 // placeholder's language or whether its rendered glyphs use that face yet.
 return Promise.all([...document.fonts].filter(font=>families.has(font.family.replace(/^["']|["']$/g,''))).map(font=>font.load()))
}
const nowMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
/** Native dialog, one game tree, no city map remount. Suitable for the isolated Lab too. */
export function createTrialPlayer({service,audioHost,audioVolumes,isMusicEnabled,onExit=()=>{},isReduced=nowMotion,isMuted=()=>false,returnKey='footballrace:v5:trial-return',trace=()=>{}}){
 const audio=createTrialAudio({host:audioHost,volumes:audioHost?{master:1,music:1,sfx:1,voice:1,ui:1}:audioVolumes,isMusicEnabled,capture:frame=>trace('trial-audio-'+frame.kind,frame)})
 const root=document.createElement('dialog')
 root.className='fr-trial-dialog fr-editorial67 fr-editorial68 fr-night69 fr-director-shell'
 root.setAttribute('aria-labelledby','fr-trial-title')
 root.dataset.testid='trial-overlay'
 root.dataset.shell='stable'
 let ctx=null, raf=0, seq=0, disposed=false,offMusic
 const warningSeen=new Set()
 const stop=()=>{if(raf)cancelAnimationFrame(raf);raf=0}
 const remember=(id)=>{try{
  if(id)sessionStorage.setItem(returnKey,id)
  else sessionStorage.removeItem(returnKey)
 }catch{}}
 function destroySurface(){
  if(!ctx)return
  clearTimeout(ctx.endTimer)
  ctx.cleanupReview?.();ctx.cleanupReview=null
  ctx.cleanupReaction?.();ctx.cleanupReaction=null
  stop();ctx.tutorialCleanup?.();ctx.tutorialCleanup=null
  if(ctx.host)ctx.game?.dispose?.(ctx.host)
  ctx.host=null
  ctx.css?.remove();ctx.css=null
 }
 function finish(){
  if(!ctx)return
  const from=ctx.id;seq++
  const origin=ctx.focus
  destroySurface();ctx=null
  audio.close();if(root.open)root.close();root.remove()
  if(origin?.isConnected)origin.focus({preventScroll:true})
  remember(null);onExit(from)
 }
 function dispose(){
  if(disposed)return
  disposed=true
  finish();document.removeEventListener('visibilitychange',visibility)
  globalThis.removeEventListener?.('storage',syncPreference);offMusic?.()
  void audio.dispose()
 }
 const active=c=>c===ctx&&!disposed
 const releaseTutorial=c=>{
  c.tutorialCleanup?.();c.tutorialCleanup=null
 }
 function surface(c,phase,content){
  if(!active(c))return false
  c.cleanupReview?.();c.cleanupReview=null
  c.cleanupReaction?.();c.cleanupReaction=null
  root.dataset.phase=phase;c.phase=phase;audio.setPhase?.(phase);root.removeAttribute('data-broadcast-clock')
  root.dataset.trialId=c.id
  document.documentElement.dataset.v6Trials=String((document.documentElement.dataset.v6TrialModes||'').split(',').includes(c.id))
  if(!root.isConnected)document.body.append(root)
  root.classList.toggle('fr-trial-quiet',c.reduced)
  root.innerHTML=content;root.scrollTop=0
  if(!root.open)root.showModal()
  trace('phase',{id:c.id,phase,time:performance.now()})
  return true
 }
 const closeButton=(label='Вернуться на карту')=>`<button type="button" class="ft2-close" data-t2="exit" title="${label}" aria-label="${label}">${icon('close',23)}</button>`
 const hero=(c,short=false)=>`<div class="ft2-hero ${short?'ft2-hero-short':''}" style="${fullStyle(c.id)}"><span>${icon(META[c.id].sigil,29)} <b>ТАЙНА ${META[c.id].chapter}</b></span></div>`
 const nightMark=(c,size)=>`<svg class="fr69-medal-mark" width="${size}" height="${size}" viewBox="0 0 96 96" aria-hidden="true"><path class="fr69-ring" d="M25 5h46l20 20v46L71 91H25L5 71V25Z"/><circle class="fr69-ring-inner" cx="48" cy="48" r="32"/><path class="fr69-ring-pin" d="M48 5v8m0 70v8M5 48h8m70 0h8"/><g transform="translate(24 24) scale(2)">${icon(META[c.id].sigil,24)}</g></svg>`
 const resultMark=(c,won)=>{
  // Reuse the game's actual symbol in one SVG coordinate space (no nested viewport).
  const glyph=icon(META[c.id].sigil,24).replace(/^<svg[^>]*>|<\/svg>$/g,'')
  return `<svg class="fr692-result-badge" viewBox="0 0 96 96" width="82" height="82" aria-hidden="true">
   <path class="fr692-badge-edge" d="M29 9h38l20 20v38L67 87H29L9 67V29Z"/>
   <path class="fr692-badge-inset" d="M31 15h34l16 16v34L65 81H31L15 65V31Z"/>
   <g class="fr692-badge-symbol" transform="translate(22.8 22.8) scale(2.1)" fill="none" stroke="currentColor" stroke-width="1.32" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
   <path class="fr692-badge-plaque" d="M38 81h20v12H38z"/>
   <path class="fr692-badge-state" d="${won?'m43 86 4 3 6-5':'M42 87h12'}"/>
  </svg>`
 }
 const focusHeader=()=>get(root,'#fr-trial-title')?.focus({preventScroll:true})
 const label=(title)=>`<h2 id="fr-trial-title" tabindex="-1">${title}</h2>`
 const closeFooter=()=>'<button class="ft2-secondary" type="button" data-t2="exit">На карту</button>'
 const musicButton=()=>'<button class="ft2-secondary fr-trial-music" type="button" data-t2="music" aria-label="Музыка испытания" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 17V5l11-2v12M9 8l11-2M9 17c0 1.6-1.6 3-3.5 3S2 19.1 2 17.5 3.6 15 5.5 15 9 15.4 9 17Zm11-2c0 1.6-1.6 3-3.5 3S13 17.1 13 15.5s1.6-2.5 3.5-2.5 3.5.4 3.5 2Z"/><path class="mute-line" d="M3 3l18 18"/></svg><span>Музыка</span></button>'
 function paintMusicControl(c){
  if(!c||!active(c))return
  const el=get(root,'[data-t2="music"]')
  if(!el)return
  const global=audio.globalMusicEnabled()
  el.setAttribute('aria-pressed',String(global&&c.music))
  el.setAttribute('aria-disabled',String(!global))
  el.dataset.focusPause=String(global&&c.music&&c.focusQuiet)
  el.title=global?(c.music?(c.focusQuiet?'Музыка включена. Во время показа улик и символов фон на паузе.':'Выключить музыку испытания'):'Включить музыку испытания'):'Музыка отключена в общих настройках'
 }
 function syncMusicGate(){
  audio.refreshMusicGate()
  paintMusicControl(ctx)
 }
 function syncPreference(e){
  if(!ctx||e.key!==TRIAL_MUSIC_KEY&&e.key!==null)return
  ctx.music=musicPreference(ctx.id)
  audio.setMusicChoice(ctx.music)
  paintMusicControl(ctx)
 }

 function showLoading(c){
  const m=META[c.id];
  surface(c,'loading',closeButton()+`<div class="fr69-loading-plate" style="${fullStyle(c.id)}" aria-hidden="true"></div><div class="ft2-sheet fr69-loading-sheet">
    <i class="fr69-kicker">ЗИМНЯЯ СТОЛИЦА <span>ИСПЫТАНИЕ ${m.chapter}</span></i>
    ${nightMark(c,82)}${label(m.title)}<p role="status">${c.resume?'Возвращаем в игру. Таймер попытки продолжает идти.':'Готовим площадку. Таймер ещё не идёт.'}</p><div class="ft2-loader" aria-hidden="true"></div>
  </div>`)
  focusHeader()
 }
 function failLoad(c,e,moduleFailed=false){
  if(!active(c))return
  destroySurface()
  trace('load-failed',{id:c.id,kind:moduleFailed?'module':'resources',errorType:e?.name??'Error'})
  const preserved=c.resume?'Таймер начатой попытки продолжает идти.':'Попытка не израсходована.'
  const recover=moduleFailed
   ? '<button type="button" data-t2="reload-page" class="ft2-primary">Обновить страницу</button>'
   : '<button type="button" data-t2="retry-load" class="ft2-primary">Загрузить ещё раз</button>'
  const help=moduleFailed&&!c.resume?' После обновления снова открой испытание.':''
  surface(c,'error',closeButton()+hero(c,true)+`<div class="ft2-sheet">${label('Площадка не загрузилась')}<p role="status">${preserved}${help}</p><div class="ft2-actions">${recover}${closeFooter()}</div></div>`)
  focusHeader()
 }
 async function prepare(c){
  if(!active(c))return
  showLoading(c)
  let ticket,loadingModule=false
  try{
   await bounded(loadShell())
   if(!active(c))return
   loadingModule=true
   ticket=await bounded(service.prepare(c.id))
   loadingModule=false
   if(!active(c))return
   const game=ticket.game;c.game=game;c.ticket=ticket
   const css=game.css?style(file('./games/'+game.css)):null
   c.css=css?.el??null
   const urls=[...new Set([asset(c.id),...(game.assets??[])])]
   const [,images]=await bounded(Promise.all([Promise.resolve(css?.loaded),Promise.all(urls.map(decode)),warmFonts()]))
   if(!active(c))return
   c.images=images
   // The game view itself must survive setup and register its controls before Start.
   // Warm it with an independent fixture behind an inert hidden sandbox; true task not yet minted.
   const warm=document.createElement('div')
   warm.className='ft2-host trial-'+c.id;warm.inert=true;warm.setAttribute('aria-hidden','true')
   warm.style.cssText='position:absolute;width:100%;height:auto;visibility:hidden;pointer-events:none;left:0;top:0;'
   root.append(warm)
   try{game.view(warm,game.start(seeded('view-preflight-v2:'+c.id),modeConfig(c.mode,c.id)),{send(){},sound(){},timer(){},record(){},now:()=>0,reduced:c.reduced,preflight:true})}
   finally{
    c.stagedBoard=warm.cloneNode(true)
    c.stagedBoard.removeAttribute('style')
    game.dispose?.(warm);warm.remove()
   }
   await nextPaint()
   if(!active(c))return
   trace('ready',{id:c.id,resources:urls.length,time:performance.now()})
   await service.reconcile(c.id)
   if(!active(c))return
   const already=service.getAttempt(c.id)
   if(already)return showPlay(c,already)
   const status=service.status(c.id)
   if(status.state==='cooldown'||status.state==='revealed')return showResult(c,service.getLast?.(c.id)??status.last,status.state==='revealed')
   if(c.resume&&service.getLast(c.id))return showResult(c,service.getLast(c.id))
   showIntro(c)
  }catch(e){if(active(c))failLoad(c,e,loadingModule&&e instanceof TypeError)}
 }
 function showIntro(c){
  if(!active(c))return
  releaseTutorial(c)
  const m=META[c.id], copy=copy68[c.id], timing=timing68(c.id,c.mode)
  surface(c,'ready',closeButton()+`<div class="ft2-body-scroll" data-t2-scroll><section class="fr66-entry">
    <div class="fr66-poster" style="${fullStyle(c.id)}" aria-hidden="true"><span class="fr67-masthead">FOOTBALLRACE <small>ЗИМНЯЯ СТОЛИЦА</small></span><span class="fr66-number">${m.chapter}</span><div class="fr66-sigil">${nightMark(c,126)}</div><span class="fr67-caption">${m.type}</span></div>
    <div class="ft2-sheet fr66-copy"><p class="ft2-eyebrow"><span class="fr67-mark">ИСПЫТАНИЕ ${m.chapter}</span> <span>${esc(copy.caption)}</span></p>
    ${label(m.title)}<p class="fr68-teaser">${esc(copy.teaser)}</p>
    <p class="ft2-instruction">${esc(copy.rule)}</p>
    <p class="fr66-goal">${icon('check',16)} <strong>${esc(goal68(c.id,c.mode))}</strong></p>
    ${timing?`<small class="fr68-timing">${esc(timing)}</small>`:''}
    <p class="fr68-tip">${icon('detect',16)} <span>${esc(copy.tip)}</span></p>
    <div class="ft2-actions"><button type="button" class="ft2-primary" data-t2="confirm">${esc(copy.start)} ${icon('arrow',18)}</button><button type="button" class="ft2-secondary" data-t2="tutorial">${ui.tutorial}</button></div>
    <small>Тренировка не тратит попытку.</small></div>
    </section></div>`)
  focusHeader()
 }
 function tutorial(c){
  const m=META[c.id]
  surface(c,'tutorial',`<div class="ft2-bar"><div><p class="ft2-eyebrow">Тренировка</p>${label(m.title)}</div>${closeButton()}</div>
    <div class="ft2-tutorial-note">${ui.training}</div><div class="ft2-stage-reserve"><div class="ft2-body-scroll" data-t2-scroll><div class="ft2-host trial-${c.id}" data-t2-body></div></div></div>
    <div class="ft2-playfoot"><span data-t2-tutorial-status role="status"></span><button class="ft2-secondary" type="button" data-t2="return-intro">${ui.skip}</button></div>`)
  const host=get(root,'[data-t2-body]')
  const api={sound:(kind,n)=>audio.sound(kind,n),playVoice:href=>audio.playVoice(href),done:()=>{
   if(!active(c)||c.phase!=='tutorial')return
   get(root,'[data-t2-tutorial-status]').textContent=ui.trained
   const button=get(root,'[data-t2="return-intro"]');if(button){button.className='ft2-primary';button.textContent='Дальше';}
   trace('tutorial-complete',{id:c.id})
  },reduced:c.reduced,isMuted:()=>isMuted()}
  if(c.game.tutorial){const release=c.game.tutorial(host,api);if(typeof release==='function')c.tutorialCleanup=release}
  else{
   host.innerHTML='<div class="ft2-fallback"><p>'+esc(copy68[c.id].rule)+'</p><button class="ft2-primary" type="button">Понятно</button></div>'
   get(host,'button').onclick=()=>api.done()
  }
  focusHeader()
  trace('tutorial-open',{id:c.id})
 }
 async function confirm(c){
  if(c.phase!=='ready'||c.starting)return
  c.starting=true
  const b=get(root,'[data-t2=confirm]');b.disabled=true
  root.dataset.phase='confirm-start';trace('phase',{id:c.id,phase:'confirm-start',time:performance.now()})
  try{
   await Promise.race([audio.ready(),new Promise(resolve=>setTimeout(resolve,300))])
   if(!active(c)||document.hidden){if(active(c))showIntro(c);return}
   const beforeStart=(c.id==='fan'||c.id==='manholeUltra')&&typeof c.game.preload==='function'?async deck=>{
    if(!active(c)||document.hidden)return false
    b.textContent='Готовим вопросы…'
    await bounded(Promise.resolve(c.game.preload(deck,{all:true})))
    return active(c)&&!document.hidden
   }:undefined
   const {attempt}=await service.start(c.id,{seed:c.seed,mode:c.mode,readyTicket:c.ticket,beforeStart})
   if(active(c)){if(attempt)showPlay(c,attempt);else showIntro(c)}
  }catch(e){if(active(c))failLoad(c,e)}
  finally{c.starting=false}
 }
 function showPlay(c,a){
  if(!active(c))return
  remember(c.id)
  if(c.id==='fan'||c.id==='manholeUltra')void Promise.resolve(c.game.preload?.(a.game)).catch(()=>{})
  c.a=a;c.lastCount=0;c.playing=false;c.deadline=null;c.tracked=null;c.nextTick=0;c.lastFrame=performance.now();c.renderCount=0;c.playOpened=performance.now();c.fpsAt=performance.now();c.presented=0
  surface(c,'countdown',`<div class="ft2-bar"><div class="ft2-bar-title">${icon(META[c.id].sigil,25)}<div><p class="ft2-eyebrow">${META[c.id].type}</p>${label(META[c.id].title)}</div></div><div class="ft2-clock"><span data-t2-clock-name>До старта</span><b data-t2-clock>—</b><i data-t2-clock-line></i><small data-t2-low-caption>Последние секунды</small><span class="fr692-sr" data-t2-low-live role="status" aria-live="polite"></span></div>${closeButton('Выйти из испытания, таймер продолжится')}</div>
  <div class="ft2-hud"><span data-t2-hud></span><span data-t2-fps></span></div>
  <div class="ft2-stage-reserve">
   <div class="ft2-body-scroll" data-t2-scroll><div class="ft2-host trial-${c.id}" data-t2-body tabindex="-1" aria-label="Игровая площадка" inert></div></div>
   <div class="ft2-count" data-t2-count-cover style="${fullStyle(c.id)}" aria-hidden="true"><i class="fr68-count-sigil" aria-hidden="true">${nightMark(c,86)}</i><span>${esc(copy68[c.id].count)}</span><strong data-t2-count-value>3</strong></div>
  </div>
  <div class="ft2-playfoot"><span>На карте таймер не остановится.</span><div class="fr-trial-music-actions">${musicButton()}${closeFooter()}</div></div>`)
  c.host=get(root,'[data-t2-body]');c.timerVal=get(root,'[data-t2-clock]');c.clockLine=get(root,'[data-t2-clock-line]');c.clockLabel=get(root,'[data-t2-clock-name]');c.hud=get(root,'[data-t2-hud]');c.fpsNode=get(root,'[data-t2-fps]')
  c.clockNode=c.timerVal.closest('.ft2-clock');c.lowLive=get(root,'[data-t2-low-live]')
  c.isBroadcast=c.id==='fan'||c.id==='manholeUltra'
  c.cover=get(root,'[data-t2-count-cover]');c.countValue=get(root,'[data-t2-count-value]')
  if(c.stagedBoard){c.host.append(...c.stagedBoard.cloneNode(true).childNodes)}
  if(c.isBroadcast)root.toggleAttribute('data-broadcast-clock',true)
  paintMusicControl(c)

  c.api={send:(action)=>apply(c,action),sound:(kind,n)=>audio.sound(kind,n),playVoice:href=>audio.playVoice(href),arrange:n=>audio.setArrangement(n),record:(kind,d)=>trace(kind,{...d,id:c.id}),now:()=>service.now()-c.a.startAt,reduced:c.reduced,isMuted:()=>isMuted(),timer:(deadline,name)=>timer(c,deadline,name)}
  if(c.api.now()<0)paintCount(c,c.api.now())
  else startPlaying(c)
  focusHeader()
  if(active(c)&&!raf)raf=requestAnimationFrame(stamp=>frame(c,stamp))
 }
 function timer(c,d,label='Время'){
  c.deadline=Number.isFinite(d)?d:null;c.clockLabel.textContent=label
 }
 function paintCount(c,t){
  const n=Math.max(1,Math.ceil(-t/1000))
  if(c.lastCount===n)return
  c.lastCount=n;c.timerVal.textContent=String(n)
  c.countValue.textContent=String(n)
  // Restart only the numeral's visual pulse, not the board, scrollport or overlay.
  if(!c.reduced&&typeof c.countValue.animate==='function')c.countValue.animate([{opacity:.34,scale:'1.10'},{opacity:1,scale:'1'}],{duration:420})
  audio.sound('tick',n)
 }
 function startPlaying(c){
  c.host.replaceChildren()
  c.focusQuiet=c.id==='grinch'||c.id==='magic'
  audio.setFocusQuiet(c.focusQuiet);paintMusicControl(c)
  c.playing=true;root.dataset.phase='playing';c.phase='playing';audio.setPhase?.('playing')
  trace('playing',{id:c.id,time:performance.now(),elapsed:c.api.now()})
  audio.sound('start');paint(c)
  if(!active(c)||c.phase!=='playing')return
  c.host.inert=false;c.cover.hidden=true;c.host.focus({preventScroll:true})
 }
 function paint(c){
  const s=c.a.game,t=c.api.now()
  timer(c,s.deadline)
  try{
   c.game.view(c.host,s,c.api)
   const focus=c.id==='grinch'&&s.phase==='study'||c.id==='magic'&&s.phase!=='input'
   if(c.focusQuiet!==focus){c.focusQuiet=focus;audio.setFocusQuiet(focus);paintMusicControl(c)}
   if(c.isBroadcast){
    const studio=get(c.host,'.ft-board.ft-v67 .ft-score')
    if(studio)studio.append(c.clockNode)
    else get(root,'.ft2-bar .ft2-close')?.before(c.clockNode)
    root.toggleAttribute('data-broadcast-clock',!!studio)
   }
   if(c.playing&&root.open&&!document.hidden)service.present?.(c.id,c.game,c.a.id,s)
  }catch(e){fault(c,'renderer',e);return}
  if(c.tracked?.deadline!==c.deadline)c.tracked={deadline:c.deadline,began:t}
  const h=c.game.hud?.(s,t);c.hud.textContent=typeof h==='string'?h:[h?.label,h?.value].filter(Boolean).join(' · ')
  c.renderCount++
 }
 function fault(c,kind,error){
  if(!active(c))return
  if(error)console.error(error)
  if(c.a)service.recordDemoFault(c.id,c.a.id,kind)
  c.a=null;remember(null);if(c.host)c.game.dispose?.(c.host);c.host=null;stop()
  surface(c,'technical',closeButton()+hero(c,true)+`<div class="ft2-sheet">${label('Проблема на площадке')}<p>Попытка не засчитана. Можно сразу начать заново.</p><div class="ft2-actions"><button class="ft2-primary" type="button" data-t2="retry-load">Подготовить заново</button>${closeFooter()}</div></div>`)
  focusHeader()
 }
 function apply(c,action){
  if(!active(c)||!c.playing||c.api.now()<0||c.phase==='outro')return
  let out
  try{out=service.advance(c.id,c.game,action,c.a.id)}catch(e){fault(c,'simulation',e);return}
  if(out.result){
   stop();c.playing=false;remember(null)
   if(out.result.won&&out.terminal&&!c.reduced&&['gift','chimneySanta'].includes(c.id)){
    root.dataset.phase='outro';c.phase='outro';audio.setPhase?.('outro')
    try{if(c.game.outro)c.game.outro(c.host,out.terminal,c.api);else c.game.view(c.host,out.terminal,c.api)}catch{}
    c.endTimer=setTimeout(()=>showResult(c,out.result),780)
   }else showResult(c,out.result)
   return
  }
  if(!out.active&&service.getAttempt(c.id)?.id!==c.a.id){finish();return}
  if(out.changed&&out.attempt){c.a=out.attempt;paint(c)}
 }
 function frame(c,stamp){
  raf=0
  if(!active(c)||document.hidden||!root.open||!['countdown','playing'].includes(c.phase))return
  const elapsed=c.api.now()
  if(elapsed<0)paintCount(c,elapsed)
  else{
   if(!c.playing)startPlaying(c)
   if(!active(c)||c.phase!=='playing')return
   if(c.game.inspectFrame?.(c.host,elapsed)==='presentation'){fault(c,'presentation');return}
   if(stamp>=c.nextTick){c.nextTick=stamp+(c.id==='magic'?0:40);apply(c,{type:'tick'});}
   if(!active(c)||c.phase!=='playing')return
   try{c.game.animate?.(c.host,c.a.game,elapsed,c.api)}catch(e){fault(c,'renderer',e);return}
   const d=c.deadline,remaining=d==null?null:d-elapsed,phase=c.a.game?.phase
   // Only warn for a real player deadline. Don't warn about football feedback,
   // previews, or the Magic symbol presentation itself.
   const activeDeadline=(!c.isBroadcast||phase==='question')&&(c.id!=='magic'||phase==='input')
   const low=activeDeadline&&remaining!==null&&remaining>0&&remaining<=5000
   if(low){
    const key=c.a.id+':'+d
    if(!warningSeen.has(key)){
     warningSeen.add(key)
     if(warningSeen.size>128)warningSeen.delete(warningSeen.values().next().value)
     c.lowKey=key;c.lowSecond=Math.ceil(remaining/1000)
     audio.sound('time-low')
     trace('time-warning',{id:c.id,deadline:d,remaining})
    }else{
     const second=Math.ceil(remaining/1000)
     // Do not catch up omitted sounds after a frame skip. The primary deadline
     // owns the quiet 4–1 count, never an urgent order/NPC/decorative timer.
     if(c.lowKey===key&&second<5&&second!==c.lowSecond){
      c.lowSecond=second;audio.sound('time-count',second)
     }
    }
   }
   if(c.clockNode.hasAttribute('data-low')!==low){
    c.clockNode.toggleAttribute('data-low',low)
    c.lowLive.textContent=low?'Осталось пять секунд или меньше':''
   }
   c.timerVal.toggleAttribute('data-low',low)
   if(remaining!==null){
    const val=durationLabel(remaining);if(c.timerVal.textContent!==val)c.timerVal.textContent=val
    const ratio=Math.max(0,Math.min(1,remaining/Math.max(500,d-(c.tracked?.began??0))))
    c.clockLine.style.transform='scaleX('+ratio.toFixed(3)+')';if(c.isBroadcast)c.clockNode.style.setProperty('--fr67-clock',ratio.toFixed(3));
   }else{if(c.timerVal.textContent!=='—')c.timerVal.textContent='—';c.clockLine.style.transform='scaleX(0)'}
  }
  c.presented++
  if(stamp-c.fpsAt>=1000){const fps=Math.round(c.presented*1000/(stamp-c.fpsAt))
   if(c.qa)c.fpsNode.textContent=fps+' кадр/с'
   trace('fps',{id:c.id,fps,frames:c.presented,renderCount:c.renderCount})
   c.presented=0;c.fpsAt=stamp
  }
  raf=requestAnimationFrame(s=>frame(c,s))
 }
 function showResult(c,r,archive=false){
  if(!active(c))return
  if(c.host)c.game.dispose?.(c.host);c.host=null;c.a=null;remember(null)
  c.playing=false;stop();c.result=r??null
  const cooled=service.status(c.id);const won=cooled.state==='revealed'||r?.won===true
  const wh=c.id==='passenger'?warehouseOutcome(r?.review):null
  const m=META[c.id], copy=copy68[c.id], title=wh?.heading??(won?copy.win:cooled.state==='cooldown'&&!r?'На перезарядке':copy.lose)
  const art=`<div class="ft2-result-bg" aria-hidden="true" style="${fullStyle(c.id)}"></div>`
  const progress=service.snapshot().progress
  surface(c,'result',closeButton()+art+`<div class="ft2-body-scroll ft2-result-scroll" data-t2-scroll><div class="ft2-result ${won?'ft2-win':''}" data-won="${won}">
   <div class="ft2-medal fr692-result-medal" aria-hidden="true">${resultMark(c,won)}</div>
   <p class="ft2-eyebrow">${m.title}</p>${label(title)}
   <div class="fr66-outcome" aria-label="${won?'Победа':'Поражение'}">${won?ui.won:r?.demoForced?'Поражение · QA':ui.lost}</div>
   ${(wh?.text??r?.reason)?`<p class="fr68-case-summary">${esc(wh?.text??r.reason)}</p>`:''}
   ${wh?`<div class="ft2-score">${wh.shipped} / ${wh.goal} заказов · ${wh.errors} ошибок <small>Допустимо: ${wh.maxErrors}</small></div>`:r?.score?`<div class="ft2-score">${esc(r.score)}</div>`:''}
   ${won?`<div class="ft2-goal"><span>ОХОТНИК ЗА СЕКРЕТАМИ</span><strong class="ft2-rank-progress">${tierMedal(progress.tier)}<span>${progress.solved} / ${progress.total}${progress.tier?' · '+esc(progress.tier):''}</span></strong><progress class="fr68-progress" aria-label="Раскрыто тайн" max="${progress.total}" value="${progress.solved}"></progress></div>`:''}
   ${cooled.state==='cooldown'?`<div class="ft2-goal"><span>СЛЕДУЮЩАЯ ПОПЫТКА · ПАУЗА 4 Ч</span><strong>${durationLabel(cooled.cooldownUntil-service.now())}</strong></div>`:''}
   <div class="ft2-actions">${r?'<button type="button" class="ft2-primary" data-t2="review">Разобрать попытку</button>':''}<button type="button" class="${r?'ft2-secondary':'ft2-primary'}" data-t2="exit">Вернуться на карту ${icon('arrow',18)}</button>
   ${!c.reviewOnly&&!won&&cooled.state==='available'?'<button type="button" class="ft2-secondary" data-t2="retry-load">Повторить</button>':''}</div>
   </div></div>`)
  if(!archive){
   audio.sound(won?'win':'lose')
   if(c.api&&r&&c.game?.resultReaction){
    try{const clean=c.game.resultReaction(r,c.api,get(root,'.ft2-result'));c.cleanupReaction=()=>{audio.stopVoice();if(typeof clean==='function')clean()}}catch{}
   }
  }
  focusHeader()
  trace('result',{id:c.id,won,score:r?.score??null})
 }
 function showReview(c,r){
  if(!active(c)||!r||service.getAttempt?.(c.id)||service.status(c.id).state==='active')return false
  c.result=r;c.playing=false;stop()
  const m=META[c.id]
  surface(c,'review',`<header class="r53-header fr691-review-hero">
   <div class="fr691-review-art" style="${fullStyle(c.id)}" aria-hidden="true"></div>
   <span class="fr68-review-sigil" aria-hidden="true">${nightMark(c,72)}</span>
   <div><p class="ft2-eyebrow">${esc(m.title)}</p>${label(ui.review)}<small class="fr68-review-deck">${esc(copy68[c.id].review)}</small></div>${closeButton()}
   </header><section class="r53-content fr691-review-content ft2-body-scroll" data-t2-scroll data-t2-review-content aria-label="Сведения о завершённой попытке"></section><footer class="r53-footer fr691-review-footer"><span aria-hidden="true">❄ <b>Зимняя столица</b></span>
   <button type="button" class="ft2-primary" data-t2="review-back">К результату</button>
   <button type="button" class="ft2-secondary" data-t2="exit">На карту</button></footer>`)
  c.cleanupReview=mountTrialReview(get(root,'[data-t2-review-content]'),r.review,c.id,{reduced:c.reduced})
  focusHeader()
  trace('review',{id:c.id,attemptId:r.attemptId??null,available:!!r.review})
  return true
 }
 async function startArchived(c,r){
  try{await bounded(loadShell());if(!active(c))return
   if(!showReview(c,r))finish()
  }catch(e){if(active(c))failLoad(c,e)}
 }
 function visibility(){
  audio.setSuspended?.(document.hidden)
  if(!ctx)return
  const c=ctx
  if(document.hidden){stop();if(c.host)c.game?.suspend?.(c.host);return}
  if(['countdown','playing'].includes(c.phase)&&!raf){c.nextTick=0;c.presented=0;c.fpsAt=performance.now();raf=requestAnimationFrame(stamp=>frame(c,stamp))}
 }
 document.addEventListener('visibilitychange',visibility)
 root.addEventListener('close',()=>{if(!root.open)finish()})
 root.addEventListener('cancel',e=>{e.preventDefault();finish()})
 root.addEventListener('pointerdown',e=>{
  if(ctx&&!isMuted())void audio.ready()
  // Pointer activation must not steal keyboard/drag focus from the live arena.
  if(e.target.closest?.('[data-t2="music"]'))e.preventDefault()
 },{capture:true})
 root.addEventListener('keydown',()=>{if(ctx&&!isMuted())void audio.ready()},{passive:true,capture:true})
 root.addEventListener('pointerover',e=>{
  const button=e.target.closest?.('button[data-t2]')
  if(e.pointerType==='mouse'&&button&&!button.disabled&&!button.contains(e.relatedTarget))audio.sound('hover')
 })
 root.addEventListener('focusin',e=>{if(e.target.matches?.('button[data-t2]:focus-visible'))audio.sound('focus')})
 root.addEventListener('click',e=>{
  if(!ctx)return
  const el=e.target.closest?.('[data-t2]')
  if(!el)return
  if(el.dataset.t2!=='exit'&&el.dataset.t2!=='music')audio.sound('ui-click')
  const c=ctx
  switch(el.dataset.t2){
   case 'exit':finish();break
   case 'music':{
    if(!audio.globalMusicEnabled())return
    const next=!c.music;c.music=next
    saveMusicPreference(c.id,next)
    audio.setMusicChoice(next);paintMusicControl(c)
    trace('trial-music-preference',{id:c.id,enabled:next})
    break
   }
   case 'tutorial':tutorial(c);break
   case 'return-intro':showIntro(c);break
   case 'confirm':void confirm(c);break
   case 'review':if(c.phase==='result'&&c.result)showReview(c,c.result);break
   case 'review-back':if(c.phase==='review'&&c.result)showResult(c,c.result,true);break
   case 'reload-page':location.reload();break
   case 'retry-load':destroySurface();if(c.reviewOnly)void startArchived(c,c.result);else void prepare(c);break
  }
 })
 function open(id,opts={}){
  if(disposed||ctx||!Object.hasOwn(META,id))return false
  const status=service.status(id)
  if(status.state==='unseen')return false
  const reviewOnly=opts.reviewOnly===true,result=reviewOnly?(service.getLast?.(id)??status.last):null
  if(reviewOnly&&(status.state==='active'||!result||service.getAttempt?.(id)))return false
  ctx={reviewOnly,result,id,music:musicPreference(id),mode:opts.mode??'standard',seed:opts.seed,qa:opts.qa===true,focus:document.activeElement,reduced:isReduced(),css:null,resume:status.state==='active',token:++seq}
  root.style.cssText=theme(id)+';'+shellBox()
  if(reviewOnly){void startArchived(ctx,result);return true}
  audio.setMute(isMuted());audio.open(id,{deferUnlock:opts.deferUnlock===true,music:ctx.music})
  void prepare(ctx);return true
 }
 try{offMusic=audioHost?.subscribeMusicEnabled?.(syncMusicGate)}catch{}
 globalThis.addEventListener?.('storage',syncPreference)
 return Object.freeze({open,dispose,close:finish,setMute:flag=>{audio.setMute(!!flag);paintMusicControl(ctx)},
  setVolumes:next=>{audio.setVolumes(next);paintMusicControl(ctx)},refreshMusicGate:syncMusicGate,current:()=>ctx?.id??null})
}
