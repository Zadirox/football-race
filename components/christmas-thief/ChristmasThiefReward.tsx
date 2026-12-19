'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { markMyAchievementUnlocksSeenAction } from '@/lib/actions/achievements';
import { getRewardAudioOutput } from '@/lib/audio';
import { acquireThiefFirstView } from './first-view';

const ChristmasThiefCinema = dynamic(
  () => import('./ChristmasThiefCinema').then((component) => component.ChristmasThiefCinema),
  { ssr: false },
);

export function ChristmasThiefReward({ grantId, pendingFirstView }: {
  grantId: string;
  pendingFirstView: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const automatic = useRef<(() => void) | null>(null);
  const closing = useRef(false);

  useEffect(() => {
    if (!pendingFirstView) return;
    let cancelled = false;
    const tryOpen = async () => {
      if (cancelled || automatic.current) return;
      const release = await acquireThiefFirstView();
      if (!release || cancelled || automatic.current) { release?.(); return; }
      automatic.current = release;
      getRewardAudioOutput();
      setOpen(true);
    };
    void tryOpen();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'footballrace:secret-hunter:first-view:v1') return;
      if (event.newValue) return;
      void tryOpen();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
      const release = automatic.current;
      if (release) {
        automatic.current = null;
        release();
      }
    };
  }, [grantId, pendingFirstView]);

  async function closeCinema(personalize = false) {
    if (closing.current) return;
    closing.current = true;
    const release = automatic.current;
    automatic.current = null;
    setOpen(false);
    try {
      if (release) await markMyAchievementUnlocksSeenAction([grantId]);
    } catch { /* No reward is written here; the server may offer another first view. */ }
    finally {
      release?.();
      closing.current = false;
      if (personalize) router.push('/personalization');
      else if (release) router.refresh();
    }
  }

  return (
    <>
      <button type="button" className="sh-hunter__replay" data-testid="secret-hunter-replay" onClick={() => {
        if (closing.current) return;
        getRewardAudioOutput();
        setOpen(true);
      }}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2.8 13 8l-8 5.2Z" fill="currentColor"/></svg>
        Повторить сцену
      </button>
      {open && <ChristmasThiefCinema
        onContinue={() => void closeCinema()}
        onPersonalize={() => void closeCinema(true)}
      />}
    </>
  );
}
