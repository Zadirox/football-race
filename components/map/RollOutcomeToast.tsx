'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './roll-outcome-toast.module.css';

export const ROLL_OUTCOME_DURATION_MS = 4500;

export function RollOutcomeToast({ roll, ready, die, onHistory }: {
  roll: { base: number; value: number; from: number; to: number; eventText: string | null };
  ready: boolean;
  die: string;
  onHistory: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!ready || dismissed || expanded) return;
    const timeout = window.setTimeout(() => setDismissed(true), ROLL_OUTCOME_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [ready, dismissed, expanded]);

  if (!ready || dismissed) return null;
  const effect = roll.eventText?.trim() || 'Без особого эффекта';
  const face = roll.base === roll.value ? String(roll.base) : `${roll.base} → ${roll.value}`;
  return (
    <aside className={styles.toast} data-roll-outcome
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.stopPropagation();
          setExpanded(false);
          toggle.current?.focus();
        }
      }}>
      <div className={styles.line}>
        <div className={styles.brief} role="status" aria-atomic="true">
          <span className={styles.face} aria-label={`Выпало ${roll.base}, итог ${roll.value}`}>{face}</span>
          <span className={styles.route}>
            <strong>Клетка {roll.to}</strong>
            <span className={styles.effect}>{effect}</span>
          </span>
        </div>
        <button ref={toggle} type="button" className={styles.expand} aria-expanded={expanded}
          aria-controls={expanded ? 'map-roll-details' : undefined}
          aria-label={expanded ? 'Свернуть подробности броска' : 'Подробности броска'}
          onClick={() => setExpanded(value => !value)}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 9.5 4.5-4 4.5 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
      </div>
      {expanded && <div id="map-roll-details" className={styles.details}>
        <span>{die} · маршрут {roll.from} → {roll.to}</span>
        <span>{effect}</span>
        <button type="button" onClick={() => { onHistory(); setDismissed(true); }}>История ходов</button>
      </div>}
    </aside>
  );
}
