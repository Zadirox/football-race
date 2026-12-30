'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { claimMyHolidayNoticeAction, recordMyNewYearVisitAction } from '@/lib/actions/new-year-2027';
import { isRewardCinematicActive } from '@/lib/audio';
import { winterStoryRoomFree } from '@/lib/ui/winter-story-room';
import { HolidayNotice } from './HolidayNotice';

function canShowHolidayNotice() {
  return winterStoryRoomFree(document) && !isRewardCinematicActive()
    && !document.querySelector('html[data-pack-opening="true"], .pack-preopen');
}

/**
 * Registers an authorized visible game-screen visit for New Year 2027 campaign.
 * Mounted in (game) layout only (not QA/cron/prefetch). Server is source of truth.
 */
export function NewYearVisitTracker() {
  const [showNotice, setShowNotice] = useState(false);
  const [roomFree, setRoomFree] = useState(false);
  useEffect(() => {
    let active = true;
    let busy = false;
    let claimDone = false;
    let nextClaim = 0;
    let visitedDate = '';
    let nextVisit = 0;
    const mskDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow', dateStyle: 'short' });
    async function check() {
      if (!active || document.hidden || busy) return;
      busy = true;
      try {
        const today = mskDate.format(new Date());
        if (today !== visitedDate && Date.now() >= nextVisit) {
          nextVisit = Date.now() + 30_000;
          const visit = await recordMyNewYearVisitAction();
          if (visit.ok || visit.code === 'AUTH_REQUIRED' || visit.code === 'CONFIG_MISSING') visitedDate = today;
        }
        if (!active) return;
        const free = canShowHolidayNotice();
        setRoomFree(free);
        if (!free || claimDone || Date.now() < nextClaim) return;
        const notice = await claimMyHolidayNoticeAction();
        if (!active) return;
        if (notice.ok && notice.data?.claimed) setShowNotice(true);
        claimDone = notice.ok && notice.data?.retryAfterMs == null;
        nextClaim = Date.now() + (notice.ok ? notice.data?.retryAfterMs ?? 0 : 30_000);
      } catch {
        nextClaim = Date.now() + 30_000;
      } finally {
        busy = false;
      }
    }
    function syncRoom() {
      if (!active) return;
      setRoomFree(canShowHolidayNotice());
    }
    const observer = new MutationObserver(syncRoom);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'data-pack-opening', 'data-winter-opening-reserved'] });
    const timer = window.setInterval(() => { void check(); }, 1500);
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      observer.disconnect();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return showNotice && roomFree ? createPortal(<HolidayNotice onClose={() => setShowNotice(false)} />, document.body) : null;
}
