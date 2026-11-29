'use client';

import { useEffect } from 'react';
import type { AchievementGrantView, AchievementItemView, AchievementTier } from '@/lib/types';

type Props = {
  grant: AchievementGrantView | null;
  achievement: AchievementItemView | null;
  onClose: () => void;
};

const TIER_LABELS: Record<AchievementTier, string> = {
  bronze: 'Бронза',
  silver: 'Серебро',
  gold: 'Золото',
  diamond: 'Алмаз',
};

function isBig(tier: AchievementTier): boolean {
  return tier === 'gold' || tier === 'diamond';
}

export function AchievementUnlockToast({ grant, achievement, onClose }: Props) {
  const big = grant ? isBig(grant.tier) : false;

  useEffect(() => {
    if (!grant) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [grant, onClose]);

  useEffect(() => {
    if (!grant || big) return;
    const timer = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(timer);
  }, [grant, big, onClose]);

  if (!grant) return null;

  const title = achievement?.title ?? 'Достижение';
  const tierLabel = TIER_LABELS[grant.tier];
  const rewardText =
    grant.reward.kind === 'points' && grant.reward.amount
      ? `+${grant.reward.amount} очков`
      : grant.reward.kind === 'pack'
        ? 'Награда: пак'
        : grant.reward.kind === 'valuable_pack'
          ? 'Награда: ценный пак'
          : grant.reward.kind === 'cosmetic'
            ? 'Награда: косметика'
            : 'Награда: значок';

  if (big) {
    return (
      <div className="modal" role="dialog" aria-modal="true" aria-label="Новое достижение" onClick={onClose}>
        <div className="modal__card" onClick={(e) => e.stopPropagation()} style={{ width: 'min(560px, 100%)', textAlign: 'center' }}>
          <div className="modal__eyebrow">Новое достижение</div>
          <div style={{ fontSize: 52, lineHeight: 1, margin: '8px 0 12px' }} aria-hidden="true">🏆</div>
          <h2 className="modal__title" style={{ marginBottom: 8 }}>{title}</h2>
          <p className="modal__text" style={{ marginBottom: 14 }}>
            Получен уровень <strong>{tierLabel}</strong>. {rewardText}.
          </p>
          <div className="modal__actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn--primary" onClick={onClose}>Круто!</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        right: 16,
        bottom: 16,
        zIndex: 90,
        width: 'min(360px, calc(100vw - 32px))',
        borderRadius: 14,
        border: '2px solid rgba(255,255,255,0.7)',
        background: 'rgba(31, 21, 44, 0.96)',
        boxShadow: '4px 4px 0 rgba(31,21,44,0.35)',
        padding: '14px 16px',
        color: '#fff',
      }}
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ fontSize: 24, lineHeight: 1 }} aria-hidden="true">🎖️</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.8 }}>
            Достижение · {tierLabel}
          </div>
          <div style={{ fontWeight: 800, marginTop: 2 }}>{title}</div>
          <div style={{ fontSize: 13, opacity: 0.85, marginTop: 2 }}>{rewardText}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть уведомление"
          style={{
            background: 'transparent',
            border: 'none',
            color: '#fff',
            cursor: 'pointer',
            fontSize: 18,
            lineHeight: 1,
            padding: 0,
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
