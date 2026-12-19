'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { meetingPoint, residents, roleById, sceneById, scheduledShared, type ResidentId } from '../winter-master/map-residents/catalog';
import type { ResidentsRuntime, ResidentSnapshot } from '../winter-master/map-residents/runtime';
import type { CityAudioMixer } from '../winter-master/map-audio/CityAudioMixer';
import { AdaptiveResidentHotspots } from './AdaptiveResidentHotspots';
import type { ResidentHitboxSource } from './hitboxes';
import { crossingResidentMeeting, isMeetingScene, readResidentMeetingSchedule, type ResidentMeetingSchedule } from './meeting-schedule';
import { PortraitDialogueV62 } from './portrait/PortraitDialogueV62';
import './residents.css';
import '../winter-scenes/fonts.css';
import './master-resident-dialogue.css';

export type ResidentFocus = (u: number, v: number, level: number) => void;

type Props = {
  root: RefObject<HTMLDivElement | null>;
  runtime: ResidentsRuntime;
  audio: CityAudioMixer;
  bounds: RefObject<ResidentHitboxSource>;
  blocked: boolean;
  onFocus?: ResidentFocus;
  schedule?: ResidentMeetingSchedule;
};

const port = '/art/map/residents/';
const gate = 'dialog[open],[role="dialog"][aria-modal="true"],[data-testid="egg-panel"],[data-christmas-cinema=true]';
const packGate = '[data-pack-opening="true"]';
const preference = 'footballrace:v51:meetings-on';
const noCamera = () => {};
type MeetingSource = 'local' | 'server' | null;
const preferredLocalScene = scheduledShared.find(s => s.id.startsWith('v68-shared-'))?.id ?? scheduledShared[0]?.id;
const time = (ms: number) => {
  const count = Math.ceil(Math.max(0, ms) / 1000);
  return [Math.floor(count / 60), count % 60].map(n => String(n).padStart(2, '0')).join(':');
};

function canStart(runtime: ResidentsRuntime, blocked: boolean) {
  return !blocked && !document.hidden && !runtime.inScene() && !runtime.paused && runtime.enabled &&
    !document.querySelector(gate + ',' + packGate);
}

type Caption = NonNullable<ResidentSnapshot['caption']>;
const composition: Record<ResidentId, readonly [string, string, string]> = {
  malder: ['#e5b981', '#312518', '50% 37%'], klyk: ['#9fe7d9', '#122e30', '50% 38%'],
  fazzy: ['#b8e686', '#233422', '49% 35%'], proxy: ['#f6b48b', '#382623', '51% 38%'],
  serge: ['#d9b7ff', '#2e2345', '49% 35%'],
};

function DialogueCard({ cue, runtime, audio, active, original, source, onClose, onFocus }: {
  cue: Caption | null; runtime: ResidentsRuntime; audio: CityAudioMixer; active: string;
  original: boolean; source: MeetingSource; onClose: () => void; onFocus: ResidentFocus;
}) {
  const scene = sceneById[active], role = cue && roleById[cue.id];
  const [accent, ink, crop] = role ? composition[role.id] : ['#e5be7f', '#291e19', '50%'];
  const style = { '--resident-accent': accent, '--resident-ink': ink, '--resident-crop': crop } as CSSProperties;
  const readVoice = useCallback((id: ResidentId) => audio.getResidentVoiceMotionV62(id), [audio]);
  const label = original ? (source === 'server' ? 'Встреча жителей' : 'Локальный показ встречи') : 'Жители Зимней столицы';
  return <aside className="resident-relay resident-dialogue" data-testid="resident-dialogue" data-anime-portrait={role ? "true" : undefined} data-speaker={role?.id}
    data-reduced={String(runtime.reduced)} data-beat={cue?.serial} data-meeting-source={source ?? undefined}
    aria-label="Диалог жителей" style={style}>
    {role && cue && <div className="resident-portrait" aria-hidden="true">
      <img className="resident-portrait-current" key={'still-' + role.id} src={port + 'dialogue/' + role.id + '.webp'} alt="" decoding="async" draggable={false}
        onError={e => {
          const image = e.currentTarget;
          if (!image.dataset.fallback) { image.dataset.fallback = 'true'; image.src = port + 'previews/' + role.id + '.webp'; }
        }} />
      <PortraitDialogueV62 key={role.id} id={role.id} serial={cue.serial} text={cue.text}
        reduced={runtime.reduced} active={runtime.getSnapshot().caption?.serial === cue.serial} voice={readVoice} viseme mimic />
      <span />
    </div>}
    <div className="resident-dialogue-copy">
      <div className="resident-scene-label" aria-hidden="true"><i />{label}{cue && <><b> / </b>{cue.title}</>}</div>
      <div className="resident-identity"><strong data-testid="resident-speaker">{role?.name ?? scene?.title ?? label}</strong>{role && <small>{role.title}</small>}</div>
      <div key={cue?.serial} className="resident-dialogue-line" aria-hidden="true">
        {cue?.text ?? (original ? 'Жители собираются на площади.' : 'Готовим реплику…')}
      </div>
      {cue && cue.serial > 0 && <small className="v51-parody-mark">Игровая пародия</small>}
      {original && <button type="button" className="winter-resident-focus" onClick={() => onFocus(...meetingPoint, 3)}>К площади</button>}
    </div>
    <button type="button" className="resident-dialogue-close" aria-label="Завершить диалог" title="Завершить диалог (Esc)" data-testid="resident-dialogue-close" onClick={onClose}>×</button>
  </aside>;
}

type Hosts = { map: HTMLElement; viewport: HTMLElement; stage: HTMLElement };
export function ResidentsHUD({ root, runtime, audio, bounds, blocked, onFocus = noCamera, schedule }: Props) {
  const [hosts, setHosts] = useState<Hosts | null>(null);
  const view = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot, runtime.getSnapshot);
  const [source, setSource] = useState<MeetingSource>(null);
  const [enabled, setEnabled] = useState(true);
  const [notice, setNotice] = useState('');
  const [remaining, setRemaining] = useState<number | null>(null);
  const [scheduleLive, setScheduleLive] = useState(false);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const tried = useRef(new Set<string>());
  const warmed = useRef(new Set<string>());
  const latest = useRef({ blocked, enabled });
  const retained = useRef<{ scene: string; caption: Caption } | null>(null);
  const parsed = useMemo(() => readResidentMeetingSchedule(schedule), [schedule]);

  useEffect(() => {
    const node = root.current;
    const map = node?.closest<HTMLElement>('.map-canvas');
    const viewport = map?.closest<HTMLElement>('.map-viewport');
    const stage = viewport?.closest<HTMLElement>('.map-stage');
    if (map && viewport && stage) setHosts({ map, viewport, stage });
    try { setEnabled(localStorage.getItem(preference) !== 'off'); } catch { /* Optional preference. */ }
  }, [root]);
  useLayoutEffect(() => { latest.current = { blocked, enabled }; }, [blocked, enabled]);
  useLayoutEffect(() => {
    if (!view.active) retained.current = null;
    else if (view.caption) retained.current = { scene: view.active, caption: view.caption };
  }, [view.active, view.caption]);

  const captureFocus = useCallback(() => {
    const element = document.activeElement;
    restoreFocus.current = element instanceof HTMLElement && element !== document.body ? element : null;
  }, []);
  const close = useCallback(() => {
    runtime.stop();
    const element = restoreFocus.current;
    requestAnimationFrame(() => {
      if (element?.isConnected && !element.hidden && !element.matches(':disabled')) element.focus({ preventScroll: true });
      else hosts?.viewport.focus({ preventScroll: true });
    });
  }, [runtime, hosts]);
  useEffect(() => {
    if (!view.active) return;
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector(gate + ',' + packGate)) {
        event.preventDefault(); close();
      }
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [view.active, close]);

  useEffect(() => {
    if (!parsed) { setScheduleLive(false); setRemaining(null); return; }
    const anchor = performance.now();
    const serverTime = () => parsed.serverNowMs + Math.max(0, performance.now() - anchor);
    let previous = parsed.serverNowMs;
    const onVisibility = () => { previous = serverTime(); };
    const tick = () => {
      const now = serverTime();
      const mounted = now < parsed.validUntilMs;
      setScheduleLive(mounted);
      const next = mounted ? parsed.slots.find(s => s.startsAtMs > now && !tried.current.has(s.id)) : null;
      setRemaining(old => {
        const value = next ? Math.ceil((next.startsAtMs - now) / 1000) * 1000 : null;
        return old === value ? old : value;
      });
      const slot = crossingResidentMeeting(parsed, previous, now, tried.current);
      previous = now;
      if (slot) tried.current.add(slot.id);
      if (!latest.current.enabled || !canStart(runtime, latest.current.blocked)) return;
      if (next && next.startsAtMs - now <= 8000 && !warmed.current.has(next.id)) {
        warmed.current.add(next.id);
        void audio.preloadResidentScene(next.sceneId).catch(() => false);
      }
      if (slot && runtime.play(slot.sceneId, { automatic: true })) setSource('server');
    };
    tick();
    const timer = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [parsed, runtime, audio]);

  const play = useCallback((id: ResidentId) => {
    if (!canStart(runtime, blocked)) return;
    captureFocus();
    if (runtime.play(id)) { setSource(null); setNotice(''); }
    else setNotice('Житель пока занят. Загляни чуть позже.');
  }, [runtime, blocked, captureFocus]);

  const localMeeting = () => {
    if (!preferredLocalScene || !canStart(runtime, blocked)) return;
    captureFocus();
    if (runtime.play(preferredLocalScene, { automatic: true })) {
      setSource('local'); setNotice('');
      onFocus(...meetingPoint, 3);
    } else setNotice('Площадь пока занята. Попробуй чуть позже.');
  };
  if (!hosts || !view.enabled) return null;
  const active = view.active;
  const onCard = view.caption ?? (active && retained.current?.scene === active ? retained.current.caption : null);
  const isMeeting = Boolean(active && isMeetingScene(active));
  const pending = active || blocked;
  return <>
    <AdaptiveResidentHotspots viewport={hosts.viewport} map={hosts.map} runtime={runtime} bounds={bounds} blocked={blocked} onPlay={play} />
    {createPortal(<div className="winter-friends-ui" hidden={blocked}>
      <details className="winter-friends-dock" data-testid="meeting-widget" data-live={String(isMeeting)} data-dialogue={String(Boolean(active))}
        data-meeting-source={isMeeting ? (source ?? 'local') : scheduleLive ? 'server' : 'unconfigured'}>
        <summary aria-label="Жители и встречи"><i aria-hidden="true" /><span>{isMeeting ? 'Встреча идёт' : 'Жители'}</span></summary>
        <div className="winter-friends-panel">
          <div className="winter-resident-kicker">Зимняя столица</div>
          <strong>Встречи жителей</strong>
          <p data-testid="meeting-countdown">{scheduleLive
            ? enabled ? (remaining === null ? 'Новые встречи пока не запланированы.' : <>Следующая через <b>{time(remaining)}</b></>)
              : 'Автоматические встречи выключены.'
            : 'Общее расписание пока не подключено. Доступен локальный показ сцены.'}</p>
          {isMeeting && <button type="button" onClick={() => onFocus(...meetingPoint, 3)}>Посмотреть встречу</button>}
          {scheduleLive && <button type="button" data-testid="meeting-toggle" aria-pressed={enabled} onClick={() => {
            const next = !enabled; setEnabled(next);
            try { localStorage.setItem(preference, next ? 'on' : 'off'); } catch { /* Optional. */ }
          }}>{enabled ? 'Выключить автовстречи' : 'Включить автовстречи'}</button>}
          {!scheduleLive && <button type="button" data-testid="meeting-local-preview" disabled={Boolean(pending)} onClick={localMeeting}>
            Локальный показ встречи
          </button>}
          <details className="winter-friends-album">
            <summary data-testid="resident-album">Альбом жителей</summary>
            {residents.map(r => <div key={r.id} className="winter-friends-album-row" style={{ '--resident-accent': r.accent } as CSSProperties}>
              <img src={port + 'previews/' + r.id + '.webp'} loading="lazy" decoding="async" alt="" />
              <div><strong>{r.name}</strong><small>{r.title}</small></div>
              <button type="button" disabled={Boolean(pending)} onClick={() => { const a = runtime.actors[r.id]; onFocus(a.u, a.v, 3); }}
                aria-label={'На карте: ' + r.name}>⌖</button>
              <button type="button" disabled={Boolean(pending)} onClick={() => {
                const a = runtime.actors[r.id]; onFocus(a.u, a.v, 3); play(r.id);
              }} aria-label={'Поговорить: ' + r.name}>•••</button>
            </div>)}
          </details>
        </div>
      </details>
      {!blocked && active && createPortal(<div className="winter-friends-ui"><DialogueCard cue={onCard} runtime={runtime} audio={audio} active={active}
        original={isMeeting} source={isMeeting ? (source ?? 'local') : null} onClose={close} onFocus={onFocus} /></div>, hosts.stage.closest('.app-shell') ?? document.body)}
      <span className="winter-resident-sr" role="status" aria-live="polite" aria-atomic="true">
        {onCard ? roleById[onCard.id].name + ': ' + onCard.text : notice}
      </span>
    </div>, hosts.stage)}
  </>;
}
