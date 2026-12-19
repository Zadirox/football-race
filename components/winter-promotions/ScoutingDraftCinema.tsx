'use client';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { FutCard } from '@/components/cards/FutCard';
import { isMuted } from '@/lib/audio';
import { readScoutingDraft, readScoutingOutcome, type ChooseScoutingReply, type ChooseScoutingSlot, type DraftRevealed, type DraftPresentation } from '@/lib/game/scouting-draft-view';
import { masterRewardCue, masterRewardGain } from './reward-assets';
import { useScoutOfficeAudio } from './useScoutOfficeAudio';
import styles from './final-reward-draft.module.css';

const Stadium = dynamic(() => import('./ScoutingStadiumStage').then(m => m.ScoutingStadiumStage), { ssr: false });
const ENTRY_MS = 4300;
const EXPOSURE_MS = 2380;
const roleLabel = { GK:'Вратарь', DEF:'Защитник', MID:'Полузащитник', FWD:'Нападающий' } as const;
type Props = {
  view: DraftPresentation;
  onConfirm?: (input: ChooseScoutingSlot) => Promise<ChooseScoutingReply> | ChooseScoutingReply;
  onDone: () => void;
  localExample?: boolean;
};

export function ScoutingDraftCinema(props: Props) {
  const draft = readScoutingDraft(props.view);
  if (!draft) return <p role="status">Досье недоступны. Выбор не записан.</p>;
  return <ScoutingScene key={draft.draftId} {...props} view={draft} />;
}
function ScoutingScene({ view, onConfirm, onDone, localExample = false }: Props) {
  const cueOffice = useScoutOfficeAudio({ active: true });
  const [picked, setPicked] = useState('');
  const [intro, setIntro] = useState(true);
  const [take, setTake] = useState(0);
  const [returned, setReturned] = useState<DraftRevealed>();
  const [developed, setDeveloped] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reduced, setReduced] = useState(false);
  const attempt = useRef<ChooseScoutingSlot | undefined>(undefined);
  const latest = useRef(view);
  latest.current = view;
  const inFlight = useRef(false);
  const alive = useRef(false);
  const played = useRef(false);
  const sound = useRef<HTMLAudioElement>(null);
  const firstSlot = useRef<HTMLInputElement>(null);
  const prompt = useRef<HTMLHeadingElement>(null);
  const confirmed = view.phase==='revealed' ? view : returned;
  const phase = intro ? 'intro' : confirmed ? (reduced || developed ? 'confirmed' : 'exposure') : 'choice';

  useEffect(()=>{
    const mq=matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setReduced(mq.matches);
    const audio=sound.current;
    alive.current=true;
    sync(); mq.addEventListener('change',sync);
    return ()=>{alive.current=false; audio?.pause(); mq.removeEventListener('change',sync);};
  },[]);
  useEffect(()=>{
    if(phase==='intro'){
      if(reduced){setIntro(false);return;}
      const t=window.setTimeout(()=>setIntro(false),ENTRY_MS);
      return ()=>clearTimeout(t);
    }
    if(phase==='exposure'){
      prompt.current?.focus({preventScroll:true});
      const t=window.setTimeout(()=>setDeveloped(true),EXPOSURE_MS);
      return ()=>clearTimeout(t);
    }
    if(phase==='choice') firstSlot.current?.focus({preventScroll:true});
    if(phase==='confirmed') prompt.current?.focus({preventScroll:true});
  },[phase,reduced,take]);
  useEffect(()=>{
    if((phase!=='exposure' && phase!=='confirmed') || played.current) return;
    played.current=true;
    if(sound.current && !isMuted()){
      sound.current.currentTime=0;
      sound.current.volume=masterRewardGain;
      void sound.current.play().catch(()=>undefined);
    }
  },[phase,take]);

  useEffect(() => {
    if (reduced) return;
    const cues = phase === 'intro' ? [[1310, 'folder'], [3170, 'paper']] as const
      : phase === 'choice' ? [[210, 'folder'], [480, 'folder'], [750, 'paper']] as const
      : phase === 'exposure' ? [[500, 'stamp'], [1520, 'paper']] as const : [];
    const timers = cues.map(([time,cue]) => window.setTimeout(() => cueOffice(cue), time));
    return () => timers.forEach(window.clearTimeout);
  }, [phase, reduced, take, cueOffice]);

  async function submit() {
    if(view.phase!=='sealed'|| !onConfirm || inFlight.current || confirmed || !view.slots.some(slot=>slot.slotId===picked))return;
    if(!attempt.current || attempt.current.revision!==view.revision) {
      attempt.current={draftId:view.draftId,revision:view.revision,slotId:picked,requestId:crypto.randomUUID()};
    }
    // A lost response must retry the same slot and same request, not submit a second choice.
    inFlight.current=true;setPending(true);setFailed(false);
    try {
      const result=await onConfirm(attempt.current);
      if(!alive.current) return;
      const current = latest.current;
      if(current.phase==='revealed') return; // the host already supplied the authoritative receipt
      if(current.revision!==view.revision){attempt.current=undefined;setPicked('');return;}
      const publication=result.ok ? readScoutingOutcome(result.reveal,current) : null;
      if(publication) setReturned(publication);
      else setFailed(true);
    } catch { if(alive.current) setFailed(true); }
    finally { inFlight.current=false;if(alive.current)setPending(false); }
  }
  function replay() {
    played.current=false; sound.current?.pause(); setDeveloped(false); setIntro(true); setTake(x=>x+1);
  }
  return <section className={styles.room} aria-label="Скаутский драфт" data-draft-phase={phase}
    onKeyDown={event=>{
      if(event.key!=='Escape' || pending) return;
      event.stopPropagation();
      if(phase==='intro')setIntro(false);
      else if(phase==='exposure')setDeveloped(true);
      else onDone();
    }}>
    <audio ref={sound} src={masterRewardCue('draft')} preload="auto" />
    <div key={`stadium-${take}`} aria-hidden="true" className={styles.stadium} />
    <Stadium beat={phase} reduced={reduced} />
    <div aria-hidden="true" className={styles.shade} />
    <div aria-hidden="true" className={styles.beam} />
    <div className={styles.mast}>
      <span className={styles.crest} aria-hidden="true">FR</span>
      <span>ФУТБОЛЬНЫЙ ОТДЕЛ<br /><b>СЛУЖБА СКАУТИНГА</b></span>
      <span className={styles.frameNo} aria-hidden="true">{phase==='intro'?'01 / ДОСТУП':phase==='choice'?'02 / ДОСЬЕ':phase==='exposure'?'03 / РАСКРЫТИЕ':'04 / СОСТАВ'}</span>
    </div>
    {phase==='intro' ? <div className={styles.entry} key={`entry-${take}`}>
      <header className={styles.header}><p>ПОСЛЕ ФИНАЛЬНОГО СВИСТКА</p><h2>Последний свет<br />на стадионе</h2></header>
      <div className={styles.sleeve} aria-hidden="true"><b>FR • 01—03</b><span>ТРИ ЗАКРЫТЫХ<br />ДОСЬЕ</span><i>ВНУТРЕННИЙ АРХИВ</i></div>
      <button type="button" className={styles.quiet} onClick={()=>setIntro(false)}>Пропустить вступление</button>
    </div> : phase==='exposure' ? <div className={styles.exposure}>
      <div className={styles.aperture} aria-hidden="true"><div className={styles.finder} /><i /></div>
      <div><p className={styles.caption}>ВЫБОР ЗАПИСАН</p><h2 ref={prompt} tabIndex={-1}>Вскрываем все три досье</h2>
      <button type="button" className={styles.quiet} onClick={()=>setDeveloped(true)}>К результату</button></div>
    </div> : phase==='confirmed' && confirmed ? <div className={styles.lineup} aria-live="polite">
      <header className={styles.deskHeading}><p className={styles.caption}>ИТОГОВЫЙ ОТЧЁТ · 03 ДОСЬЕ</p><h2 ref={prompt} tabIndex={-1}>Драфт завершён</h2></header>
      <div className={styles.cardRow}>
        {confirmed.slots.map((slot,i)=>{
          const chosen=slot.slotId===confirmed.selectedSlotId;
          return <div key={slot.slotId} className={styles.player} data-chosen={chosen} data-draft-player={slot.slotId} style={{'--slot':i} as React.CSSProperties}>
            <p className={styles.cardStatus}>{chosen ? '✓ '+(localExample?'Выбран в примере':'Выбран в команду') : 'Не выбран'}</p>
            <FutCard interactive={false} size="sm" palette="lux" className={styles.fut}
              card={{...slot.card, instanceId:chosen ? confirmed.awardInstanceId : 'display-only-'+slot.slotId, obtainedAt:''}} />
          </div>;
        })}
      </div>
      <div className={styles.actions}><button type="button" className={styles.confirm} onClick={onDone}>Готово</button>
      <button type="button" className={styles.quiet} onClick={replay}>Повторить показ</button></div>
    </div> : view.phase==='sealed' ? <div className={styles.desk}>
      <header className={styles.deskHeading}><p className={styles.caption}>ОТЧЁТ ПО МАТЧУ / ДОСЬЕ</p><h2>Кого берём?</h2></header>
      <fieldset className={styles.options} disabled={pending || failed || !onConfirm}>
        <legend>Сравни подсказки. Имена откроются после подтверждения.</legend>
        <div className={styles.cardRow}>
        {view.slots.map((slot,i)=><label key={slot.slotId} className={styles.folder} style={{'--slot':i} as React.CSSProperties}>
          <input ref={i===0?firstSlot:undefined} type="radio" name={view.draftId} value={slot.slotId} checked={slot.slotId===picked} onChange={()=>{setPicked(slot.slotId);cueOffice('paper');}} />
          <span className={styles.sealedFace}>
            <span className={styles.index}>ДОСЬЕ 0{i+1}</span><span className={styles.seal} aria-hidden="true">FR</span>
            <dl className={styles.draftClues}>
              <div><dt>Клуб</dt><dd>{slot.clues.club}</dd></div>
              <div><dt>Лига</dt><dd>{slot.clues.league}</dd></div>
              <div><dt>Амплуа</dt><dd>{roleLabel[slot.clues.roleGroup]}</dd></div>
            </dl>
          </span>
        </label>)}
        </div>
      </fieldset>
      {failed && <p className={styles.failure} role="alert">Подтверждение не получено. Повтор проверит тот же выбор.</p>}
      <footer className={styles.actions}><button type="button" className={styles.confirm} disabled={!picked || pending || !onConfirm} onClick={()=>void submit()}>
        {pending?'Ждём подтверждения…':failed?'Проверить выбор снова':'Подтвердить выбор'}</button>
        <button type="button" className={styles.quiet} disabled={pending} onClick={onDone}>Закрыть</button></footer>
    </div>:null}
    {localExample && <p className={styles.sample}>Локальный пример · без выдачи</p>}
  </section>;
}
