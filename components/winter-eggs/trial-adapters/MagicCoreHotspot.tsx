'use client';

import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { beginMagicCoreTrialAction, discoverWinterTrialAction, getMagicCoreChanceStatusAction } from '@/lib/actions/winter-trials';
import type { playMagicCoreTrialAction } from '@/lib/actions/winter-trials';
import { createMagicCoreState, advanceMagicCoreState, viewMagicCoreState, type MagicCoreAction, type MagicCoreView } from '@/lib/repo/trials/magic-core';
import { winterSecretHitPercent } from '../../winter-master/easter-eggs/concealment';
import config from '@/public/art/map/easter-eggs/config.json';
import { MasterOpeningReveal, type MasterOpeningAudioProps, type MasterCityCue } from '@/components/winter-scenes/MasterOpeningReveal';
import type { MagicCoreChances } from '@/lib/repo/trials/magic-core-chances';
import { MagicChanceMeter, type MagicChanceTransition } from './MagicChanceMeter';
import type { TrialAudioHost } from '@/components/winter-master/map-audio/CityAudioMixer';
import { MagicCoreAudio } from './magic-core-audio';
import hotspotStyles from './master-trial.module.css';
import styles from './magic-core-hotspot.module.css';

type ArenaProps = { view: MagicCoreView; now: () => number; onAct: (action: MagicCoreAction) => void; pending: boolean; muted?: boolean; reducedMotion?: boolean; practice?: boolean; exhausted?: boolean; restored?: boolean };
type Snapshot = Extract<Awaited<ReturnType<typeof beginMagicCoreTrialAction>>, { ok: true }>['data'];
type Mode = 'intro' | 'practice' | 'live';
const def = config.eggs.find(egg => egg.id === 'magic')!;
const monotonic = () => performance.now();
async function playMagicCore(attemptId: string, action?: MagicCoreAction): ReturnType<typeof playMagicCoreTrialAction> {
  const response = await fetch('/api/winter-trials/magic-core/play', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attemptId, action }),
  });
  if (!response.ok) throw new Error('Magic Core request failed');
  return response.json();
}

const duration = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s/3600), Math.floor(s/60)%60, s%60].map(n=>String(n).padStart(2,'0')).join(':');
};

type Props = MasterOpeningAudioProps & {
  discovered: boolean;
  onReward?: (text: string) => void;
  onRewardUnlocked?: () => void;
  onHover?: (hover: boolean) => void;
  onPresentation?: (open: boolean) => void;
  onDiscovered?: () => void;
  onCue?: (cue: MasterCityCue) => void;
  getAudioHost?: () => TrialAudioHost | null;
};

/** Server sample carries DB time at response. Prediction accounts for the
 * bounded arrival offset, never sends client timestamps or verdicts. */
export function MagicCoreHotspot({ discovered, muted = false, blocked = false, onReward, onRewardUnlocked, onHover, onPresentation, onDiscovered, onCue, audioOutput, onMasterScene, getAudioHost }: Props) {
  const router = useRouter();
  const origin = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const audio = useRef<MagicCoreAudio | null>(null);
  const practice = useRef<ReturnType<typeof createMagicCoreState> | null>(null);
  const localStart = useRef(0);
  const [discovery, setDiscovery] = useState(discovered);
  const [discovering, setDiscovering] = useState(false);
  const [opening, setOpening] = useState(false);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('intro');
  const [arena, setArena] = useState<ComponentType<ArenaProps> | null>(null);
  const [loadKey, reloadArena] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [view, setView] = useState<MagicCoreView | null>(null);
  const [special, setSpecial] = useState<{ phase: 'completed' } | { phase: 'cooldown'; availableAt: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [clock, pulseClock] = useState(0);
  const [chance, setChance] = useState<MagicCoreChances | null>(null);
  const [chanceChecking, setChanceChecking] = useState(false);
  const [chanceError, setChanceError] = useState(false);
  const [chanceTransition, setChanceTransition] = useState<MagicChanceTransition>(null);
  const [chanceRestored, setChanceRestored] = useState(false);
  const chanceRef = useRef<MagicCoreChances | null>(null);
  const chanceClock = useRef({server:0, received:0});
  const statusRequestId = useRef(0);
  const statusBusy = useRef(false);
  const statusTimer = useRef<number | null>(null);
  const chanceAnimTimer = useRef<number | null>(null);
  const ticket = useRef(0);
  const busy = useRef(false);
  const requestId = useRef(0);
  const requestTimer = useRef<number | null>(null);
  const attempt = useRef<string | null>(null);
  const clockSample = useRef({ server: 0, received: 0, roundtrip: 0, starting: false });
  const finalSeen = useRef(new Set<string>());
  const lastEventKey = useRef<string>('');
  const lastPulseSlot = useRef(-1);
  const lastStage = useRef<number | null>(null);
  const chanceNow = useCallback(() => chanceClock.current.server + Math.max(0, monotonic()-chanceClock.current.received), []);
  const stopChanceStatus = useCallback(() => {
    statusRequestId.current++;
    statusBusy.current=false;
    if(statusTimer.current!==null) clearTimeout(statusTimer.current);
    statusTimer.current=null;
    setChanceChecking(false);
  },[]);
  const applyChance = useCallback((data:MagicCoreChances) => {
    const prior=chanceRef.current;
    // Never let a delayed status read overwrite a newer authoritative action.
    if(prior&&data.serverTime<prior.serverTime)return;
    chanceClock.current={server:data.serverTime,received:monotonic()};
    if(prior && !data.completed && !prior.completed && prior.remaining!==data.remaining){
      if(chanceAnimTimer.current!==null)clearTimeout(chanceAnimTimer.current);
      if(data.remaining<prior.remaining){setChanceTransition({kind:'spend',from:prior.remaining,to:data.remaining});setChanceRestored(false);}
      else if(prior.remaining===0&&data.remaining===3){setChanceTransition({kind:'recover',from:0,to:3});setChanceRestored(true);}
      chanceAnimTimer.current=window.setTimeout(()=>{chanceAnimTimer.current=null;setChanceTransition(null);},1050);
    }
    chanceRef.current=data;setChance(data);setChanceError(false);
  },[]);
  const readChanceStatus=useCallback(async ():Promise<MagicCoreChances|null>=>{
    if(statusBusy.current)return null;
    const seq=++statusRequestId.current;
    const token=ticket.current;
    const isCurrent=()=>seq===statusRequestId.current&&token===ticket.current;
    statusBusy.current=true;setChanceChecking(true);setChanceError(false);
    try{
      const result=await Promise.race([
        getMagicCoreChanceStatusAction(),
        new Promise<never>((_,reject)=>{statusTimer.current=window.setTimeout(()=>reject(new Error('status_timeout')),7500);}),
      ]);
      if(!isCurrent())return null;
      if(!result.ok){setChanceError(true);return null;}
      applyChance(result.data);return result.data;
    }catch{if(isCurrent())setChanceError(true);return null;}
    finally{if(isCurrent()){if(statusTimer.current!==null)clearTimeout(statusTimer.current);statusTimer.current=null;statusBusy.current=false;setChanceChecking(false);}}
  },[applyChance]);

  const realNow = useCallback(() => {
    const sample = clockSample.current;
    return sample.server + Math.max(0, monotonic() - sample.received) + Math.min(sample.roundtrip / 2, 125);
  }, []);
  const aimNow = useCallback(() => mode === 'practice' ? monotonic() : realNow() + Math.min(clockSample.current.roundtrip / 2, 125), [mode, realNow]);
  const presenting = open || opening;
  useEffect(() => { if (presenting) { onPresentation?.(true); return () => onPresentation?.(false); } }, [presenting, onPresentation]);
  useEffect(() => { if (discovered) setDiscovery(true); }, [discovered]);
  useEffect(() => {
    if (!presenting || arena) return;
    let alive = true;
    setLoadError(false);
    // The map stays lightweight: load WebGL presenter only after discovery;
    // do not start a timed server attempt before the module is available.
    void import('./MagicCoreArena').then(module => { if (alive) setArena(() => module.MagicCoreArena); })
      .catch(() => { if (alive) setLoadError(true); });
    return () => { alive = false; };
  }, [presenting, arena, loadKey]);
  useEffect(() => {
    if (!open || !panel.current) return;
    const dialog = panel.current;
    dialog.showModal();
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(motion.matches);
    sync(); motion.addEventListener('change', sync);
    return () => { motion.removeEventListener('change', sync); if (dialog.open) dialog.close(); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const hidden = () => audio.current?.setHidden(document.hidden);
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); audio.current?.dispose(); audio.current = null; };
  }, [open]);
  useEffect(() => { audio.current?.setMuted(muted); }, [muted]);
  useEffect(() => () => { ticket.current++;statusRequestId.current++; if (requestTimer.current !== null) clearTimeout(requestTimer.current); if(statusTimer.current!==null)clearTimeout(statusTimer.current);if(chanceAnimTimer.current!==null)clearTimeout(chanceAnimTimer.current); audio.current?.dispose(); }, []);

  const close = useCallback(() => {
    ++ticket.current;stopChanceStatus();
    if(chanceAnimTimer.current!==null)clearTimeout(chanceAnimTimer.current);chanceAnimTimer.current=null;chanceRef.current=null;setChance(null);setChanceTransition(null);setChanceRestored(false);setChanceError(false);
    if (requestTimer.current !== null) clearTimeout(requestTimer.current); requestTimer.current = null;
    busy.current = false; attempt.current = null; practice.current = null;
    audio.current?.dispose(); audio.current = null;
    setPending(false); setOpening(false); setOpen(false); setMode('intro'); setView(null); setSpecial(null); setNotice(''); setLeaving(false);
    requestAnimationFrame(() => origin.current?.focus({ preventScroll: true }));
  }, [stopChanceStatus]);
  const requestClose = () => {
    if (mode === 'live' && (pending || view?.phase === 'core' || view?.phase === 'countdown')) setLeaving(true);
    else close();
  };
  const activate = async () => {
    if (blocked || discovering || presenting) return;
    setNotice('');
    if (!discovery) {
      setDiscovering(true);
      const token = ++ticket.current;
      try {
        const result = await discoverWinterTrialAction({ trialId: 'magic' });
        if (token !== ticket.current) return;
        if (!result.ok) { setNotice(result.message || 'Не удалось открыть находку. Попробуй ещё раз.'); return; }
        setDiscovery(true); onDiscovered?.();
      } catch { if (token === ticket.current) setNotice('Нет связи. Попробуй открыть находку ещё раз.'); }
      finally { if (token === ticket.current) setDiscovering(false); }
      if (token !== ticket.current) return;
    }
    setOpening(true);
  };
  const initSound = () => {
    audio.current?.dispose();
    audio.current = new MagicCoreAudio(getAudioHost);
    audio.current.setMuted(muted); audio.current.setHidden(document.hidden);
    void audio.current.start().catch(() => false);
    lastEventKey.current = ''; lastPulseSlot.current = -1; lastStage.current = null;
  };

  const apply = useCallback((data: Snapshot, sentAt: number, starting: boolean) => {
    const received = monotonic();
    const old = clockSample.current;
    const processing = 'processingMs' in data && typeof data.processingMs === 'number' && Number.isFinite(data.processingMs) ? Math.max(0, data.processingMs) : 0;
    const measured = Math.max(0, Math.min(500, received - sentAt - processing));
    // The start action and the play route have different middleware and
    // serialization costs. Never carry the start delay into the hit window.
    const same = 'attemptId' in data && data.attemptId === attempt.current && starting === old.starting;
    clockSample.current = { server: data.serverTime, received, roundtrip: same ? old.roundtrip * .6 + measured * .4 : measured, starting };
    if ('attemptId' in data) attempt.current = data.attemptId;
    if ('chances' in data) { stopChanceStatus(); applyChance(data.chances); }
    if (data.trial.phase === 'cooldown' || data.trial.phase === 'completed') {
      setView(null); setSpecial(data.trial); return;
    }
    setSpecial(null); setView(data.trial);
    if (data.trial.phase === 'done' && data.trial.result.won && 'attemptId' in data && !finalSeen.current.has(data.attemptId)) {
      finalSeen.current.add(data.attemptId);
      if ('secretHunterRewardUnlocked' in data && data.secretHunterRewardUnlocked) onRewardUnlocked?.();
      onReward?.('Магическое ядро: испытание пройдено.');
      router.refresh();
    }
  }, [onReward, onRewardUnlocked, router, applyChance, stopChanceStatus]);

  const run = useCallback(async (starting: boolean, action?: MagicCoreAction) => {
    const attemptId = attempt.current;
    if (busy.current || (!starting && !attemptId)) return;
    const token = ticket.current;
    const sentAt = monotonic();
    const seq = ++requestId.current;
    const isCurrent = () => token === ticket.current && seq === requestId.current;
    busy.current = true; setPending(true); setNotice('');
    // A lost response must not leave the UI blocked forever. The server may
    // still commit; recovery re-reads the same attempt, never replays input.
    requestTimer.current = window.setTimeout(() => {
      if (!isCurrent()) return;
      ++requestId.current; requestTimer.current = null; busy.current = false;
      setPending(false); setNotice('Сервер долго не отвечает. Проверь сохранённую попытку.');
    }, 7500);
    try {
      const result = !starting && attemptId
        ? await playMagicCore(attemptId, action)
        : await beginMagicCoreTrialAction();
      if (!isCurrent()) return;
      if (!result.ok) { setNotice(result.message || 'Сервер не подтвердил запрос. Проверь попытку.'); return; }
      apply(result.data, sentAt, starting);
    } catch { if (isCurrent()) setNotice('Связь прервалась. Проверь попытку: ввод не будет отправлен повторно.'); }
    finally { if (isCurrent()) { if (requestTimer.current !== null) clearTimeout(requestTimer.current); requestTimer.current = null; busy.current = false; setPending(false); } }
  }, [apply]);

  const start = () => {
    if (!arena || busy.current || statusBusy.current || chanceError || !chanceRef.current || chanceRef.current.completed || chanceRef.current.remaining<=0) return;
    const status=chanceRef.current;
    if(status.active&&!status.activeAttemptId){void readChanceStatus();return;}
    stopChanceStatus();setChanceRestored(false);initSound(); setMode('live'); setView(null); setSpecial(null);
    // Resume exactly the server-owned id. If it expires between status and play,
    // the same attempt returns its terminal result instead of starting another.
    attempt.current=status.active?status.activeAttemptId:null;
    void run(!attempt.current);
  };
  const train = () => {
    if (!arena || busy.current) return;
    stopChanceStatus();initSound(); practice.current = createMagicCoreState(`practice-${Date.now()}`); localStart.current = monotonic() + 3000;
    setSpecial(null); setNotice(''); setMode('practice');
    setView(viewMagicCoreState(practice.current, localStart.current, monotonic()));
  };
  const intro = () => {
    if (busy.current) return;
    ticket.current++;stopChanceStatus();practice.current = null; attempt.current = null;
    audio.current?.dispose(); audio.current = null;
    setMode('intro'); setView(null); setSpecial(null); setNotice(''); setLeaving(false);
  };
  const act = useCallback((action: MagicCoreAction) => {
    if (leaving || document.hidden) return;
    if (mode === 'practice' && practice.current) {
      const at = monotonic(); advanceMagicCoreState(practice.current, at - localStart.current, action);
      setView(viewMagicCoreState(practice.current, localStart.current, at));
      return;
    }
    if (mode === 'live' && !notice) void run(false, action);
  }, [leaving, mode, notice, run]);

  useEffect(() => {
    if (!open || mode !== 'practice') return;
    const interval = window.setInterval(() => {
      if (!practice.current || document.hidden) return;
      const at = monotonic();
      if (advanceMagicCoreState(practice.current, at - localStart.current) || view?.phase === 'countdown')
        setView(viewMagicCoreState(practice.current, localStart.current, at));
    }, 60);
    return () => clearInterval(interval);
  }, [open, mode, view?.phase]);

  useEffect(() => {
    if (!open || mode !== 'live' || !view || view.phase === 'done' || notice || pending) return;
    const boundary = view.phase === 'countdown' ? view.playAt : view.slotResolved ? view.slotEndAt : view.hitAt + view.toleranceMs;
    const refresh = () => { if (!document.hidden) void run(false); };
    const timeout = window.setTimeout(refresh, Math.max(40, boundary - realNow() + 45));
    const visibility = () => { if (!document.hidden) void run(false); };
    document.addEventListener('visibilitychange', visibility);
    return () => { window.clearTimeout(timeout); document.removeEventListener('visibilitychange', visibility); };
  }, [open, mode, view, notice, pending, run, realNow]);
  // Intro/reopen and restored connection only read the chance status; they
  // never create a new paid attempt. Start remains an explicit player action.
  useEffect(()=>{
    if(!open||mode!=='intro')return;
    void readChanceStatus();
  },[open,mode,readChanceStatus]);
  useEffect(()=>{
    if(!open||mode==='practice'||(mode==='live'&&view&&view.phase!=='done'))return;
    const refresh=()=>{if(!document.hidden&&!busy.current&&!(mode==='live'&&!view&&!special&&!notice))void readChanceStatus();};
    document.addEventListener('visibilitychange',refresh);window.addEventListener('online',refresh);
    return()=>{document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh);};
  },[open,mode,view?.phase,special,notice,readChanceStatus]);
  useEffect(()=>{
    if(!open||!chance||chance.completed||chance.remaining!==0||chance.availableAt===null)return;
    let lastCheck=-Infinity;
    const tick=()=>{
      pulseClock(n=>n+1);
      if(!document.hidden&&chanceNow()>=chance.availableAt!&&!statusBusy.current&&monotonic()-lastCheck>=4000){lastCheck=monotonic();void readChanceStatus();}
    };
    tick();const t=window.setInterval(tick,250);return()=>window.clearInterval(t);
  },[open,chance?.remaining,chance?.availableAt,chance?.completed,chanceNow,readChanceStatus]);
  const recover = useCallback(async ()=>{
    if(busy.current)return;
    if(attempt.current){void run(false);return;}
    // A lost begin response may have already created or even expired a
    // session. Confirm status before resuming; never launch a fresh attempt
    // automatically when no active session remains.
    const status=await readChanceStatus();
    if(!status)return;
    if(status.active&&!status.completed&&status.activeAttemptId){attempt.current=status.activeAttemptId;void run(false);return;}
    if(status.active){setNotice('Не удалось получить активную попытку. Проверь состояние ещё раз.');return;}
    setMode('intro');setView(null);setSpecial(null);setNotice('');audio.current?.dispose();audio.current=null;
  },[readChanceStatus,run]);
  useEffect(()=>{
    if(!open||mode!=='live'||special||view?.phase==='done')return;
    const online=()=>{if(!document.hidden&&!busy.current){if(attempt.current)void run(false);else if(notice)void recover();}};
    window.addEventListener('online',online);return()=>window.removeEventListener('online',online);
  },[open,mode,special,view?.phase,notice,recover,run]);

  useEffect(() => {
    if (!view) return;
    if (view.phase === 'core') {
      audio.current?.setPhase(view.stage);
      if (lastStage.current !== view.stage) {
        lastStage.current = view.stage;
        if (view.stage === 2) audio.current?.cue('glitch');
      }
      if (view.kind === 'parry' && !view.slotResolved && lastPulseSlot.current !== view.slot) {
        lastPulseSlot.current = view.slot;
        audio.current?.cue('pulse');
      }
      if (view.slotResolved) {
        const key = `${view.slot}:${view.lastEvent}`;
        if (key !== lastEventKey.current) {
          lastEventKey.current = key;
          const kind = view.lastEvent;
          if (kind === 'miss' || kind === 'fake' || kind === 'wrong') audio.current?.cue('error');
          else if (kind === 'hit' || kind === 'perfect' || kind === 'parry' || kind === 'overdrive') audio.current?.cue(kind);
        }
      }
    } else if (view.phase === 'done') {
      const key = `done:${JSON.stringify(view.result)}`;
      if (lastEventKey.current !== key) { lastEventKey.current = key; audio.current?.cue(view.result.won ? (view.result.perfect ? 'perfect-win' : 'win') : (chanceRef.current?.remaining===0&&!chanceRef.current.completed?'cooldown-lose':'lose')); }
    }
  }, [view]);

  const Arena = arena;
  void clock;
  const completed=!!chance?.completed;
  const exhausted=!!chance&&!completed&&chance.remaining===0;
  const canStart=!!Arena&&!!chance&&!completed&&chance.remaining>0&&!pending&&!chanceChecking&&!chanceError;
  const remainingMs=exhausted&&chance.availableAt!==null?Math.max(0,chance.availableAt-chanceNow()):0;
  const quote='Кубыч: «Ну всё, кубокрут, ядро выдохлось. Дай ему четыре часа, а потом попробуй снова».';
  const cooldownPanel=exhausted?<div className={styles.chanceExhausted}><div><small>ВОССТАНОВЛЕНИЕ ЯДРА</small><strong data-testid="magic-cooldown" role="timer" aria-live="off">{duration(remainingMs)}</strong></div><p>{remainingMs>0?quote:chanceChecking?'Сверяем восстановление с сервером…':chanceError?'Не удалось подтвердить восстановление. Проверь связь и повтори.':'Ожидаем подтверждения сервера.'}</p>{chanceError&&<button type="button" className={styles.chanceStatusButton} data-testid="magic-status-recheck" onClick={()=>void readChanceStatus()}>Проверить состояние</button>}</div>:null;
  const restoredNote=chanceRestored&&!exhausted&&!completed?<p className={styles.chanceExhausted} data-testid="magic-chance-restored"><strong className={styles.chanceRecovered}>Ядро восстановлено · доступны три шанса</strong></p>:null;
  const meter=(compact=false)=><MagicChanceMeter chance={chance} transition={chanceTransition} compact={compact} loading={chanceChecking} error={chanceError}/>;
  return <>
    <button ref={origin} type="button" className={hotspotStyles.hotspot} data-map-hotspot="magic" data-secret-trigger={discovery ? 'magic' : undefined}
      style={{ ...winterSecretHitPercent('magic'), width: `${def.hit * 10}%`, height: `${def.hit * 20}%` }}
      aria-label={discovery ? 'Магическое ядро' : 'Секрет города'} aria-haspopup="dialog" disabled={discovering}
      onPointerEnter={() => onHover?.(true)} onPointerLeave={() => onHover?.(false)} onFocus={() => onHover?.(true)} onBlur={() => onHover?.(false)}
      onClick={() => void activate()} />
    {!presenting && notice && <span className={styles.discoveryNotice} role="alert">{notice}</span>}
    {opening && <MasterOpeningReveal id="magic" origin={origin} muted={muted} audioOutput={audioOutput} onMasterScene={onMasterScene}
      onCue={onCue} onClose={close} onPlay={() => { setOpening(false); setOpen(true); }} />}
    {open && createPortal(<dialog ref={panel} className={styles.dialog} data-testid="trial-overlay" data-trial-id="magic" data-phase={mode === 'intro' ? 'ready' : view?.phase ?? 'loading'}
      aria-label="Магическое ядро — Пробуждение хаоса" onCancel={event => { event.preventDefault(); requestClose(); }}>
      <header className={styles.header} data-compact={mode !== 'intro'}><div><span>ЗИМНЯЯ СТОЛИЦА / ИСПЫТАНИЕ 06</span>{mode === 'intro' && <strong>Магическое ядро</strong>}</div>
        {mode==='live'&&!special&&meter(true)}
        <button type="button" className={styles.close} aria-label="Закрыть" onClick={requestClose}>×</button></header>
      {mode === 'intro' ? <section className={styles.intro}>
        <div className={styles.poster}><div>СЕРДЦЕ ГОРОДА<small>ПРОБУЖДЕНИЕ ХАОСА</small></div></div>
        <div className={styles.copy}><p className={styles.kicker}>ЧЕТЫРЕ ФАЗЫ · БОЙ НА РЕАКЦИЮ</p><h2>Пробуждение хаоса</h2>
          <p>Ядро вышло из-под контроля. Поймай световой указатель в настоящей зоне, отражай импульсы и удержи три точных попадания в финале.</p>
          <ol className={styles.steps}><li>Пробуждение <span>5 попаданий</span></li><li>Искажение <span>ложные зоны</span></li><li>Перегрузка <span>парирование</span></li><li>Последний шанс <span>3 подряд</span></li></ol>
          <div className={styles.facts}><span>60–90 сек</span><span>3 ошибки в бою</span><span>4-я — поражение</span></div>
          {meter()}{cooldownPanel}{restoredNote}
          {chanceError&&!exhausted&&<div><p className={styles.chanceStatusNotice}>Не удалось проверить шансы. Состояние уточняется только на сервере.</p><button className={styles.chanceStatusButton} data-testid="magic-status-recheck" onClick={()=>void readChanceStatus()}>Повторить проверку</button></div>}
          <p className={styles.kubych}>Кубыч: «Кубокрут, здесь одной удачи мало. Держи ритм!»</p>
          {loadError ? <><p role="alert">Не удалось загрузить оформление.</p><button className={styles.primary} onClick={() => reloadArena(n => n + 1)}>Повторить загрузку</button></> : <div className={styles.actions}>
            <button type="button" data-t2="confirm" className={styles.primary} disabled={!canStart} onClick={start}>{completed?'Испытание уже пройдено':exhausted?'Ядро восстанавливается':!chance?'Проверяем шансы…':!Arena?'Готовим ядро…':chance.active?'Продолжить испытание':'Начать испытание'}</button>
            <button type="button" data-t2="tutorial" className={styles.secondary} disabled={!Arena} onClick={train}>Тренировка</button>
          </div>}<small>Тренировка не тратит попытку и не выдаёт награды.</small>
        </div></section> : special ? <section className={styles.message}>
          <h2>{special.phase === 'completed'||completed?'Испытание уже пройдено':exhausted?'Ядро исчерпано':'Ядро восстановлено'}</h2>
          {meter()}{special.phase === 'completed'||completed?<p>Твоя победа и все полученные награды сохранены. Новое прохождение не требуется.</p>:<>{cooldownPanel}{restoredNote}</>}
          <div className={styles.actions}>{!completed&&canStart&&<button type="button" data-testid="magic-retry" className={styles.primary} onClick={start}>Попробовать снова</button>}<button type="button" className={styles.secondary} onClick={intro}>К испытанию</button><button type="button" className={styles.secondary} onClick={close}>К карте</button></div>
        </section> : Arena && view ? <div className={styles.arena}>
          <Arena view={view} now={aimNow} onAct={act} pending={pending || !!notice || leaving} reducedMotion={reduced} muted={muted} practice={mode === 'practice'} exhausted={mode==='live'&&exhausted} restored={mode==='live'&&chanceRestored&&!completed} />
          {view.phase==='done'&&<div className={styles.terminalActions}><div className={styles.chanceTerminal}>{mode==='live'&&!view.result.won&&<>{cooldownPanel}{restoredNote}{chanceError&&!exhausted&&<button type="button" data-testid="magic-status-recheck" className={styles.chanceStatusButton} onClick={()=>void readChanceStatus()}>Проверить состояние</button>}{completed?<p>Испытание уже пройдено. Победа сохранена.</p>:!exhausted&&<button type="button" data-testid="magic-retry" className={styles.primary} disabled={!canStart} onClick={start}>Попробовать снова</button>}</>}<button type="button" className={mode==='live'&&!view.result.won?styles.secondary:styles.primary} onClick={mode==='practice'?intro:close}>{mode==='practice'?'К испытанию':'Вернуться на карту'}</button></div></div>}
        </div> : <div className={styles.message}><h2>{notice ? 'Нужна сверка' : 'Соединяемся с ядром'}</h2><p>Проверяем состояние попытки…</p></div>}
      {notice && <section className={styles.error} role="alert"><span>{notice}</span>{mode === 'live' && <button type="button" disabled={pending||chanceChecking} className={styles.secondary} onClick={() => void recover()}>{chanceChecking?'Сверяем шансы…':'Проверить попытку'}</button>}</section>}
      {leaving && <section className={styles.confirm} role="alertdialog" aria-modal="true" aria-label="Вернуться на карту"><h2>Покинуть испытание?</h2><p>В боевой попытке время продолжит идти. При повторном входе состояние будет получено с сервера.</p><div className={styles.actions}><button type="button" className={styles.primary} onClick={() => setLeaving(false)}>Продолжить</button><button type="button" className={styles.secondary} onClick={close}>К карте</button></div></section>}
      {mode === 'practice' && view?.phase !== 'done' && <footer className={styles.footer}><span>Тренировка · награды не начисляются</span><button type="button" className={styles.secondary} onClick={intro}>К испытанию</button></footer>}
    </dialog>, document.body)}
  </>;
}
