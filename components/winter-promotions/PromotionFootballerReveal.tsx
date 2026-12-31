'use client';

import { PackOpenReveal } from '@/components/cards/walkout/PackOpenRevealEntry';
import type { OwnedCardView } from '@/lib/types';
import styles from './promotion-footballer-reveal.module.css';

import type { ConfirmedPromotionFootballer } from './promotion-footballer-contract';

export function PromotionFootballerReveal({ result, onClose }: {
  result: ConfirmedPromotionFootballer | Readonly<{ source: 'local-preview'; card: OwnedCardView }>;
  onClose: () => void;
}) {
  return <div data-promotion-player-reveal={result.source}>
    {result.source === 'local-preview' && <span className={styles.marker}>Локальный показ · карточка не выдаётся</span>}
    <PackOpenReveal card={result.card} onClose={onClose} />
  </div>;
}
