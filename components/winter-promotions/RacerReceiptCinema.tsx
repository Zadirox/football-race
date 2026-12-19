'use client';
import { useEffect, useRef } from 'react';
import { showRacerRewardScene } from './RacerRewardScene';
import styles from './racer-reward.module.css';

export function RacerReceiptCinema({ offerId, issuedNumber, onDone }: {
  offerId: string;
  issuedNumber: number;
  onDone: () => void;
}) {
  const launch = useRef<HTMLButtonElement>(null);
  const closeScene = useRef<(() => void) | undefined>(undefined);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; closeScene.current?.(); };
  }, []);
  return <section className={styles.qa} data-racer-example={offerId} aria-label="Пример сцены гонщика">
    <p>Локальный пример · без выдачи</p>
    <button ref={launch} type="button" className="btn btn--primary" onClick={() => {
      closeScene.current = showRacerRewardScene([{ tier: 'gold', count: issuedNumber }, { tier: 'silver', count: 1 }], null, {
        localExample: true, returnFocus: launch.current,
        onDone: () => { closeScene.current = undefined; if (alive.current) onDone(); },
      });
    }}>Запустить сцену гонщика</button>
  </section>;
}
