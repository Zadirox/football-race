'use client';

import { useEffect, useRef, useState } from 'react';
import { isMuted } from '@/lib/audio';
import type { WinterDiceEntry } from './catalog';
import styles from './winter-cosmetics.module.css';

export function DiceSoundSample({ entry, muted }: { entry: WinterDiceEntry; muted: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [notice, setNotice] = useState('');
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const source = audio.current;
    const visibility = () => { if (document.hidden) source?.pause(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { document.removeEventListener('visibilitychange', visibility); source?.pause(); };
  }, []);
  useEffect(() => { if (muted) audio.current?.pause(); }, [muted]);

  const audition = async () => {
    const source = audio.current;
    if (!source || !source.paused || document.hidden) return;
    let optedOut = muted;
    try { optedOut ||= isMuted(); } catch { /* Do not rely on preference storage. */ }
    if (optedOut) {
      setNotice('Звук выключен в настройках игры.');
      return;
    }
    setNotice('');
    source.currentTime = 0;
    source.volume = .82; // Frozen gameplay registry preview cue gain.
    try { await source.play(); } catch { setNotice('Не удалось запустить звук. Попробуй ещё раз.'); }
  };

  return <div className={styles['vault-sound']}>
    <audio ref={audio} src={`/art/cosmetics/v6/audio/dice.${entry.sound}.preview.ogg`} preload="none"
      onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    <button className={styles['vault-audition']} type="button" disabled={playing} onClick={() => void audition()}>
      {playing ? 'Проба броска…' : 'Послушать бросок · около 2 с'}
    </button>
    {notice && <p className={styles['vault-note']} role="status">{notice}</p>}
  </div>;
}
