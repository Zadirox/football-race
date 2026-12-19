'use client';

import { useEffect, useState } from 'react';
import type { trialCooldownAction } from '@/lib/actions/winter-trials';
import type { MasterOpeningId } from './MasterOpeningReveal';

export function useTrialCooldown(id: MasterOpeningId, visible: boolean): string | null {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!visible) { setSeconds(null); return; }
    let disposed = false;
    const request = new AbortController();
    let pending = false;
    let timer: number;
    const check = async () => {
      if (disposed || pending) return;
      pending = true;
      window.clearTimeout(timer);
      const result = await fetch('/api/winter-trial-cooldown?trial=' + encodeURIComponent(id), {
        cache: 'no-store', credentials: 'same-origin', signal: request.signal,
      }).then(async response => response.ok
        ? await response.json() as Awaited<ReturnType<typeof trialCooldownAction>> : null).catch(() => null);
      pending = false;
      if (disposed) return;
      if (!result?.ok) {
        timer = window.setTimeout(check, 5000);
        return;
      }
      if (!result.cooldown) {
        setSeconds(null);
        return;
      }
      const remainingAtRead = result.cooldown.availableAt - result.cooldown.serverTime;
      if (remainingAtRead <= 0) {
        setSeconds(null);
        timer = window.setTimeout(check, 1000);
        return;
      }
      const until = performance.now() + remainingAtRead;
      const tick = () => {
        const remaining = Math.ceil((until - performance.now()) / 1000);
        if (remaining <= 0) { void check(); return; }
        setSeconds(remaining);
        timer = window.setTimeout(tick, 250);
      };
      tick();
    };
    const resume = () => { if (!document.hidden) void check(); };
    void check();
    document.addEventListener('visibilitychange', resume);
    return () => {
      disposed = true;
      request.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [id, visible]);
  if (!seconds) return null;
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}
