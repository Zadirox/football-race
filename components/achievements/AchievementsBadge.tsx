'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getMyAchievementsStateAction, markMyAchievementUnlocksSeenAction } from '@/lib/actions/achievements';
import type { AchievementGrantView, AchievementItemView } from '@/lib/types';
import { AchievementUnlockToast } from './AchievementUnlockToast';

type Props = {
  enabled: boolean;
  isLoggedIn: boolean;
};

export function AchievementsBadge({ enabled, isLoggedIn }: Props) {
  const router = useRouter();
  const [unseenCount, setUnseenCount] = useState(0);
  const [activeGrant, setActiveGrant] = useState<AchievementGrantView | null>(null);
  const [activeAchievement, setActiveAchievement] = useState<AchievementItemView | null>(null);
  const autoShownGrantIdsRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef(false);

  const refresh = useCallback(async (opts?: { allowAutoShow?: boolean }) => {
    if (!enabled || !isLoggedIn || inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const state = await getMyAchievementsStateAction();
      setUnseenCount(Math.max(0, Number(state.unseenCount) || 0));

      if (opts?.allowAutoShow) {
        const nextGrant = state.recentGrants.find((g) => g.isNew && !autoShownGrantIdsRef.current.has(g.id));
        if (nextGrant) {
          autoShownGrantIdsRef.current.add(nextGrant.id);
          const achievement = state.achievements.find((a) => a.id === nextGrant.achievementId) ?? null;
          setActiveGrant(nextGrant);
          setActiveAchievement(achievement);
        }
      }
    } catch {
      // keep previous state
    } finally {
      inFlightRef.current = false;
    }
  }, [enabled, isLoggedIn]);

  useEffect(() => {
    if (!enabled || !isLoggedIn) {
      setUnseenCount(0);
      setActiveGrant(null);
      setActiveAchievement(null);
      return;
    }

    void refresh({ allowAutoShow: true });
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const onChanged = () => void refresh({ allowAutoShow: true });
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('achievements:changed', onChanged as EventListener);
    const interval = window.setInterval(() => void refresh(), 60000);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('achievements:changed', onChanged as EventListener);
      window.clearInterval(interval);
    };
  }, [enabled, isLoggedIn, refresh]);

  const closeUnlock = useCallback(async () => {
    const grantId = activeGrant?.id;
    setActiveGrant(null);
    setActiveAchievement(null);
    if (grantId) {
      setUnseenCount((c) => Math.max(0, c - 1));
      void markMyAchievementUnlocksSeenAction([grantId]);
    }
  }, [activeGrant?.id]);

  if (!enabled || !isLoggedIn) return null;

  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label={unseenCount > 0 ? `Достижения: ${unseenCount} новых` : 'Достижения'}
        title={unseenCount > 0 ? `Достижения: ${unseenCount} новых` : 'Достижения'}
        onClick={() => router.push('/achievements')}
        style={{ position: 'relative' }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M8 4h8v2a4 4 0 0 1-8 0V4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M6 4h2v2a6 6 0 0 0 8 0V4h2M9 20h6M12 12v4M9 20v-2a3 3 0 0 1 6 0v2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6 6H4a2 2 0 0 0 2 2M18 6h2a2 2 0 0 1-2 2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
        {unseenCount > 0 ? (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              minWidth: 18,
              height: 18,
              padding: '0 4px',
              borderRadius: 999,
              background: 'var(--lime, #c8f25a)',
              color: '#111',
              fontSize: 10,
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 1,
            }}
          >
            {unseenCount > 9 ? '9+' : unseenCount}
          </span>
        ) : null}
      </button>
      <AchievementUnlockToast grant={activeGrant} achievement={activeAchievement} onClose={() => void closeUnlock()} />
    </>
  );
}
