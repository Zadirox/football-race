'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { REWARD_DIVISIONS, REWARD_TACTICAL, rewardModelPath } from '@/components/winter-promotions/reward-assets';
import { winterBriefcaseArt, winterDivisionArt, winterPromotionPackArt, winterTacticalArt } from '@/lib/game/winter-approved-art';
import styles from './cinematic-lab.module.css';
import { scoutingOffer, resolveScoutingFixture } from './scouting-fixture';
import type { DraftRevealed } from '@/lib/game/scouting-draft-view';

const Draft = dynamic(() => import('@/components/winter-promotions/ScoutingDraftCinema').then((m) => m.ScoutingDraftCinema));
const Identity = dynamic(() => import('@/components/winter-identity/CaptainLocker').then((m) => m.CaptainLocker));
const Racer = dynamic(() => import('@/components/winter-promotions/RacerReceiptCinema').then((m) => m.RacerReceiptCinema));

const TacticalSet = dynamic(() => import('@/components/winter-promotions/TacticalSetCinema').then((m) => m.TacticalSetCinema));

const labels = {
  tactical: ['Тактический набор', 'Экипировочная'],
  draft: ['Скаутский драфт', 'Последний свет на стадионе'],
  identity: ['Набор индивидуальности', 'Шкафчик капитана'],
  racer: ['Набор гонщика', 'Стартовая решётка'],
  art: ['17 утверждённых PNG', 'Сверка путей и 3D-моделей'],
} as const;
export type LabScene = keyof typeof labels | 'menu';
const divisions = ['professional', 'master', 'elite', 'legend'] as const;
const tactics = ['shield', 'second-chance', 'cleanse', 'trip'] as const;
const artwork = [
  { title: 'Любитель', category: 'Эмблема', src: winterDivisionArt('amateur') },
  ...divisions.map((id) => ({ title: REWARD_DIVISIONS[id], category: 'Эмблема', src: winterDivisionArt(id) })),
  ...divisions.map((id) => ({ title: REWARD_DIVISIONS[id], category: 'Пак повышения', src: winterPromotionPackArt(id), model: rewardModelPath('promotion', id, 'shield') })),
  ...tactics.map((id) => ({ title: REWARD_TACTICAL[id], category: 'Предмет', src: winterTacticalArt(id), model: rewardModelPath('tactical', 'professional', id) })),
  ...divisions.map((id) => ({ title: REWARD_DIVISIONS[id], category: 'Чемодан', src: winterBriefcaseArt(id), model: rewardModelPath('briefcase', id, 'shield') })),
];
export function CinematicLab({ initial }: { initial: LabScene }) {
  const [scene, setScene] = useState(initial);
  const [serial, setSerial] = useState(0);
  const [selected, setSelected] = useState<DraftRevealed>();
  const recorded = useRef<DraftRevealed | undefined>(undefined);
  const [closed, setClosed] = useState(false);
  const replay = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (closed) replay.current?.focus({ preventScroll: true }); }, [closed]);
  function open(next: LabScene) {
    setScene(next);
    setClosed(false);
    setSerial((current) => current + 1);
  }
  return <main className={styles.main}>
    <header className={styles.masthead}>
      <a href="/winter-master-qa">← Стенд Master</a>
      <span>Локальный показ · без выдачи</span>
      <h1>Режиссёрская наград</h1>
    </header>
    <nav className={styles.nav} aria-label="Сценарии">
      {(Object.keys(labels) as (keyof typeof labels)[]).map((id) =>
        <button type="button" className={styles[id]} key={id} onClick={() => open(id)} aria-pressed={scene === id}>
          <small>{labels[id][0]}</small><b>{labels[id][1]}</b>
        </button>)}
    </nav>
    {scene === 'menu' && <p className={styles.hint}>Выбери постановку, чтобы запустить её. Ни одна сцена на этом стенде не пишет в игру.</p>}
    {scene === 'draft' && <p className={styles.readout} data-draft-records={selected ? 1 : 0}>
      Локальных подтверждений: {selected ? 1 : 0} / 1. Повторный показ не меняет запись.
    </p>}
    {closed && <p className={styles.hint}>Показ завершён. <button ref={replay} type="button" onClick={() => open(scene)}>Повторить сцену</button></p>}
    {!closed && scene === 'tactical' && <TacticalSet key={serial} view={{ source: 'local-preview', items: tactics }} onDone={() => setClosed(true)} />}
    {!closed && scene === 'draft' && <Draft key={serial} view={selected ?? scoutingOffer}
      onConfirm={({draftId,revision,slotId}) => {
        if (draftId!==scoutingOffer.draftId || revision!==scoutingOffer.revision) return {ok:false};
        const committed = recorded.current ?? resolveScoutingFixture(slotId);
        if (!committed) return {ok:false};
        recorded.current=committed;
        setSelected(committed);
        return {ok:true,reveal:committed};
      }}
      onDone={() => setClosed(true)} localExample />}
    {!closed && scene === 'identity' && <Identity key={serial} confirmedCosmeticId="dice-absolute-zero" localExample />}
    {!closed && scene === 'racer' && <Racer key={serial} offerId="qa-start-grid" issuedNumber={3} onDone={() => setClosed(true)} />}
    {scene === 'art' && <section className={styles.gallery} aria-label="Утверждённые оригиналы">
      {artwork.map((entry, index) => <figure key={entry.src} className={styles.plate}>
        <img src={entry.src} width={176} height={176} alt={`${entry.category}: ${entry.title}`} decoding="async" loading="lazy" />
        <figcaption><small>{String(index + 1).padStart(2, '0')} A · {entry.category}</small><strong>{entry.title}</strong>
          <code>{entry.src}</code>{'model' in entry && entry.model && <code>{entry.model}</code>}
        </figcaption>
      </figure>)}
    </section>}
  </main>;
}
