'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { achievementAnnouncementQueue } from '@/lib/achievements/announcement-queue';
import { isRewardCinematicActive, play, subscribeRewardCinematic } from '@/lib/audio';
import { isPackAudioHeld, subscribePackAudio } from '@/lib/ui/pack-audio-ownership';
import { getMyAchievementsStateAction, claimMyAchievementAnnouncementAction } from '@/lib/actions/achievements';
import type { AchievementGrantView, AchievementItemView } from '@/lib/types';
import { AchievementUnlockToast } from './AchievementUnlockToast';

type Props = { enabled: boolean; isLoggedIn: boolean; activityId?: string };
type Entry = { grant: AchievementGrantView; achievement: AchievementItemView | null };

const overlays = 'dialog[open],[aria-modal="true"],[data-trial-id][open],[data-arrival-scene][open],.winter-reveal-host';
function blocked() {
  return document.visibilityState !== 'visible' ||
    document.body.dataset.gameBusy === '1' || document.body.dataset.arrivalPending === '1' ||
    !!document.querySelector(overlays) || isRewardCinematicActive() || isPackAudioHeld();
}

export function AchievementsBadge({ enabled, isLoggedIn, activityId }: Props) {
  const router = useRouter();
  const [unseenCount, setUnseenCount] = useState(0);
  const [active, setActive] = useState<Entry | null>(null);
  const [hidden, setHidden] = useState(true);
  const [queue, setQueue] = useState<Entry[]>([]);
  const consumed = useRef(new Set<string>());
  const inFlight = useRef(false);
  const retryAfter = useRef(0);
  const claimInFlight = useRef(false);
  const sounded = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled || !isLoggedIn || inFlight.current || document.hidden) return;
    inFlight.current = true;
    try {
      const state = await getMyAchievementsStateAction();
      if (!state.isOwner || !state.profileId) return;
      setUnseenCount(Math.max(0, state.unseenCount || 0));
      setQueue(achievementAnnouncementQueue(state.recentGrants, consumed.current).map(grant => ({
        grant, achievement: state.achievements.find(item => item.id === grant.achievementId) ?? null,
      })));
    } catch { /* Retry without discarding the last confirmed state. */ }
    finally { inFlight.current = false; }
  }, [enabled, isLoggedIn]);

  useEffect(() => { void refresh(); }, [refresh, activityId]);
  useEffect(() => {
    if (!enabled || !isLoggedIn) return;
    const wake = () => { void refresh(); };
    window.addEventListener('focus', wake);
    window.addEventListener('achievements:changed', wake);
    document.addEventListener('visibilitychange', wake);
    const poll = window.setInterval(wake, 20000);
    return () => {
      window.removeEventListener('focus', wake);
      window.removeEventListener('achievements:changed', wake);
      document.removeEventListener('visibilitychange', wake);
      window.clearInterval(poll);
    };
  }, [enabled, isLoggedIn, refresh]);

  useEffect(() => {
    if (!enabled || !isLoggedIn || (!queue.length && !active)) return;
    const tick = () => {
      const isBlocked = blocked();
      setHidden(isBlocked);
      if (isBlocked || active || claimInFlight.current || performance.now() < retryAfter.current) return;
      const next = queue.find(entry => !consumed.current.has(entry.grant.id));
      if (!next) return;
      claimInFlight.current = true;
      void claimMyAchievementAnnouncementAction(next.grant.id).then(result => {
        if (!result.ok) { retryAfter.current = performance.now() + 3000; return; }
        consumed.current.add(next.grant.id);
        // Keep a claimed entry even if a refresh replaced the queue during the request.
        setQueue(prev => prev.filter(row => row.grant.id !== next.grant.id));
        setUnseenCount(count => Math.max(0, count - 1));
        if (result.claimed) { setHidden(blocked()); setActive(next); }
      }).catch(() => { retryAfter.current = performance.now() + 3000; })
        .finally(() => { claimInFlight.current = false; });
    };
    tick();
    const timer = window.setInterval(tick, 190);
    const cinematic = subscribeRewardCinematic(tick);
    const packs = subscribePackAudio(tick);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer); cinematic(); packs(); document.removeEventListener('visibilitychange', tick); };
  }, [active, queue, enabled, isLoggedIn]);

  const closeUnlock = useCallback(() => setActive(null), []);
  useEffect(() => {
    if (hidden || !active) return;
    if (sounded.current !== active.grant.id && !blocked()) {
      sounded.current = active.grant.id;
      play('achievement');
    }
  }, [hidden, active]);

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
      {!hidden && active && <AchievementUnlockToast key={active.grant.id} grant={active.grant} achievement={active.achievement} onClose={closeUnlock} />}
    </>
  );
}
