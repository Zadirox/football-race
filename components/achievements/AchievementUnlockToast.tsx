'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { ACHIEVEMENT_TIER_LABELS, achievementBadgeSrc, formatAchievementReward } from '@/lib/achievements/ui';
import type { AchievementGrantView, AchievementItemView } from '@/lib/types';
import styles from './achievement-unlock.module.css';

export function AchievementUnlockToast({ grant, achievement, onClose }: {
  grant: AchievementGrantView; achievement: AchievementItemView | null; onClose: () => void;
}) {
  const [noArt, setNoArt] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(onClose, 5200);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return <aside className={styles.toast} data-achievement-toast="passive" data-tier={grant.tier}>
    <div className={styles.badge} aria-hidden="true">
      {noArt ? <svg viewBox="0 0 32 32" width={32} height={32} fill="none" stroke="currentColor">
        <path d="M9 5h14v10a7 7 0 0 1-14 0V5zm0 3H4v3a5 5 0 0 0 5 5m14-8h5v3a5 5 0 0 1-5 5m-7 6v5m-6 0h12" strokeWidth="1.7" strokeLinecap="round" />
      </svg> : <Image src={achievementBadgeSrc(grant.achievementId, grant.tier)} alt="" width={86} height={86} onError={() => setNoArt(true)} />}
    </div>
    <div className={styles.text} role="status" aria-live="polite">
      <small>Достижение · {ACHIEVEMENT_TIER_LABELS[grant.tier]}</small>
      <strong>{achievement?.title ?? 'Новое достижение'}</strong>
      <span>{formatAchievementReward(grant.reward)}</span>
    </div>
    <button className={styles.close} type="button" onClick={onClose} aria-label="Закрыть уведомление о достижении">×</button>
  </aside>;
}
