'use client';

import { useEffect, useRef, useState } from 'react';
import { winterStoryRoomFree } from '@/lib/ui/winter-story-room';
import { isPackAudioHeld } from '@/lib/ui/pack-audio-ownership';
import { isRewardCinematicActive } from '@/lib/audio';
import type { WinterPassView } from '@/lib/game/winter-pass-calendar';
import { KUBYCH_DIALOGUES, KUBYCH_EMPTY } from '@/lib/game/kubych-dialogues';
import styles from './winter-pass-story.module.css';

import { winterStoryPhase } from '@/lib/game/winter-story-phase';

export function WinterPassStory({ pass, player, season, active, arrival, promotion, blocked, serverNow, refresh }: {
  pass?: WinterPassView | null;
  player?: string;
  season: string;
  active: boolean;
  arrival: boolean;
  promotion: boolean;
  blocked: boolean;
  serverNow?: string;
  refresh: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLButtonElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const [unread, setUnread] = useState(false);
  const campaign = pass && player && active ? `footballrace:kubych:${season}:${player}:${pass.startDate}` : null;
  const scope = campaign ? `${campaign}:${pass!.day}` : null;
  const phase = winterStoryPhase({ active: Boolean(scope), arrival, promotion, blocked, seen: !unread });

  useEffect(() => {
    if (!scope) { setUnread(false); return; }
    let show = true;
    try {
      show = localStorage.getItem(scope) !== '1';
    } catch { /* Хранилище необязательно. */ }
    setUnread(show);
  }, [scope]);

  useEffect(() => {
    if (phase !== 'kubych') return;
    const show = () => {
      const node = panel.current;
      if (!node?.isConnected || node.open || !winterStoryRoomFree(document) || isRewardCinematicActive() || isPackAudioHeld()) return;
      try {
        if (scope && localStorage.getItem(scope) === '1') { setUnread(false); return; }
      } catch { /* Optional storage. */ }
      previous.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      node.showModal();
      end.current?.focus();
    };
    // Give the presentation host a frame to react to closure of a promotion notice.
    const first = window.setTimeout(show, 350);
    const retry = window.setInterval(show, 650);
    return () => { window.clearTimeout(first); window.clearInterval(retry); };
  }, [phase, scope]);

  useEffect(() => {
    if (!pass || !active) return;
    const clockSample = serverNow ? Date.parse(serverNow) : NaN;
    const ms = Date.parse(pass.nextResetAt) - (Number.isFinite(clockSample) ? clockSample : Date.now());
    const timer = window.setTimeout(refresh, Math.max(1000, Math.min(86_400_000, ms + 100)));
    return () => window.clearTimeout(timer);
  }, [active, pass?.nextResetAt, refresh, serverNow]);

  if (!pass || !active || !scope) return null;
  const story = KUBYCH_DIALOGUES[pass.day - 1];
  if (!story) return null;
  function close() {
    try {
      localStorage.setItem(scope!, '1');
    } catch { /* Memory still prevents repeat until reload. */ }
    setUnread(false);
    previous.current?.focus({ preventScroll: true });
  }
  const limited = pass.remaining !== null;
  const unlockDate = new Date(`${pass.startDate}T06:00:00Z`);
  unlockDate.setUTCDate(unlockDate.getUTCDate() + 7);
  const unlockLabel = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'long', timeZone: 'Europe/Moscow',
  }).format(unlockDate);
  const mood = pass.day === 3 ? 'storm' : pass.day >= 6 ? 'festive' : pass.day === 1 ? 'welcome' : 'working';
  return <dialog ref={panel} className={styles.dialog} aria-labelledby="kubych-title" onClose={close}>
    <div className={styles.layout}>
      <div className={styles.portrait} aria-hidden="true">
        <img src={`/art/kubych/${mood}.webp`} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />
      </div>
      <section>
        <p className={styles.eyebrow}>Кубыч · День {pass.day}</p>
        <h2 id="kubych-title">{story.title}</h2>
        <div className={styles.passNote}>
          <div className={styles.today}>
            <span>Броски сегодня</span>
            <strong>{limited ? `${pass.remaining} из ${pass.allowance}` : 'Без лимита'}</strong>
          </div>
          <ul>
            <li>Кубики в запасе не сгорают.</li>
            {limited ? <>
              <li>Лимит обновляется в <b>09:00 по Москве</b>.</li>
              <li>С <b>{unlockLabel}, 09:00 МСК</b> (день 8) ограничений больше нет.</li>
            </> : <li>С 8-го дня можно бросать, пока есть кубики.</li>}
          </ul>
        </div>
        <p>{story.line}</p>
        <button ref={end} type="button" className={styles.button} onClick={() => panel.current?.close()}>На карту</button>
      </section>
    </div>
  </dialog>;
}

export function WinterPassCounter({ pass }: { pass?: WinterPassView | null }) {
  if (!pass || pass.remaining === null) return null;
  return <span className={styles.counter} title={pass.remaining === 0 ? KUBYCH_EMPTY : 'Лимит зимних бросков обновляется в 09:00 по Москве. С 8-го дня ограничений нет.'} aria-label={`Зимний пропуск: осталось ${pass.remaining} из ${pass.allowance}`}>
    <small>Броски сегодня</small> <b>{pass.remaining} / {pass.allowance}</b>
  </span>;
}
