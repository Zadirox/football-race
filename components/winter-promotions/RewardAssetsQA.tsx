'use client';

import { useEffect, useRef, useState } from 'react';
import { winterBriefcaseArt, winterDivisionArt, winterPromotionPackArt, winterTacticalArt } from '@/lib/game/winter-approved-art';
import { RewardAssetStage } from './RewardAssetStage';
import { isRewardCinematic } from './cinematic-timeline';
import { useWinterRewardCinematic, WinterRewardCinematicReceipt } from './WinterRewardCinematicBridge';
import type { RewardCinematicStatus } from './RewardCinematicRig';
import {
  CASE_CLIPS, REWARD_ASSETS, REWARD_DIVISIONS, REWARD_KINDS, REWARD_TACTICAL,
  masterRewardCue, masterRewardGain, rewardModelPath,
  type CaseClip, type RewardDivision, type RewardKind, type RewardTactical,
} from './reward-assets';
import { PromotionFootballerReveal } from './PromotionFootballerReveal';
import { promotionQaFootballer } from './promotion-footballer-qa';
import { DivisionCinematicStage } from './DivisionCinematicStage';
import styles from './reward-assets-qa.module.css';

const phaseLabel: Record<RewardCinematicStatus, string> = {
  intro: 'Представление', unlock: 'Открытие пломбы', opening: 'Раскрытие',
  reveal: 'Крупный план', closing: 'Закрытие', complete: 'Показ завершён',
  unavailable: 'Для этой модели постановка недоступна',
};

type Props = { initialKind?: RewardKind; initialDivision?: RewardDivision };

export function RewardAssetsQA({ initialKind, initialDivision }: Props) {
  const [kind, setKind] = useState<RewardKind>(initialKind ?? 'briefcase');
  const [division, setDivision] = useState<RewardDivision>(initialDivision ?? 'professional');
  const [item, setItem] = useState<RewardTactical>('shield');
  const [playback, setPlayback] = useState<{ clip: CaseClip; serial: number; reduced: boolean } | null>(null);
  const cinematic = useWinterRewardCinematic();
  const [skipRequested, setSkipRequested] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const serial = useRef(0);
  const audio = useRef<HTMLAudioElement>(null);
  const showPlayer = kind === 'promotion' && cinematic.playback !== null && (cinematic.phase === 'complete' || skipRequested);
  const path = rewardModelPath(kind, division, item);

  useEffect(() => {
    const player = audio.current;
    return () => { player?.pause(); };
  }, []);

  const poster = kind === 'promotion' ? winterPromotionPackArt(division)
    : kind === 'briefcase' ? winterBriefcaseArt(division)
      : kind === 'tactical' ? winterTacticalArt(item) : undefined;
  const newScene = kind === 'draft' || kind === 'identity' || kind === 'racer';

  function playCue() {
    const player = audio.current;
    if (!player) return;
    setAudioFailed(false);
    player.src = masterRewardCue(kind);
    player.volume = masterRewardGain;
    void player.play().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setAudioFailed(true);
    });
  }

  function stopCinematic() {
    setSkipRequested(false);
    cinematic.stop();
    audio.current?.pause();
  }

  function startCinematic() {
    if (!isRewardCinematic(kind)) return;
    setSkipRequested(false);
    setPlayback(null);
    cinematic.start(kind, matchMedia('(prefers-reduced-motion: reduce)').matches);
    playCue();
  }

  return (
    <main className={styles.main}>
      <header>
        <p className={styles.kicker}>Локальная проверка Master</p>
        <h1>Сцены наград</h1>
        <p>Проверка не выдаёт награды и не меняет прогресс.</p>
        <a href="/winter-master-qa/cinematics">Дополнительные постановки и 17 утверждённых иконок</a>
      </header>
      <div className={styles.layout} inert={showPlayer}>
        <div>
          {isRewardCinematic(kind) && <div className={styles.stageControls} role="group" aria-label="Полная сцена">
            <button type="button" onClick={startCinematic}>{cinematic.playback ? 'Повторить сцену' : 'Смотреть раскрытие'}</button>
            {cinematic.phase && <p role="status" data-cinematic-phase={cinematic.phase}>{phaseLabel[cinematic.phase]}</p>}
          </div>}
          <section className={styles.stage} aria-label="Предпросмотр модели">
            {path ? isRewardCinematic(kind)
              ? <DivisionCinematicStage kind={kind} division={division} phase={cinematic.phase}>
                <RewardAssetStage path={path} playback={kind === 'briefcase' ? playback : null}
                  cinematic={cinematic.playback} onPhase={cinematic.publishPhase} poster={poster} />
              </DivisionCinematicStage>
              : <RewardAssetStage path={path} playback={null} poster={poster} /> :
              <div className={styles.empty}>{newScene ? <a href={`/winter-master-qa/cinematics?scene=${kind}`}>Открыть сцены: {REWARD_ASSETS[kind].label}</a> : <p>Нет модели для предпросмотра.</p>}</div>}
          </section>
          {isRewardCinematic(kind) && cinematic.playback && <div className={styles.stageSecondary} role="group" aria-label="Управление воспроизведением">
            <button type="button" onClick={stopCinematic}>Остановить показ</button>
            {!cinematic.receiptVisible && !skipRequested && <button type="button" onClick={() => {
              audio.current?.pause();
              cinematic.start(kind, true);
              setSkipRequested(true);
            }}>Пропустить вступление</button>}
          </div>}
          {kind !== 'promotion' && (cinematic.receiptVisible || skipRequested) && <WinterRewardCinematicReceipt receipt={{ kind: 'local-example' }} />}
        </div>
        <section className={styles.controls} aria-label="Материалы сцены">

          <div className={styles.packChoices} role="group" aria-label="Оригинальные паки повышения">
            <p className={styles.caseCaption}>Оригинальные паки повышения</p>
            {(Object.entries(REWARD_DIVISIONS) as [RewardDivision, string][]).map(([id, name]) => (
              <button type="button" key={id} data-testid={`qa-promotion-pack-${id}`} aria-pressed={kind === 'promotion' && division === id} onClick={() => {
                stopCinematic();
                setAudioFailed(false);
                setPlayback(null);
                setKind('promotion');
                setDivision(id);
              }}>{name}</button>
            ))}
            <p className={styles.caseCaption}>Локальные данные, без реальной выдачи.</p>
          </div>
          <label><span id="preview-reward-label">Награда</span>
            <select aria-labelledby="preview-reward-label" value={kind} onChange={(event) => {
              stopCinematic();
              setAudioFailed(false);
              setPlayback(null);
              setKind(event.currentTarget.value as RewardKind);
            }}>
              {REWARD_KINDS.map((value) => <option value={value} key={value}>{REWARD_ASSETS[value].label}</option>)}
            </select>
          </label>
          {(kind === 'promotion' || kind === 'briefcase') && <label><span id="preview-division-label">Дивизион</span>
            <select aria-labelledby="preview-division-label" value={division} onChange={(event) => {
              stopCinematic();
              setPlayback(null);
              setDivision(event.currentTarget.value as RewardDivision);
            }}>
              {Object.entries(REWARD_DIVISIONS).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select>
          </label>}
          {kind === 'tactical' && <label><span id="preview-tactical-label">Предмет</span>
            <select aria-labelledby="preview-tactical-label" value={item} onChange={(event) => setItem(event.currentTarget.value as RewardTactical)}>
              {Object.entries(REWARD_TACTICAL).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select>
          </label>}
          {poster && <div className={styles.approved}>
            {(kind === 'promotion' || kind === 'briefcase') && <img src={winterDivisionArt(division)} alt="Эмблема дивизиона" width="72" height="72" />}
            <img src={poster} alt="Утверждённая иконка награды" width="72" height="72" />
          </div>}
          <p>{REWARD_ASSETS[kind].detail}</p>
          {kind === 'tactical' && <a href="/winter-master-qa/cinematics?scene=tactical">Смотреть получение Тактического набора</a>}
          {kind === 'promotion' && <p>Постановка адаптирована: у утверждённых моделей нет записанного движения клапана.</p>}
          {kind === 'briefcase' && <div className={styles.clips} aria-label="Оригинальные клипы чемодана">
            {(Object.keys(CASE_CLIPS) as CaseClip[]).map((clip) =>
              <button type="button" key={clip} onClick={() => {
                stopCinematic();
                setPlayback({ clip, serial: ++serial.current, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
              }}>{CASE_CLIPS[clip]}</button>)}
          </div>}
          <audio ref={audio} preload="none" />
          <button type="button" onClick={playCue}>Послушать звук Master</button>
          {audioFailed && <p role="status">Не удалось воспроизвести звук.</p>}
        </section>
      </div>
      {showPlayer && <PromotionFootballerReveal key={cinematic.playback?.serial}
        result={promotionQaFootballer(division)} onClose={stopCinematic} />}
    </main>
  );
}
