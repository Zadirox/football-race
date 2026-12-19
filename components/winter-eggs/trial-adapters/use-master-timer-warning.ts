'use client';

import { useEffect, useRef } from 'react';
import { isLowTime, nextMasterWarning, type WarningHistory } from './master-timer-warning';

type WarningAudio = {
  open: (id: 'grinch' | 'snowman', options: { music: false }) => void;
  ready: () => Promise<boolean>;
  setMute: (muted: boolean) => void;
  setSuspended: (hidden: boolean) => void;
  sound: (kind: 'time-low' | 'time-count', second?: number) => boolean;
  dispose: () => Promise<void>;
};

export function useMasterTimerWarning(id: 'grinch' | 'snowman', attempt: string | null, deadline: number | undefined, serverClock: number, muted: boolean) {
  const audio = useRef<WarningAudio | null>(null);
  const mute = useRef(muted);
  mute.current = muted;
  const history = useRef<WarningHistory>({ seen: new Set<string>() });

  useEffect(() => {
    let active = true;
    const url = '/trials/audio.js';
    const unlock = () => {
      if (!mute.current) void audio.current?.ready().catch(() => false);
    };
    const visibility = () => audio.current?.setSuspended(document.hidden);
    void (import(/* webpackIgnore: true */ url) as Promise<{ createTrialAudio: () => WarningAudio }>).then((module) => {
      if (!active) return;
      audio.current = module.createTrialAudio();
      audio.current.setMute(mute.current);
      audio.current.setSuspended(document.hidden);
      // The exact warning sounds, not a second background soundtrack.
      audio.current.open(id, { music: false });
      unlock();
    }).catch(() => {});
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      active = false;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', visibility);
      void audio.current?.dispose();
      audio.current = null;
    };
  }, [id]);

  useEffect(() => { audio.current?.setMute(muted); }, [muted]);
  const left = deadline === undefined ? undefined : deadline - serverClock;
  useEffect(() => {
    if (!attempt || deadline === undefined || left === undefined) return;
    const cue = nextMasterWarning(history.current, `${attempt}:${deadline}`, left, !document.hidden);
    if (cue && !muted) audio.current?.sound(cue[0], cue[1]);
  }, [attempt, deadline, left, muted]);
  return isLowTime(left);
}
