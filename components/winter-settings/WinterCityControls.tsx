'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { WINTER_CITY_DEFAULTS, type CityEvent, type WinterCitySettings } from '@/lib/game/winter-city-settings';
import { useWinterCity } from './WinterCityProvider';
import styles from './winter-city-controls.module.css';

export function WinterCityControls({ overlays, onOverlays, onSecrets, onEvent, busy = false }: {
  overlays: boolean;
  onOverlays: () => void;
  onSecrets?: () => void;
  onEvent: (kind: CityEvent) => void;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const wrapper = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [anchor, setAnchor] = useState({ right: 20, bottom: 76 });
  const id = useId();
  const { settings, setSettings, trigger } = useWinterCity();
  function change<K extends keyof WinterCitySettings>(key: K, value: WinterCitySettings[K]) {
    setSettings(old => ({ ...old, [key]: value }));
  }
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const box = toggle.current?.getBoundingClientRect();
      if (!box) return;
      setAnchor({ right: Math.max(12, window.innerWidth - box.right), bottom: Math.max(65, window.innerHeight - box.top + 10) });
    };
    place();
    close.current?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !wrapper.current?.contains(e.target) && !panel.current?.contains(e.target) && !document.querySelector('dialog[open]')) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', place);
    };
  }, [open]);
  function dismiss() {
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  }
  function launch(event: CityEvent) {
    if (busy || !trigger(event)) { setNotice('Дождись завершения текущей сцены или хода.'); return; }
    dismiss();
    onEvent(event);
  }
  return <div ref={wrapper} className={styles.wrap}>
    <button ref={toggle} type="button" className="icon-btn" aria-expanded={open} aria-controls={id} aria-label="Настройки Зимней столицы" title="Настройки Зимней столицы"
      onClick={() => { setOpen(v => !v); setNotice(''); }}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="#121c28"/><circle cx="16" cy="12" r="2" fill="#121c28"/><circle cx="10" cy="18" r="2" fill="#121c28"/>
      </svg>
    </button>
    {open && createPortal(<section ref={panel} id={id} role="dialog" aria-labelledby={id+'-title'} className={styles.panel}
      style={{ right: anchor.right, bottom: anchor.bottom, maxHeight: `min(610px, calc(100dvh - ${anchor.bottom + 16}px))` }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); dismiss(); } }}>
      <header className={styles.head}>
        <div><p>Зимняя столица</p><h2 id={id+'-title'}>Настройки города</h2></div>
        <button ref={close} className={styles.close} type="button" onClick={dismiss} aria-label="Закрыть настройки">×</button>
      </header>
      <label className={styles.slider} htmlFor={id+'-snow'}>
        <span>Интенсивность снега</span><output htmlFor={id+'-snow'}>{Math.round(settings.snow * 100)}%</output>
        <input id={id+'-snow'} aria-label="Интенсивность снега" type="range" min="0" max="2" step=".04" value={settings.snow}
          onChange={event => change('snow', event.currentTarget.valueAsNumber)} />
      </label>
      <div className={styles.grid}>
        <label className={styles.check}><input type="checkbox" checked={settings.motion === 'reduced'}
          onChange={event => change('motion', event.currentTarget.checked ? 'reduced' : 'system')} /> Меньше движения</label>
        <label className={styles.check}><input type="checkbox" checked={overlays} onChange={onOverlays} /> Клетки и игроки</label>
      </div>
      <div className={styles.events} role="group" aria-label="Городские представления">
        <span>Городские представления</span>
        <button type="button" className={styles.action} disabled={busy} onClick={() => launch('plaza')}>Площадь чемпионов</button>
        <button type="button" className={styles.action} disabled={busy} onClick={() => launch('fireworks')}>Салют</button>
        <button type="button" className={styles.action} disabled={busy} onClick={() => launch('stadium')}>Шоу стадиона</button>
      </div>
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      <footer className={styles.foot}>
        <button type="button" className={styles.action} onClick={() => { setSettings(old => ({ ...old, snow: WINTER_CITY_DEFAULTS.snow, motion: WINTER_CITY_DEFAULTS.motion })); setNotice(''); }}>Сбросить настройки</button>
        {onSecrets && <button type="button" className={styles.action} onClick={onSecrets}>Восемь тайн</button>}
      </footer>
    </section>, document.body)}
  </div>;
}
