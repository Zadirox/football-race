'use client';

import type { CSSProperties, ReactNode } from 'react';
import { REWARD_DIVISIONS, type RewardDivision } from './reward-assets';
import type { RewardCinematicKind } from './cinematic-timeline';
import type { RewardCinematicStatus } from './RewardCinematicRig';
import styles from './division-cinematic-stage.module.css';

const grades = {
  professional: ['01', '#93cbfb', '#122a41', 'Северный свет'],
  master: ['02', '#e4a573', '#39231c', 'Медный прожектор'],
  elite: ['03', '#b9a2ff', '#221a45', 'Тоннель чемпионов'],
  legend: ['04', '#efce83', '#332612', 'Золотой архив'],
} as const satisfies Record<RewardDivision, readonly [string, string, string, string]>;
const subtitles = {
  pack: { idle: 'Пломба на месте', intro: 'Пак на свету', unlock: 'Натяжение пломбы', opening: 'Раскрытие пака', reveal: 'Пак открыт', closing: 'Показ завершён', complete: 'Показ завершён', unavailable: 'Доступен просмотр без 3D' },
  case: { idle: 'Крышка закрыта', intro: 'Чемодан на столе', unlock: 'Замок открывается', opening: 'Крышка поднимается', reveal: 'Чемодан открыт', closing: 'Крышка опускается', complete: 'Показ завершён', unavailable: 'Доступен просмотр без 3D' },
};

export function DivisionCinematicStage({ children, kind, division, phase, result }: {
  children: ReactNode; kind: RewardCinematicKind; division: RewardDivision; phase?: RewardCinematicStatus | null; result?:ReactNode;
}) {
  const [chapter, light, shade, setting] = grades[division];
  const variant = kind === 'promotion' ? 'pack' : 'case';
  const step = phase ?? 'idle';
  return <div className={styles.stage} data-division-cinematic={variant} data-shot={step}
    data-reward-division={division} data-result={result?true:undefined} style={{ '--cut-light': light, '--cut-shadow': shade } as CSSProperties}>
    <div className={styles.scenery} aria-hidden="true">
      <div className={styles.walls} /><div className={styles.aperture} />
      <div className={styles.deck} /><div className={styles.reflection} />
      <div className={styles.baffle} />
    </div>
    <div className={styles.canvas}>{children}</div>
    <header className={styles.slate} aria-hidden="true">
      <span>{kind === 'promotion' ? 'ЗИМНЯЯ СТОЛИЦА / ВЫХОД' : 'ЗИМНЯЯ СТОЛИЦА / АРХИВ'}</span>
      <strong>{REWARD_DIVISIONS[division]}</strong>
    </header>
    {result?<div className={styles.resultSeat}>{result}</div>:<footer className={styles.footer} aria-hidden="true">
      <span>{subtitles[variant][step]}</span><span>{chapter} · {setting}</span>
    </footer>}
  </div>;
}
