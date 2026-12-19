import type { OwnedCardView } from '@/lib/types';

export type ConfirmedPromotionFootballer = Readonly<{
  source: 'server-confirmed';
  receiptId: string;
  /** A committed result already authorized and resolved by the host. */
  card: OwnedCardView;
}>;

/** Compare presentation inputs only. The host still verifies account and grant ownership. */
export function promotionFootballerFor(
  receipt: Readonly<{ kind: 'promotion' | 'briefcase'; receiptId: string }>,
  result: ConfirmedPromotionFootballer | undefined,
): ConfirmedPromotionFootballer | null {
  return receipt.kind === 'promotion' && result?.source === 'server-confirmed' &&
    result.receiptId === receipt.receiptId && result.card?.instanceId ? result : null;
}
