'use client';

import styles from './secret-wish-map.module.css';
import type { WishMapStage } from '@/lib/secret-wish/map-state';

/** Свободная площадка на берегу у парка. Координаты в той же системе,
 * что chapter-02-geometry-v2. Размер не перекрывает ближайшие клетки. */
export const SECRET_WISH_MAP_POINT = { u: 0.59, v: 0.78 } as const;
export type SecretWishMapState = WishMapStage;
export function SecretWishMapMarker({ onOpen, state = 'writing', label = 'Волшебная почта' }: { onOpen: () => void; state?: SecretWishMapState; label?: string }) {
  return <button type="button" className={styles.marker} data-testid="secret-wish-map-marker" data-stage={state} aria-label={`${label}. Открыть новогоднее событие`} title={label}
      style={{ left: `${SECRET_WISH_MAP_POINT.u * 100}%`, top: `${SECRET_WISH_MAP_POINT.v * 100}%` }}
      onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onOpen(); }}>
    <span className={styles.glow} aria-hidden="true" />
    <img className={styles.house} src="/art/secret-wish/post-office-map.webp" alt="" decoding="async" loading="lazy" draggable={false} />
    <span className={styles.lamp} aria-hidden="true" />
    <span className={styles.mail} aria-hidden="true">{state==='one-sent'?'1/2':state==='both-sent'?'2/2':state==='midnight'?'✦':state==='one-opened'?'✧':state==='received'?'✓':'✉'}</span>
    <span className={styles.sign}>{label}</span>
  </button>;
}
