'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { WinterMechanicStage } from '@/components/winter-mechanics/WinterMechanicStage';
import { WINTER_MECHANIC_CODES, WINTER_MECHANIC_CUES, WINTER_MECHANIC_PRESENTATION, isWinterMechanicCode, type WinterMechanicCode } from '@/lib/game/winter-mechanic-presentation';
import { createWinterMechanicPreviewTransport, winterMechanicFixture, type PreviewScenario } from './mechanic-fixtures';
import styles from './winter-mechanic-lab.module.css';

export function WinterMechanicLab() {
  const [code, setCode] = useState<WinterMechanicCode>('38');
  const [mode, setMode] = useState<PreviewScenario>('normal');
  const [run, setRun] = useState(0);
  const [previewStartedAt, setPreviewStartedAt] = useState<number>();
  useEffect(() => setPreviewStartedAt(Date.now()), []);
  const [audioError, setAudioError] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const fixture = useMemo(() => winterMechanicFixture(code, mode, `${code}-${mode}-${run}`, previewStartedAt), [code, mode, run, previewStartedAt]);
  const transport = useMemo(() => createWinterMechanicPreviewTransport(fixture, mode), [fixture, mode]);

  return <main className={styles.main}>
    <a className={styles.back} href="/winter-master-qa">← К зимнему QA</a>
    <header className={styles.header}>
      <p>Локальная репетиция · 17 сценариев</p>
      <h1>Зимние механики</h1>
      <span>Выбор, ожидание и квитанции без записи в игру. На карте работают только подтверждённые серверные механики.</span>
    </header>
    <div className={styles.toolbar}>
      <label>Механика<select aria-label="Механика" value={code} onChange={event => {
        if (isWinterMechanicCode(event.target.value)) { audio.current?.pause(); setAudioError(false); setPreviewStartedAt(Date.now()); setCode(event.target.value); }
      }}>{WINTER_MECHANIC_CODES.map(id => <option key={id} value={id}>{id} · {WINTER_MECHANIC_PRESENTATION[id].title}</option>)}</select></label>
      <label>Состояние<select aria-label="Состояние" value={mode} onChange={event => {
        if (event.target.value === 'normal' || event.target.value === 'denied' || event.target.value === 'offline' || event.target.value === 'empty') {
          setPreviewStartedAt(Date.now()); setMode(event.target.value);
        }
      }}><option value="normal">Обычный пример</option><option value="denied">Отказ</option>
        <option value="offline">Нет ответа</option><option value="empty">Нет вариантов</option></select></label>
      <button type="button" onClick={() => { setPreviewStartedAt(Date.now()); setRun(value => value + 1); }}>Сбросить пример</button>
    </div>
    <WinterMechanicStage initial={fixture} transport={transport} />
    <div className={styles.audition}>
      <audio key={code} ref={audio} src={`/soundscape/gameplay/${WINTER_MECHANIC_CUES[code]}.ogg`} preload="none" />
      <button type="button" onClick={() => {
        if (!audio.current) return;
        setAudioError(false);
        audio.current.volume = .35;
        audio.current.currentTime = 0;
        void audio.current.play().catch(() => setAudioError(true));
      }}>Прослушать оригинальный сигнал</button>
      <span>{audioError ? 'Сигнал недоступен.' : 'Отдельное прослушивание · не игровой исход'}</span>
    </div>
  </main>;
}
