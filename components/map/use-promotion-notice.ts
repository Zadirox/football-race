'use client';

import { type RefObject, useEffect, useRef } from 'react';
import { winterStoryRoomFree } from '@/lib/ui/winter-story-room';
import { isRewardCinematicActive } from '@/lib/audio';
import { isPackAudioHeld } from '@/lib/ui/pack-audio-ownership';
import { markPromotionNoticeShownAction, reservePromotionNoticeAction } from '@/lib/actions/promotion-notice';

type Right = { seasonId: string; chapter: number };
const roomFree = () => winterStoryRoomFree(document) && !isRewardCinematicActive() && !isPackAudioHeld();

export function usePromotionNotice(dialog: RefObject<HTMLDialogElement | null>, right: Right, auto: boolean, onSequenceSettled?: () => void) {
  const tried = useRef(false);
  const showing = useRef<(Right & { leaseToken: string }) | null>(null);
  const ackInFlight = useRef(false);
  const acknowledged = useRef(false);
  const openedLease = useRef<(Right & { leaseToken: string }) | null>(null);
  const mounted = useRef(false);
  const requestInFlight = useRef(false);
  const frame = useRef(0);

  const acknowledge = () => {
    const key = showing.current;
    if (!key || acknowledged.current || ackInFlight.current) return;
    ackInFlight.current = true;
    void markPromotionNoticeShownAction(key).then((reply) => {
      if (reply.ok) acknowledged.current = true;
    }).catch(() => undefined).finally(() => { ackInFlight.current = false; });
  };

  function open(key?: Right & { leaseToken: string }) {
    const node = dialog.current;
    if (!node?.isConnected || node.open || !roomFree()) return false;
    node.showModal();
    tried.current = true;
    if (!key) return true;
    openedLease.current = key;
    // Do not acknowledge a reservation while it might still be hidden.
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(() => {
        if (node.open && document.visibilityState === 'visible') {
          showing.current = key;
          acknowledge();
        }
      });
    });
    return true;
  }

  useEffect(() => {
    mounted.current = true;
    const retry = window.setInterval(() => {
      if (document.visibilityState === 'visible') acknowledge();
    }, 1400);
    window.addEventListener('online', acknowledge);
    return () => {
      mounted.current = false;
      window.clearInterval(retry);
      window.cancelAnimationFrame(frame.current);
      window.removeEventListener('online', acknowledge);
    };
  // GameHud remounts this component by the complete right key.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!auto || tried.current) return;
    let active = true;
    const key = { seasonId: right.seasonId, chapter: right.chapter, leaseToken: crypto.randomUUID() };
    const check = () => {
      if (!active || requestInFlight.current || tried.current || !roomFree() || !dialog.current) return;
      requestInFlight.current = true;
      const sentAt = performance.now();
      void reservePromotionNoticeAction(key).then((reply) => {
        if (!active || !mounted.current) return;
        if (!reply.ok) {
          if (reply.code === 'NOT_FOUND' || reply.code === 'FORBIDDEN' || reply.code === 'CONFLICT') tried.current = true;
          return;
        }
        if (reply.state === 'seen') { tried.current = true; onSequenceSettled?.(); return; }
        // Client elapsed check is conservative: never use a delayed lease
        // response whose remaining server validity is unknown.
        if (reply.state !== 'show' || performance.now() - sentAt > 8000 || !roomFree()) return;
        open(key);
      }).catch(() => undefined).finally(() => { requestInFlight.current = false; });
    };
    check();
    const timer = window.setInterval(check, 1250);
    return () => { active = false; window.clearInterval(timer); };
  }, [auto, dialog, right.seasonId, right.chapter, onSequenceSettled]);

  function finish() {
    if (openedLease.current) showing.current = openedLease.current;
    acknowledge();
  }
  async function showManually() {
    if (openedLease.current || acknowledged.current) return open(openedLease.current ?? undefined);
    // A real click must be just as durable as automatic presentation. Manual
    // opening of a previously seen invitation remains available.
    if (requestInFlight.current) return false;
    requestInFlight.current = true;
    const key = { seasonId: right.seasonId, chapter: right.chapter, leaseToken: crypto.randomUUID() };
    const start = performance.now();
    try {
      const response = await reservePromotionNoticeAction(key);
      if (!mounted.current || !response.ok) return false;
      if (response.state === 'seen') return open();
      return response.state === 'show' && performance.now() - start <= 8000 ? open(key) : false;
    } catch { return false; }
    finally { requestInFlight.current = false; }
  }
  return { finish, showManually };
}
