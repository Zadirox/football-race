'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { ActivityView } from '@/lib/types';
import styles from './map-commentator.module.css';

const moscowClock = new Intl.DateTimeFormat('ru-RU', { hour:'2-digit', minute:'2-digit', timeZone:'Europe/Moscow' });

export function MapCommentator({ feed, visible, muted, historyRequest = 0 }: { feed: ActivityView[]; visible: boolean; muted: boolean; historyRequest?: number }) {
  const panelId = useId();
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeControl = useRef<HTMLButtonElement>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const tracked = useRef(new Set(feed.map(({ id }) => id)));
  const [hydrated, setHydrated] = useState(false);
  // A fast App Router transition can change pathname before the streamed
  // GameHud boundary hydrates. Keep this anchor and its initial visibility
  // identical on the server and client; only then honor the active route.
  const shown = hydrated && visible;
  useEffect(() => { setHydrated(true); }, []);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const appliedHistoryRequest = useRef(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);

  function stopReading() {
    // All map-commentator narration is opt-in. It never uses the game's audio mixer.
    if (!utterance.current) return;
    utterance.current = null;
    window.speechSynthesis?.cancel();
  }

  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech || !window.SpeechSynthesisUtterance) return;
    const findVoice = () => setVoice(speech.getVoices().find(v => v.localService && /^ru(?:-|_|$)/i.test(v.lang)) ?? null);
    findVoice();
    speech.addEventListener('voiceschanged', findVoice);
    const stopWhenHidden = () => { if (document.hidden) stopReading(); };
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => {
      speech.removeEventListener('voiceschanged', findVoice);
      document.removeEventListener('visibilitychange', stopWhenHidden);
      stopReading();
    };
  }, []);

  useEffect(() => {
    const previous = tracked.current;
    const newItems = feed.filter(({ id }) => !previous.has(id));
    const next = new Set(feed.map(({ id }) => id));
    for (const id of previous) {
      if (next.size >= 120) break;
      next.add(id);
    }
    tracked.current = next;
    if (newItems.length && !open) setUnread(value => Math.min(99, value + newItems.length));
    if (!shown || muted || !voiceEnabled || !voice) {
      stopReading();
      return;
    }
    // Read only the newest new entry; never queue catch-up or overlap the preceding line.
    if (!newItems[0] || document.hidden) return;
    stopReading();
    const line = new SpeechSynthesisUtterance(newItems[0].message);
    line.voice = voice;
    line.lang = voice.lang;
    line.rate = 0.96;
    line.volume = 0.6;
    utterance.current = line;
    line.onend = line.onerror = () => { if (utterance.current === line) utterance.current = null; };
    window.speechSynthesis.speak(line);
  }, [feed, muted, open, shown, voice, voiceEnabled]);

  useEffect(() => { if (!shown) setOpen(false); }, [shown]);
  useEffect(() => {
    if (!shown || historyRequest === appliedHistoryRequest.current) return;
    appliedHistoryRequest.current = historyRequest;
    setUnread(0);
    setOpen(true);
  }, [historyRequest, shown]);

  useEffect(() => {
    if (!open || !shown) return;
    closeControl.current?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open],[aria-modal="true"]')) return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, [open, shown]);

  const toggle = () => {
    if (!open) setUnread(0);
    setOpen(value => !value);
  };

  return <div ref={root} className={styles.anchor} hidden={!shown}>
    <button ref={trigger} className={styles.trigger} type="button" aria-controls={open ? panelId : undefined}
      aria-expanded={open} aria-label={unread ? `Комментатор · новых реплик: ${unread}` : 'Комментатор'}
      title="Комментатор" onClick={toggle}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="9" y="2.8" width="6" height="12" rx="3"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3.2m-3 0h6"/>
      </svg>
      {unread > 0 && !open && <span className={styles.badge} aria-hidden="true"/>}
    </button>
    {open && <section id={panelId} aria-labelledby={titleId} className={styles.panel}>
      <header className={styles.head}>
        <div><p>Прямой эфир</p><h2 id={titleId}>Комментатор</h2></div>
        <button ref={closeControl} type="button" className={styles.close} aria-label="Закрыть комментатор"
          onClick={() => { setOpen(false); trigger.current?.focus(); }}>×</button>
      </header>
      <div className={styles.voice}>
        <button type="button" aria-pressed={voiceEnabled} disabled={!voice} onClick={() => {
          if (voiceEnabled) stopReading();
          setVoiceEnabled(value => !value);
        }}>{voiceEnabled ? 'Голос включён' : 'Голос выключен'}</button>
        <span>{!voice ? 'Нет локального русского голоса' : muted ? 'Общий звук выключен' : 'Озвучивать новые реплики'}</span>
      </div>
      {feed.length ? <ol className={styles.entries} aria-live="polite" aria-relevant="additions">
        {feed.slice(0,30).map(item => <li key={item.id} data-kind={item.kind}>
          <time dateTime={item.createdAt}>{Number.isNaN(new Date(item.createdAt).getTime()) ? '—' : moscowClock.format(new Date(item.createdAt))}</time>
          <span>{item.message}</span>
        </li>)}
      </ol> : <p className={styles.empty}>Пока тихо. Реплики появятся здесь.</p>}
    </section>}
  </div>;
}
