'use client';

import { useCallback, useRef, useState } from 'react';
import { type RewardCinematicKind, type RewardCinematicPlayback } from './cinematic-timeline';
import type { RewardCinematicStatus } from './RewardCinematicRig';
import styles from './winter-reward-receipt.module.css';

export type RewardReceipt =
  | { kind: 'local-example' }
  | {
    kind: 'server-confirmed';
    /**
     * Read-only, already committed results provided by the authorized host.
     * This is a presentation contract, not proof of authorization or a grant API.
     */
    rows: readonly { key: string; label: string; note?: string }[];
  };

export function useWinterRewardCinematic() {
  const serial = useRef(0);
  const [playback, setPlayback] = useState<RewardCinematicPlayback | null>(null);
  const [phase, setPhase] = useState<RewardCinematicStatus | null>(null);
  const start = useCallback((kind: RewardCinematicKind, reduced: boolean) => {
    setPhase('intro');
    setPlayback({ kind, serial: ++serial.current, reduced });
  }, []);
  const stop = useCallback(() => {
    setPlayback(null);
    setPhase(null);
  }, []);
  const receiptVisible = playback !== null &&
    (phase === 'reveal' || phase === 'closing' || phase === 'complete');
  return { playback, phase, publishPhase: setPhase, start, stop, receiptVisible };
}

/** A separate receipt beat. Only the calling authorized host supplies confirmed rows. */
export function WinterRewardCinematicReceipt({ receipt }: { receipt: RewardReceipt }) {
  const sample = receipt.kind === 'local-example';
  return (
    <section className={styles.receipt} aria-label="Лист получения" data-reward-receipt={receipt.kind}>
      <div className={styles.stamp} aria-hidden="true">FR</div>
      <div>
        <p className={styles.kicker}>{sample ? 'Локальный пример · без выдачи' : 'Подтверждено игрой'}</p>
        <h2>{sample ? 'Лист получения' : 'Получено'}</h2>
        {sample
          ? <p>В этом кадре появится содержимое, подтверждённое сервером. В проверке предметы не начисляются.</p>
          : receipt.rows.length > 0
            ? <ul>
              {receipt.rows.map(({ key, label, note }) =>
                <li key={key}><strong>{label}</strong>{note && <span>{note}</span>}</li>)}
            </ul>
            : <p>Сведения о содержимом недоступны.</p>}
      </div>
    </section>
  );
}
