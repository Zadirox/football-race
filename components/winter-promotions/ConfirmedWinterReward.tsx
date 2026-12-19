'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isMuted } from '@/lib/audio';
import { winterBriefcaseArt, winterPromotionPackArt } from '@/lib/game/winter-approved-art';
import type { ConfirmedWinterRewardReceipt, WinterRewardViewState } from '@/lib/game/winter-reward-receipt';
import { findLockerItem } from '@/components/winter-identity/catalog';
import { showRacerRewardScene } from './RacerRewardScene';
import { useWinterRewardCinematic, WinterRewardCinematicReceipt } from './WinterRewardCinematicBridge';
import { masterRewardCue, masterRewardGain, rewardModelPath } from './reward-assets';
import { PromotionFootballerReveal } from './PromotionFootballerReveal';
import { promotionFootballerFor, type ConfirmedPromotionFootballer } from './promotion-footballer-contract';
import { DivisionCinematicStage } from './DivisionCinematicStage';
import styles from './confirmed-reward.module.css';
import { RewardFinalPrizes } from './RewardFinalPrizes';
import type { FinalPrize } from './reward-final-prize-view';

const Stage = dynamic(() => import('./RewardAssetStage').then(m => m.RewardAssetStage), { ssr: false });
const Tactics = dynamic(() => import('./TacticalSetCinema').then(m => m.TacticalSetCinema));
const Locker = dynamic(() => import('@/components/winter-identity/CaptainLocker').then(m => m.CaptainLocker));

type DividerReceipt = ConfirmedWinterRewardReceipt<'promotion' | 'briefcase'>;
const ignoreStaticCasePhase = () => {};

export function DivisionRewardPlayback({ receipt, onDone, promotionFootballer, autoStart = false, resultActions, casePrizes, caseEmpty, initialCaseResult = false }: {
  receipt: DividerReceipt; onDone?: () => void; promotionFootballer?: ConfirmedPromotionFootballer; autoStart?: boolean; resultActions?: ReactNode;
  casePrizes?: readonly FinalPrize[]; caseEmpty?: string; initialCaseResult?: boolean;
}) {
  const cinematic = useWinterRewardCinematic();
  const audio = useRef<HTMLAudioElement>(null);
  const title = receipt.kind === 'promotion' ? 'Пак повышения' : 'Таинственный чемодан';
  const model = rewardModelPath(receipt.kind, receipt.division, 'shield');
  const poster = receipt.kind === 'promotion' ? winterPromotionPackArt(receipt.division) : winterBriefcaseArt(receipt.division);
  const focus = useRef<HTMLHeadingElement>(null);
  const [skipRequested, setSkipRequested] = useState(false);
  const footballer = promotionFootballerFor(receipt, promotionFootballer);
  const showPlayer = Boolean(footballer && cinematic.playback && (cinematic.phase === 'complete' || skipRequested));
  const showReceipt = !footballer && (cinematic.receiptVisible || skipRequested ||
    Boolean(casePrizes && initialCaseResult && !cinematic.playback));
  const showCaseResult = receipt.kind === 'briefcase' && casePrizes !== undefined && showReceipt;
  // Reuse the authored static open pose for the result, without altering the running
  // shot, cue, close clip, or the progression reported by the normal rig.
  const pose = useMemo(() => ({ kind: 'briefcase' as const, serial: 0, reduced: true }), []);
  const holdOpen = showCaseResult && (!cinematic.playback || cinematic.phase === 'complete');
  const presentation = holdOpen ? pose : cinematic.playback;
  const skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const player = audio.current;
    return () => player?.pause();
  }, []);
  useEffect(() => {
    if (showReceipt && (document.activeElement === skip.current || document.activeElement === document.body)) {
      focus.current?.focus({ preventScroll: true });
    }
  }, [showReceipt]);
  function start(reduced: boolean, withCue: boolean) {
    setSkipRequested(!withCue);
    cinematic.start(receipt.kind, reduced);
    const player = audio.current;
    if (!player) return;
    player.pause();
    player.currentTime = 0;
    let muted = true;
    try { muted = isMuted(); } catch { /* Missing storage never forces audio. */ }
    if (withCue && !muted) {
      player.volume = masterRewardGain;
      void player.play().catch(() => undefined);
    }
  }
  const begin = useRef(start);
  begin.current = start;
  useEffect(() => {
    if (!autoStart) return;
    const frame = requestAnimationFrame(() => begin.current(matchMedia('(prefers-reduced-motion: reduce)').matches, true));
    return () => cancelAnimationFrame(frame);
  }, [autoStart]);
  const controls = <div className={showCaseResult ? styles.finalControls : styles.controls}>
      <button type="button" onClick={() => start(window.matchMedia('(prefers-reduced-motion: reduce)').matches, true)}>
        {showCaseResult ? 'Повторить' : cinematic.playback ? 'Повторить показ' : 'Смотреть раскрытие'}</button>
      {!showReceipt && !showPlayer && <button type="button" ref={skip} onClick={() => start(true, false)}>К содержимому</button>}
      {onDone && <button type="button" onClick={onDone}>Готово</button>}
    </div>;
  const stageResult = showCaseResult ? <div className={styles.casePrizes}>
    <h3 ref={focus} tabIndex={-1}>Содержимое чемодана</h3>
    <RewardFinalPrizes prizes={casePrizes??[]} empty={caseEmpty}/>
    {resultActions}
    {controls}
  </div> : null;
  return <><section className={casePrizes ? styles.casePanel : styles.panel} inert={showPlayer} aria-label={title} data-confirmed-division-reward={receipt.kind}>
    <audio ref={audio} src={masterRewardCue(receipt.kind)} preload="none" />
    <h2>{title}</h2>
    <div className={showCaseResult ? styles.caseStageFinal : styles.stage}>
      {model && <DivisionCinematicStage kind={receipt.kind} division={receipt.division}
        phase={holdOpen ? 'reveal' : cinematic.phase} result={stageResult}>
        <Stage path={model} playback={null} poster={poster} cinematic={presentation} onPhase={holdOpen ? ignoreStaticCasePhase : cinematic.publishPhase} />
      </DivisionCinematicStage>}
    </div>
    {showReceipt && !showCaseResult && <div>
      <h3 ref={focus} tabIndex={-1} className={styles.label}>Подтверждённое содержимое</h3>
      <WinterRewardCinematicReceipt receipt={{ kind: 'server-confirmed', rows: receipt.rows }} />
      {resultActions}
    </div>}
    {!showCaseResult && controls}
    {!casePrizes && <p className={styles.limit}>Повторный показ не меняет награду.</p>}
  </section>
    {showPlayer && footballer && <PromotionFootballerReveal result={footballer} key={cinematic.playback?.serial}
      onClose={() => { cinematic.stop(); setSkipRequested(false); onDone?.(); }} />}
  </>;
}

function RacerPlayback({ receipt, onDone }: { receipt: ConfirmedWinterRewardReceipt<'racer'>; onDone?: () => void }) {
  const closeScene = useRef<(() => void) | undefined>(undefined);
  const action = useRef<HTMLButtonElement>(null);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; closeScene.current?.(); };
  }, []);
  return <section className={styles.panel} aria-label="Подтверждённый Набор гонщика">
    <h2>Набор гонщика</h2>
    <div className={styles.controls}>
      <button type="button" ref={action} onClick={() => {
        closeScene.current = showRacerRewardScene([...receipt.dice], null, {
          returnFocus: action.current,
          onDone: () => { closeScene.current = undefined; if (alive.current) onDone?.(); },
        });
      }}>Смотреть получение</button>
    </div>
  </section>;
}

function ReadyReward({ receipt, onDone, promotionFootballer }: { receipt: ConfirmedWinterRewardReceipt; onDone: () => void; promotionFootballer?: ConfirmedPromotionFootballer }) {
  switch (receipt.kind) {
    case 'promotion':
    case 'briefcase': return <DivisionRewardPlayback receipt={receipt} onDone={onDone} promotionFootballer={promotionFootballer} />;
    case 'tactical': return <Tactics view={receipt} onDone={onDone} />;
    case 'draft': return <section className={styles.panel} aria-label="Ранее подтверждённый драфт">
      <h2>{receipt.selected.title}</h2><p>{receipt.selected.subtitle}</p>
      <p>Выбор записан по прежнему формату. Данные трёх досье не сохранены.</p>
      <button type="button" className="btn btn--primary" onClick={onDone}>Готово</button>
    </section>;
    case 'identity': return findLockerItem(receipt.cosmeticId)
      ? <><Locker confirmedCosmeticId={receipt.cosmeticId} backHref="/" />{onDone && <button type="button" onClick={onDone}>Готово</button>}</>
      : <p role="status">Предмет из подтверждения пока недоступен для просмотра.</p>;
    case 'racer': return <RacerPlayback receipt={receipt} onDone={onDone} />;
  }
}

/** UI adapter only. The caller owns authorization, writes and idempotency; replay is local rendering. */
export function ConfirmedWinterReward({ view, onDone, promotionFootballer }: { view: WinterRewardViewState; onDone: () => void; promotionFootballer?: ConfirmedPromotionFootballer }) {
  if (view.phase === 'idle') return null;
  if (view.phase === 'pending') return <p role="status">Ждём подтверждение игры…</p>;
  if (view.phase === 'error') return <p role="alert">{view.message}</p>;
  if (view.phase === 'unavailable') return <p role="status">{view.message}</p>;
  if (view.phase === 'confirmed') return <ReadyReward key={view.receipt.receiptId} receipt={view.receipt} onDone={onDone} promotionFootballer={promotionFootballer} />;
  return null;
}
