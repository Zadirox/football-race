'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { acquireRewardCinematicAudio, isMuted } from '@/lib/audio';
import styles from './reward-journey.module.css';
import { triumphOpeningPresentation, type ChestTier } from '@/lib/game/triumph-opening-presentation';
export type { ChestTier } from '@/lib/game/triumph-opening-presentation';

const TIERS = ['professional', 'master', 'elite', 'legend'] as const;
export const TIER_TITLE: Record<ChestTier, string> = {professional:'Сундук Профессионала',master:'Сундук Мастера',elite:'Сундук Элиты',legend:'Сундук Легенды',santa:'Подарок Санты'};
export function tierArt(level: unknown, santa = false): ChestTier { return santa ? 'santa' : TIERS[(typeof level === 'number' && Number.isInteger(level) ? level : 1)-1] ?? 'professional'; }
export const chestPoster = (tier: ChestTier, open: boolean) => `/triumph-cinema/posters/${tier}-${open?'open':'closed'}.png`;
type Scene = {open(): boolean; skip(): boolean; dispose(): boolean; unlockAudio(): unknown; setMuted(value:boolean): void; setVolume(value:number): void};
let sceneModule:Promise<any>|undefined;
export function preloadRewardCinema(){
 const url='/triumph-cinema/cinema/index.app.js';
 sceneModule??=import(/* webpackIgnore: true */ url).catch(error=>{sceneModule=undefined;throw error;});
 return sceneModule;
}
const UPGRADE_BEAT_MS = 700;
const UPGRADE_CUE = '/triumph-cinema/audio/upgrade.ogg';
const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type SceneInput = {base: ChestTier; final: ChestTier; replay?: boolean; context?: AudioContext | null};

export function RewardJourneyDialog({children,onDismiss,label,qa}: {children:ReactNode;onDismiss():void;label:string;qa?:boolean}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node=ref.current;
    if (!node) return;
    const before=document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node.showModal();
    return () => {if(node.open) node.close(); if(before?.isConnected)before.focus({preventScroll:true});};
  },[]);
  return createPortal(<dialog className={styles.dialog} data-reward-journey ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();onDismiss();}} lang="ru">
    {qa && <p className={styles.qa}>ВИЗУАЛЬНАЯ ПРОВЕРКА · БЕЗ ИГРОВОЙ ВЫДАЧИ</p>}
    <button className={styles.close} type="button" aria-label="Закрыть награду" onClick={onDismiss}>×</button>
    {children}
  </dialog>,document.body);
}

export function RewardJourneyStage({base,reveal,readyScene,settled,openedArt,onChoice,onReplayEnd,children}: {
  base:ChestTier; reveal:ChestTier; readyScene:SceneInput | null; settled:boolean; openedArt:boolean; onChoice():void; onReplayEnd():void; children?:ReactNode;
}) {
  const mount=useRef<HTMLDivElement>(null);
  const scene=useRef<Scene | null>(null);
  const skipRequested=useRef(false);
  const handlers=useRef({onChoice,onReplayEnd}); handlers.current={onChoice,onReplayEnd};
  const [failed,setFailed]=useState(false);
  const [announcement,setAnnouncement]=useState(false);
  const stopCue=useRef<(() => void) | null>(null);
  const abortStartup=useRef<(() => void) | null>(null);
  const [motion,setMotion]=useState<'wait'|'play'|'finished'>('wait');
  const [muted,setMuted]=useState(()=>{try{return isMuted();}catch{return true;}});
  const [volume,setVolume]=useState(.85);
  const sound=useRef({muted,volume}); sound.current={muted,volume};
  const seen=useRef(false);
  const [hasCanvas,setHasCanvas]=useState(false);

  const presentation=readyScene?triumphOpeningPresentation(readyScene.base,readyScene.final):null;
  const displayTier=settled?reveal:presentation?.tier??base;
  const finishStatic=useRef<(input:SceneInput)=>void>(()=>{});
  finishStatic.current=(input)=>{
    if(seen.current)return;
    seen.current=true;
    setHasCanvas(false);setMotion('finished');setAnnouncement(false);
    if(input.replay)handlers.current.onReplayEnd();else handlers.current.onChoice();
  };

  useEffect(()=>{
    if(!readyScene || !mount.current) return;
    let cancelled=false;
    let openingFrame=0;
    let timer:number|undefined;
    const cueAbort=new AbortController();
    const modelAbort=new AbortController();
    const el=mount.current;
    const plan=triumphOpeningPresentation(readyScene.base,readyScene.final);
    const reduced=prefersReduced();
    // The short upgrade cue precedes scene-ready. Take its claim before
    // starting the fetch; a warm decode must never race a still-audible map.
    let releaseMusic=plan.upgrade?acquireRewardCinematicAudio('instant'):undefined;
    let finished=false;
    const release=()=>{releaseMusic?.();releaseMusic=undefined;};
    const completeMedia=()=>{finished=true;if(!stopCue.current)release();};
    const announcedAt=performance.now();
    const stopAccent=()=>{cueAbort.abort();stopCue.current?.();stopCue.current=null;};

    if(plan.upgrade){
      setAnnouncement(true);
      const ctx=readyScene.context;
      if(ctx&&!sound.current.muted&&sound.current.volume>0){
        void fetch(UPGRADE_CUE,{signal:cueAbort.signal}).then(response=>{
          if(!response.ok)throw new Error('Upgrade audio unavailable');
          return response.arrayBuffer();
        }).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{
          // A delayed download must not play on top of the opening or after Skip.
          if(cancelled||cueAbort.signal.aborted||seen.current||document.hidden||ctx.state!=='running'||
            sound.current.muted||performance.now()-announcedAt>300)return;
          const source=ctx.createBufferSource(), gain=ctx.createGain();
          const now=ctx.currentTime, duration=Math.min(.68,buffer.duration), level=sound.current.volume*.52;
          source.buffer=buffer;
          source.connect(gain);gain.connect(ctx.destination);
          gain.gain.setValueAtTime(level,now);
          gain.gain.setValueAtTime(level,now+duration*.48);
          gain.gain.linearRampToValueAtTime(0,now+duration);
          let cleaned=false;
          const stop=()=>{
            if(cleaned)return;
            cleaned=true;
            try{source.stop();}catch{}
            source.disconnect();gain.disconnect();
            if(stopCue.current===stop)stopCue.current=null;
            if(finished)release();
          };
          source.onended=stop;
          stopCue.current=stop;
          source.start(now,0,duration);
        }).catch(()=>{});
      }
    }

    // Transfer the final model behind the lightweight announcement, but don't
    // parse or render it until the player has had time to see the announcement.
    const modulePromise=reduced?null:preloadRewardCinema();
    const modelBytes=modulePromise?.then(module=>{
      if(cancelled||skipRequested.current)throw new DOMException('Показ закрыт','AbortError');
      return module.preloadFinalChest(plan.tier,modelAbort.signal) as Promise<ArrayBuffer>;
    });
    void modelBytes?.catch(()=>{});
    const start=()=>{
      if(cancelled||skipRequested.current)return;
      setAnnouncement(false);
      if(reduced){cueAbort.abort();completeMedia();finishStatic.current(readyScene);return;}
      void modulePromise?.then(module=>{
        if(cancelled||skipRequested.current)return;
        const h:Scene=module.createTriumphScene({mount:el,...plan.model,
          kind:plan.tier==='santa'?'santa':'triumph',mode:readyScene.replay?'replay':'normal',
          presentationFastPath:true, finalModelBytes:modelBytes,
          motion:'auto', quality:'auto',choiceGlow:!readyScene.replay,audioContext:readyScene.context ?? undefined,...sound.current,
          onEvent:(event:{type:string;fallback?:string;hasUpgrade?:boolean})=>{
            if(cancelled||seen.current)return;
            if(event.type==='scene-ready') {
              if(!event.fallback)setHasCanvas(true);
              setMotion('play');
              if(!event.fallback)releaseMusic??=acquireRewardCinematicAudio();
              // Deliver the closed frame to the compositor before the first animated frame.
              openingFrame=requestAnimationFrame(()=>{
                if(!cancelled&&!seen.current)scene.current?.open();
              });
            }
            if(event.type==='choice-ready' || event.type==='history-return') {
              setMotion('finished');
              setHasCanvas(Boolean(el.querySelector('canvas:not([hidden]), img:not([hidden])')));
              completeMedia();
              seen.current=true;
              if(event.type==='choice-ready') handlers.current.onChoice(); else handlers.current.onReplayEnd();
            }
          }});
        scene.current=h;
      }).catch(()=>{if(!cancelled&&!seen.current){completeMedia();setFailed(true);setHasCanvas(false);}});
    };
    abortStartup.current=()=>{clearTimeout(timer);modelAbort.abort();stopAccent();release();};
    timer=window.setTimeout(start,plan.upgrade?(reduced?320:UPGRADE_BEAT_MS):0);
    return ()=>{cancelled=true;abortStartup.current=null;clearTimeout(timer);cancelAnimationFrame(openingFrame);modelAbort.abort();stopAccent();scene.current?.dispose();scene.current=null;release();};
  },[readyScene]);

  const skip=()=>{
    skipRequested.current=true;stopCue.current?.();stopCue.current=null;
    if(scene.current&&motion!=='wait'){scene.current.skip();return;}
    if(readyScene){
      abortStartup.current?.();scene.current?.dispose();scene.current=null;
      finishStatic.current(readyScene);
    }
  };
  const confirmed=Boolean(readyScene)||settled||openedArt;
  return <section className={styles.stage} data-phase={settled?'choice':motion} data-chest-tier={confirmed?displayTier:undefined} data-upgrade-beat={announcement||undefined}>
    <div className={styles.stageGraphic}>
      {confirmed&&<img className={styles.poster} aria-hidden="true" alt="" src={chestPoster(displayTier,settled || openedArt)} data-lit={!hasCanvas} fetchPriority="high"/>}
      {readyScene && <div ref={mount} className={styles.renderMount} data-testid="triumph-render"/>}
    </div>
    {presentation?.upgrade && !settled && <div className={styles.upgradeBadge} data-announcing={announcement} role="status" data-testid="triumph-upgrade">
      <span className={styles.upgradeKicker}>Повышение сундука</span>
      <span>{presentation.upgrade.from.number} · {presentation.upgrade.from.label}
        <span className={styles.upgradeArrow} aria-hidden="true"> → </span>
        <span className={styles.upgradeScreenReader}> до </span>
        <strong>{presentation.upgrade.to.number} · {presentation.upgrade.to.label}</strong>
      </span>
    </div>}
    <div className={styles.stageKicker}>
      <span>{settled?'НАГРАДЫ ЗИМНЕЙ СТОЛИЦЫ':'ЗИМНЯЯ СТОЛИЦА / ТРИУМФ'}</span>
      <h2>{confirmed?TIER_TITLE[displayTier]:'Сундук триумфа'}</h2>
      {!settled && failed && <p role="status">3D недоступно. Можно продолжить без показа.</p>}
    </div>
    {!settled && <div className={styles.stageControls}>
      <button type="button" className={styles.ghost} onClick={()=>{
        const next=!muted;setMuted(next);scene.current?.setMuted(next);
        if(next){stopCue.current?.();stopCue.current=null;}else{void readyScene?.context?.resume().catch(()=>{});scene.current?.unlockAudio();}
      }} aria-pressed={muted}>{muted?'Включить звук':'Выключить звук'}</button>
      <label className={styles.volume}><span>Громкость</span><input aria-label="Громкость сцены" type="range" min={0} max={1} step={.05} value={volume} onChange={event=>{const next=Number(event.target.value);setVolume(next);scene.current?.setVolume(next);}}/></label>
      {readyScene && <button className={styles.ghost} type="button" onClick={skip}>{failed?'Продолжить':'Пропустить'}</button>}
      {!readyScene && <span className={styles.loading} role="status">Готовим открытие…</span>}
    </div>}
    {settled && <div className={styles.dock}>{children}</div>}
  </section>;
}
