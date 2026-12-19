'use client';

import type { CSSProperties } from 'react';
import type { TrialAudioHost } from '@/components/winter-master/map-audio/CityAudioMixer';
import { masterShell, masterShellBox, masterSheet } from './master-shell';
import { MasterNightMark, MasterTrialEntry, MasterTrialIcon, masterTrialEntryArt, type MasterTrialEntryArt } from './MasterTrialEntry';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  beginFanTrialAction, beginGiftTrialAction, beginManholeUltraTrialAction, beginPassengerTrialAction,
  playFanTrialAction, playGiftTrialAction, playManholeUltraTrialAction, playPassengerTrialAction,
} from '@/lib/actions/winter-trials';
import styles from './master-trial.module.css';
import terminalStyles from './trial-terminal.module.css';
import { useTrialCooldown } from '@/components/winter-scenes/TrialCooldown';
import { nextMasterWarning, isLowTime, isModulePlayClock, type WarningHistory } from './master-timer-warning';

import {
  MasterModuleInput, interpolatedServerTime, localTrialTime, outcomeOfModuleInput,
  type ModuleAction, type ModuleId, type ModuleScope,
} from './master-module-input';

type TrialId = ModuleId;
type MasterAudio = { open: (id: TrialId, options?: { deferUnlock: boolean }) => void; playVoice: (url: string, options?: { terminal?: boolean; opening?: boolean }) => Promise<boolean>; warmWarehouseIntro: () => void; setArrangement: (stage: number) => boolean; refreshMusicGate: () => void; setMute: (muted: boolean) => void; setSuspended: (hidden: boolean) => void; setPhase: (phase: string) => void; ready: () => Promise<boolean>; sound: (kind: string, value?: number) => boolean; dispose: () => Promise<void>; };
type MasterApi = { reduced: boolean; send: (action: ModuleAction) => boolean | void; pending?: () => readonly ModuleAction[]; projectFootball?: () => { pairs: string[]; order: string[] } | undefined; sound: MasterAudio['sound']; now: () => number; timer?: (deadline: number, label: string) => void; done?: () => void; preflight?: boolean; record?: (...args: any[]) => void; playVoice?: MasterAudio["playVoice"]; arrange?: MasterAudio["setArrangement"]; isMuted?: () => boolean; freshShift?: () => boolean; };
type MasterGame = { assets?: readonly string[]; start?: (...args: any[]) => any; view: (host: HTMLElement, state: unknown, api: MasterApi) => void; animate?: (host: HTMLElement, state: unknown, now: number, api: MasterApi) => void; tutorial?: (host: HTMLElement, api: MasterApi) => (() => void) | void; dispose?: (host: HTMLElement) => void; suspend?: (host: HTMLElement) => void; review?: (...args: any[]) => unknown; present?: (state: any) => boolean; resultReaction?: (result: { won: boolean }, api: Pick<MasterApi, "isMuted" | "playVoice">, host: HTMLElement) => (() => void) | void; };
type Snapshot = { attemptId?: string; serverTime: number; secretHunterRewardUnlocked?: boolean; secretHunterProgress?: number; cooldownAvailableAt?: number; lastReview?: unknown; trial: any };

const META: Record<TrialId, { title: string; styles: string; module: string; countdownLabel: string; clockLabel: string }> = {
  gift: { title: 'Захват подарков', styles: '/trials/games/puzzles.css', module: '/trials/chaos/claw.js', countdownLabel: 'До старта', clockLabel: 'Время' },
  fan: { title: 'Футбольный гений', styles: '/trials/games/football-v67.css', module: '/trials/games/fan.js', countdownLabel: 'До свистка', clockLabel: 'До свистка' },
  passenger: { title: 'Помоги водителю на Wildberries', styles: '/trials/games/puzzles.css', module: '/trials/chaos/warehouse.js', countdownLabel: 'До старта', clockLabel: 'Время' },
  manholeUltra: { title: 'Подземный ультрас', styles: '/trials/games/football-v67.css', module: '/trials/games/manholeUltra.js', countdownLabel: 'До старта', clockLabel: 'На ответ' },
};

const nowPerf = () => performance.now();
type Sample = { data: Snapshot; received: number; clockAtReceipt: number; elapsedAtReceipt?: number };
function serverNow(sample: Sample) { return interpolatedServerTime(sample.clockAtReceipt, sample.received, nowPerf()); }
function elapsedNow(sample: Sample) { return localTrialTime(sample.elapsedAtReceipt, sample.received, nowPerf()); }
function scopeOf(sample: Sample | null): ModuleScope | null {
  const trial = sample?.data.trial;
  if (!sample?.data.attemptId || !trial) return null;
  return { attempt: sample.data.attemptId, phase: trial.phase, deadline: trial.deadlineAt, state: trial.state };
}

function noticeForInput(reason: string) {
  if (reason === 'changed-selection') return 'Выбор изменился в другой вкладке. Проверь его перед подтверждением.';
  if (reason === 'item-unavailable') return 'Товара больше нет на ленте.';
  if (reason === 'order-closed') return 'Этот заказ уже закрыт.';
  if (reason === 'order-incomplete') return 'Сначала собери заказ.';
  if (reason === 'deadline') return 'Действие не засчитано: время вышло.';
  return 'Игровой этап закончился. Отложенное действие не отправлено.';
}

function traceTrialInput(trial: ModuleId, scope: ModuleScope | null, kind: string, stage: string, seq?: number, reason?: string) {
  if (document.documentElement.dataset.frTrialTrace !== '1') return;
  window.dispatchEvent(new CustomEvent('fr-trial-input', {
    detail: { trial, attemptId: scope?.attempt, phase: scope?.phase,
      round: scope?.state?.index, kind, stage, seq, reason },
  }));
}
const fmt = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)} ч ${Math.floor((s % 3600) / 60)} мин` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function finalFootballScore(score: unknown, review: any) {
  const parsed = typeof score === 'string' ? /^(\d+)\s*\/\s*(\d+)$/.exec(score) : null;
  if (!parsed) return null;
  const correct = Number(parsed[1]), total = Number(parsed[2]);
  if (total < 1 || total > 12 || correct < 0 || correct > total) return null;
  const facts = review?.football;
  const matches = facts?.total === total && facts?.correct === correct;
  const answered = matches && Number.isInteger(facts.answered) && facts.answered >= correct && facts.answered <= total ? facts.answered : null;
  const required = matches && Number.isInteger(facts.required) && facts.required > 0 && facts.required <= total ? facts.required : null;
  return { correct, total, answered, required };
}

async function begin(id: TrialId) {
  return id === 'gift' ? beginGiftTrialAction() : id === 'fan' ? beginFanTrialAction() : id === 'passenger' ? beginPassengerTrialAction() : beginManholeUltraTrialAction();
}
async function play(id: TrialId, attemptId: string, action?: any) {
  return id === 'gift' ? playGiftTrialAction({ attemptId, action }) : id === 'fan' ? playFanTrialAction({ attemptId, action }) : id === 'passenger' ? playPassengerTrialAction({ attemptId, action }) : playManholeUltraTrialAction({ attemptId, action });
}

function moduleUrl(path: string) { return path; }

export function MasterModuleTrial({ id, open, muted = false, onClose, onReward, onRewardUnlocked, getWarehouseAudioHost }: {
  id: TrialId; open: boolean; muted?: boolean; getWarehouseAudioHost?: () => TrialAudioHost | null; onClose: () => void; onReward?: (text: string) => void; onRewardUnlocked?: () => void;
}) {
  const descriptor = META[id];
  const [mode, setMode] = useState<'intro' | 'practice' | 'live' | 'review'>('intro');
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shellReady, setShellReady] = useState(false);
  const [ready, setReady] = useState(false);
  const [sample, setSample] = useState<Sample | null>(null);
  const sampleRef = useRef<Sample | null>(null);
  const warehouseFreshAttempt = useRef<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inputRevision, bumpInputRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [clock, setClock] = useState(0);
  const [countLabel, setCountLabel] = useState('');
  const [displayAt, setDisplayAt] = useState<number>();
  const [entryArt, setEntryArt] = useState<MasterTrialEntryArt | null>(null);
  const game = useRef<MasterGame | null>(null);
  const audio = useRef<MasterAudio | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const reviewRoot = useRef<HTMLDivElement>(null);
  const reactionRoot = useRef<HTMLDivElement>(null);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const reactedAttempt = useRef<string | null>(null);
  const commands = useMemo(() => new MasterModuleInput(id), [id]);

  const request = useRef(0);
  const inflight = useRef(false);
  const reconciling = useRef(false);
  const warningHistory = useRef<WarningHistory>({ seen: new Set<string>() });
  const countTick = useRef(0);
  const lastResult = useRef<string | null>(null);
  const router = useRouter();
  const cooldown = useTrialCooldown(id as any, open && mode === 'intro');
  const mutedRef = useRef(muted); mutedRef.current = muted;
  const retainBody = useCallback((node: HTMLDivElement | null) => {
    if (node === null && bodyRef.current) {
      game.current?.suspend?.(bodyRef.current);
      game.current?.dispose?.(bodyRef.current);
    }
    bodyRef.current = node;
  }, []);

  useEffect(() => { if (!open) { request.current++; inflight.current = false; reconciling.current = false; commands.reset(); sampleRef.current = null; reactedAttempt.current = null; setMode('intro'); setReady(false); setSample(null); setError(null); setNotice(null); setBusy(false); setDisplayAt(undefined); warningHistory.current = { seen: new Set<string>() }; lastResult.current = null; } }, [open, commands]);

  useEffect(() => {
    const current = panel.current;
    if (!open || !current) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(motion.matches);
    sync(); motion.addEventListener('change', sync);
    current.showModal();
    return () => { motion.removeEventListener('change', sync); if (current.open) current.close(); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let releaseMusic: (() => void) | undefined;
    setError(null); setReady(false);
    const css = masterShell().then(() => { if (active) setShellReady(true); return masterSheet('fr-server-trial-game-' + id, descriptor.styles); });
    const host = bodyRef.current;
    const audioUrl = moduleUrl('/trials/audio.js');
    const load = Promise.all([
      import(/* webpackIgnore: true */ moduleUrl(descriptor.module)) as Promise<{ default: MasterGame }>,
      import(/* webpackIgnore: true */ audioUrl) as Promise<{ createTrialAudio: (options?: { host: TrialAudioHost }) => MasterAudio }>,
      css, masterTrialEntryArt(id as any),
    ]).then(async ([module, sound, , art]) => {
      await Promise.all((module.default.assets ?? []).map(async (url) => { const image = new Image(); image.src = url; await image.decode().catch(() => undefined); }));
      return [module, sound, art] as const;
    });
    let loadTimer = 0;
    const timeout = new Promise<never>((_, reject) => { loadTimer = window.setTimeout(() => reject(new Error('timeout')), 12_000); });
    void Promise.race([load, timeout]).then(([module, sound, art]) => {
      if (!active) return;
      game.current = module.default;
      const cityAudio = id === 'passenger' ? getWarehouseAudioHost?.() : null;
      const engine = sound.createTrialAudio(cityAudio ? { host: cityAudio } : undefined);
      audio.current = engine;
      releaseMusic = cityAudio?.subscribeMusicEnabled(() => engine.refreshMusicGate());
      audio.current.setMute(mutedRef.current);
      audio.current.setSuspended(document.hidden);
      audio.current.open(id, { deferUnlock: id === 'passenger' });
      setEntryArt(art);
      setReady(true);
    }).catch(() => { if (active) setError('Не удалось загрузить испытание.'); }).finally(() => window.clearTimeout(loadTimer));
    const visibility = () => {
      audio.current?.setSuspended(document.hidden);
      if (!document.hidden) return;
      if (bodyRef.current) game.current?.suspend?.(bodyRef.current);
      const unsent = commands.discardWaiting();
      for (const item of unsent) traceTrialInput(id, item.scope, item.action.type, 'discard', item.id, 'tab-hidden');
      if (unsent.length) {
        setNotice('Игра была свёрнута. Неотправленные действия отменены.');
        bumpInputRevision((n) => n + 1);
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      active = false; warehouseFreshAttempt.current = null; request.current++; inflight.current = false; reconciling.current = false; commands.reset();
      window.clearTimeout(loadTimer); releaseMusic?.();
      if (host) { game.current?.suspend?.(host); game.current?.dispose?.(host); }
      document.removeEventListener('visibilitychange', visibility);
      void audio.current?.dispose(); audio.current = null; game.current = null;
    };
  }, [open, id, descriptor.styles, descriptor.module, getWarehouseAudioHost, retryKey, commands]);

  useEffect(() => { audio.current?.setMute(muted); }, [muted]);

  const updateSample = useCallback((data: Snapshot) => {
    // A held response must not move the admission/scheduling clock back
    // and make an already elapsed deadline appear open again.
    const received = nowPerf();
    const previous = sampleRef.current;
    const sameAttempt = previous && data.attemptId === previous.data.attemptId ? previous : null;
    const clockAtReceipt = sameAttempt
      ? Math.max(data.serverTime, interpolatedServerTime(sameAttempt.clockAtReceipt, sameAttempt.received, received))
      : data.serverTime;
    const suppliedTime = typeof data.trial?.time === 'number' && Number.isFinite(data.trial.time) ? data.trial.time : undefined;
    const elapsedAtReceipt = suppliedTime !== undefined && sameAttempt?.elapsedAtReceipt !== undefined
      ? Math.max(suppliedTime, localTrialTime(sameAttempt.elapsedAtReceipt, sameAttempt.received, received))
      : suppliedTime;
    const next = { data, received, clockAtReceipt, elapsedAtReceipt };
    sampleRef.current = next;
    setSample(next);
    setClock(clockAtReceipt);
  }, []);

  const transact = useCallback(async function transact(starting: boolean, readIfIdle: boolean) {
    if (inflight.current || document.hidden) return;
    if (!starting && !sampleRef.current?.data.attemptId) return;
    let scope = scopeOf(sampleRef.current);
    const attemptId = scope?.attempt;
    let message = starting ? null : commands.take(scope, sampleRef.current ? serverNow(sampleRef.current) : 0);
    while (message && 'dropped' in message) {
      traceTrialInput(id, message.dropped.scope, message.dropped.action.type, 'discard', message.dropped.id, message.reason);
      if (message.reason !== 'already-applied') setNotice(noticeForInput(message.reason));
      bumpInputRevision((n) => n + 1);
      message = commands.take(scope, sampleRef.current ? serverNow(sampleRef.current) : 0);
    }
    const intent = message && 'intent' in message ? message.intent : undefined;
    if (!starting && !intent && !readIfIdle) return;
    if (!starting && !attemptId) return;

    const ticket = request.current;
    const kind = intent?.action.type ?? (starting ? 'start' : 'poll');
    inflight.current = true;
    if (starting) {
      setBusy(true); setError(null); setNotice(null); setDisplayAt(undefined);
      void audio.current?.ready().catch(() => false);
      if (id === 'passenger') audio.current?.warmWarehouseIntro();
      audio.current?.setPhase('countdown'); setMode('live');
    }
    traceTrialInput(id, scope, kind, 'send', intent?.id);
    try {
      const result = starting ? await begin(id) : await play(id, attemptId!, intent?.action);
      if (ticket !== request.current) return;
      traceTrialInput(id, scope, kind, 'response', intent?.id, result.ok ? undefined : 'server-rejected');
      if (!result.ok) throw Error('unavailable');
      if (intent) commands.settle(intent.id);
      if (id === 'passenger' && starting) {
        const first = result.data as Snapshot;
        warehouseFreshAttempt.current = first.trial?.phase === 'countdown' ? first.attemptId ?? null : null;
      }
      updateSample(result.data as Snapshot);
      const nextScope = scopeOf(sampleRef.current);
      const outcome = intent ? outcomeOfModuleInput(intent, scope, nextScope) : undefined;
      if (outcome === 'deadline' || outcome === 'phase-changed' || outcome === 'attempt-changed') setNotice(noticeForInput(outcome));
      else if (outcome === 'not-applied') setNotice('Действие не применилось. Показано текущее состояние испытания.');
      traceTrialInput(id, nextScope, kind, 'commit', intent?.id, outcome);
      scope = nextScope;
      setError(null);
    } catch {
      if (ticket !== request.current) return;
      traceTrialInput(id, scope, kind, 'failure', intent?.id, 'cannot-confirm');
      function reportDiscard(issue: string) {
        for (const item of commands.reset()) traceTrialInput(id, item.scope, item.action.type, 'discard', item.id,
          item.id === intent?.id ? 'outcome-unknown' : issue);
        bumpInputRevision((n) => n + 1);
      }
      if (intent) reportDiscard('connection-interrupted');
      setError('Не удалось получить ответ сервера. Проверь состояние попытки.');
      // A response can be lost after a successful mutation. Read once;
      // repeating a click could undo an accepted pair or spend a capture.
      if (attemptId && !starting && !document.hidden) {
        reconciling.current = Boolean(intent);
        try {
          traceTrialInput(id, scope, 'recover', 'send');
          const recovered = await play(id, attemptId);
          if (ticket !== request.current) return;
          if (!recovered.ok) throw Error('unavailable');
          updateSample(recovered.data as Snapshot);
          traceTrialInput(id, scopeOf(sampleRef.current), 'recover', 'commit');
          if (intent) setNotice('Связь прервалась. Показано состояние с сервера; неотправленные действия отменены.');
          setError(null);
        } catch {
          if (ticket === request.current) reportDiscard('recovery-unavailable');
          // Leave manual refresh available; never repeat a mutation.
        }
      } else {
        reportDiscard('connection-interrupted');
      }
    } finally {
      if (ticket === request.current) {
        inflight.current = false;
        reconciling.current = false;
        if (starting) setBusy(false);
        if (!document.hidden && commands.hasWaiting) void transact(false, false);
      }
    }
  }, [commands, id, updateSample]);

  const run = useCallback((action?: ModuleAction, starting = false) => {
    if (!action) {
      void transact(starting, true);
      return false;
    }
    const sample = sampleRef.current;
    const scope = scopeOf(sample);
    traceTrialInput(id, scope, action.type, 'handler');
    if (document.hidden) {
      traceTrialInput(id, scope, action.type, 'reject', undefined, 'tab-hidden');
      return false;
    }
    if (reconciling.current) {
      traceTrialInput(id, scope, action.type, 'reject', undefined, 'reconciling-unknown-write');
      setNotice('Проверяем, было ли сохранено предыдущее действие.');
      return false;
    }
    const proposed = commands.propose(scope, action, sample ? serverNow(sample) : 0);
    if ('reason' in proposed) {
      traceTrialInput(id, scope, action.type, 'reject', undefined, proposed.reason);
      if (['deadline', 'item-unavailable', 'order-closed', 'order-incomplete'].includes(proposed.reason)) setNotice(noticeForInput(proposed.reason));
      return false;
    }
    traceTrialInput(id, scope, action.type, 'local', proposed.intent.id);
    if (proposed.superseded) traceTrialInput(id, scope, 'pair', 'superseded', proposed.superseded.id, 'same-final-selection');
    if (proposed.netEmpty) traceTrialInput(id, scope, 'pair', 'settled-locally', proposed.intent.id, 'no-change-to-server-selection');
    setNotice(null);
    bumpInputRevision((n) => n + 1);
    void transact(false, false);
    return true;
  }, [id, commands, transact]);

  useEffect(() => {
    if (!sample || mode !== 'live') return;
    const trial = sample.data.trial;
    if (trial?.phase === 'done' || trial?.phase === 'completed') return;
    const absDeadline = trial?.deadlineAt ?? (trial?.phase === 'countdown' ? trial.playAt : undefined);
    if (absDeadline === undefined && trial?.phase !== 'cooldown' && trial?.phase !== 'done' && trial?.phase !== 'completed') return;
    const tick = () => {
      const t = serverNow(sample); setClock(t);
      if (trial?.phase === 'countdown') {
        const seconds = Math.ceil((trial.playAt - t) / 1000);
        if (seconds >= 1 && seconds <= 3 && seconds !== countTick.current) { countTick.current = seconds; audio.current?.sound('time-count', seconds); }
      }
      const playerDeadline = !isModulePlayClock(trial?.phase) ? undefined : id === 'gift' && typeof trial?.time === 'number' && typeof trial?.state?.deadline === 'number'
        ? sample.data.serverTime - trial.time + trial.state.deadline
        : trial?.deadlineAt;
      const attemptId = sample.data.attemptId;
      if (playerDeadline !== undefined && attemptId) {
        const cue = nextMasterWarning(warningHistory.current, `${attemptId}:${playerDeadline}`, playerDeadline - t, !document.hidden);
        if (cue) audio.current?.sound(cue[0], cue[1]);
      }
    };
    tick();
    const timer = window.setInterval(tick, trial?.phase === 'cooldown' ? 1000 : 100);
    return () => window.clearInterval(timer);
  }, [sample, mode, id]);

  useEffect(() => {
    if (!sample || mode !== 'live' || error) return;
    const trial = sample.data.trial;
    if (['done', 'completed', 'cooldown'].includes(trial?.phase)) return;
    const deadline = trial?.deadlineAt ?? (trial?.phase === 'countdown' ? trial.playAt : undefined);
    if (deadline === undefined) return;
    const timer = window.setTimeout(() => { if (!document.hidden) void run(); }, Math.max(35, deadline - serverNow(sample) + 35));
    const visibility = () => { if (!document.hidden) void run(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); };
  }, [sample, mode, error, run]);

  // Keep server state advancing for time-based games (football review/brief transitions, claw settle, warehouse belt).
  useEffect(() => {
    if (!sample || mode !== 'live' || error) return;
    const trial = sample.data.trial;
    if (!trial || trial.phase === 'done' || trial.phase === 'completed' || trial.phase === 'cooldown') return;
    const poll = window.setInterval(() => { if (!document.hidden && !inflight.current) void run(); }, 700);
    return () => window.clearInterval(poll);
  }, [sample, mode, error, run]);

  useEffect(() => {
    const host = bodyRef.current; const master = game.current;
    if (!host || !master || !ready || mode !== 'practice') return;
    void audio.current?.ready().catch(() => false);
    audio.current?.setPhase('tutorial');
    const dispose = master.tutorial?.(host, {
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      now: nowPerf, send: () => {}, sound: (kind: string, v?: number) => audio.current?.sound(kind, v) ?? false,
      done: () => setMode('intro'),
      timer: () => {},
      preflight: false,
    } as any);
    return () => { if (typeof dispose === 'function') dispose(); master.suspend?.(host); master.dispose?.(host); host.replaceChildren(); };
  }, [mode, ready]);

  const liveApi = useMemo<MasterApi>(() => ({
    reduced: reducedMotion,
    send: run,
    pending: () => commands.actions(),
    projectFootball: () => {
      const current = scopeOf(sampleRef.current);
      return current ? commands.project(current) : undefined;
    },
    sound: (kind, value) => audio.current?.sound(kind, value) ?? false,
    timer: (deadline, label) => { setDisplayAt(deadline); setCountLabel(label); },
    now: () => sampleRef.current ? elapsedNow(sampleRef.current) : 0,
    preflight: false,
    ...(id === 'passenger' ? {
      playVoice: (url, options) => audio.current?.playVoice(url, options) ?? Promise.resolve(false),
      arrange: (stage) => audio.current?.setArrangement(stage) ?? false,
      freshShift: () => warehouseFreshAttempt.current !== null
        && warehouseFreshAttempt.current === sampleRef.current?.data.attemptId,
      isMuted: () => mutedRef.current,
    } : {}),
  }), [reducedMotion, run, commands, id]);

  const stage = sample?.data.trial?.phase;
  const mountedPlay = mode === 'live' && ready && stage !== undefined &&
    !['done', 'cooldown', 'completed', 'countdown'].includes(stage);
  useLayoutEffect(() => {
    const host = bodyRef.current; const master = game.current; const trial = sample?.data.trial;
    if (!host || !master || !ready || mode !== 'live') return;
    if (!mountedPlay) { master.dispose?.(host); host.replaceChildren(); return; }
    try {
      // Only a new snapshot or pending input changes the DOM model.
      // animation loops never replace buttons or restart on a poll.
      if (id === 'passenger') audio.current?.setPhase('playing');
      master.view(host, trial.state, liveApi);
    } catch { setError('Не удалось отрисовать испытание. Попробуй загрузить его заново.'); }
  }, [mode, ready, sample, mountedPlay, liveApi, inputRevision, id]);

  useEffect(() => {
    const host = bodyRef.current; const master = game.current;
    if (!host || !master || !mountedPlay) return;
    audio.current?.setPhase('playing');
    if (!master.animate) return;
    let raf = 0;
    const renderFrame = () => {
      const current = sampleRef.current;
      if (!host.isConnected || !current) return;
      try {
        master.animate?.(host, current.data.trial.state, elapsedNow(current), liveApi);
      } catch {
        setError('Не удалось отрисовать испытание. Попробуй загрузить его заново.');
        return;
      }
      raf = window.requestAnimationFrame(renderFrame);
    };
    raf = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(raf);
  }, [mountedPlay, liveApi]);

  useEffect(() => {
    const attempt = sample?.data.attemptId;
    const trial = sample?.data.trial;
    if (!sample || trial?.phase !== 'done' || !trial.result || !attempt || lastResult.current === attempt) return;
    lastResult.current = attempt;
    const won = !!trial.result?.won;
    audio.current?.sound(won ? 'win' : 'lose');
    if (id === 'passenger' && reactedAttempt.current !== attempt && reactionRoot.current) {
      reactedAttempt.current = attempt;
      game.current?.resultReaction?.({ won }, {
        isMuted: () => mutedRef.current,
        playVoice: (url, options) => audio.current?.playVoice(url, options) ?? Promise.resolve(false),
      }, reactionRoot.current);
    }
    if (won) {
      if (sample.data.secretHunterRewardUnlocked) onRewardUnlocked?.();
      onReward?.(`${descriptor.title}: испытание пройдено.`);
      router.refresh();
    }
  }, [sample, descriptor.title, id, onReward, onRewardUnlocked, router]);

  const trial = sample?.data.trial;
  const review = trial?.review ?? sample?.data.lastReview;
  const result = trial?.phase === 'done' ? trial.result : undefined;
  const terminal = mode === 'review' || mode === 'live' && ['done', 'cooldown', 'completed'].includes(trial?.phase);
  useEffect(() => {
    if (terminal) resultTitle.current?.focus({ preventScroll: true });
  }, [terminal, mode, trial?.phase]);
  useEffect(() => {
    const host = reviewRoot.current;
    if (mode !== 'review' || !host || !review) return;
    let active = true; let dispose: (() => void) | undefined;
    const reviewUrl = moduleUrl('/trials/review-view.js');
    void (import(/* webpackIgnore: true */ reviewUrl) as Promise<{ mountTrialReview: (target: HTMLElement, data: unknown, key: string, options: { reduced: boolean }) => () => void; }>).then((module) => {
      if (!active) return; dispose = module.mountTrialReview(host, review, id, { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
    }).catch(() => { if (active) host.textContent = 'Не удалось открыть разбор попытки.'; });
    return () => { active = false; dispose?.(); };
  }, [id, mode, review]);

  if (!open) return null;
  const phase = !ready && !error ? 'loading' : mode === 'intro' ? 'ready' : mode === 'practice' ? 'tutorial' : mode === 'review' ? 'review' : trial?.phase === 'done' || trial?.phase === 'cooldown' || trial?.phase === 'completed' ? 'result' : trial?.phase === 'countdown' || !trial ? 'countdown' : 'playing';
  const shellStyle = { ...masterShellBox, ...(terminal ? { height: 'min(810px,calc(100dvh - clamp(12px,3vh,36px)))' } : {}),
    '--accent': entryArt?.accent, '--scene': terminal ? '#101a28' : entryArt?.dark } as CSSProperties;
  const closeButton = <button type="button" className="ft2-close" onClick={onClose} aria-label="Закрыть">{entryArt ? <MasterTrialIcon art={entryArt} name="close" size={22} /> : '×'}</button>;
  const playingDeadline = displayAt ?? (id === 'gift' && typeof trial?.state?.deadline === 'number' ? trial.state.deadline : undefined);
  const remaining = trial?.phase === 'countdown' ? (trial.playAt - clock)
    : playingDeadline !== undefined && sample ? playingDeadline - elapsedNow(sample) : undefined;
  const low = isModulePlayClock(trial?.phase) && isLowTime(remaining);
  const footballResult = result && (id === 'fan' || id === 'manholeUltra') ? finalFootballScore(result.score, review) : null;
  const confirmedProgress = sample?.data.secretHunterProgress;
  const progress = typeof confirmedProgress === 'number' && Number.isInteger(confirmedProgress) && confirmedProgress >= 0 && confirmedProgress <= 8
    ? confirmedProgress : undefined;
  const resultHeading = result?.won || trial?.phase === 'completed' ? 'Испытание пройдено'
    : result?.timedOut ? 'Время вышло' : trial?.phase === 'cooldown' ? 'На перезарядке'
      : result ? 'Испытание не пройдено' : 'Итог пока недоступен';
  const retake = trial?.phase === 'cooldown' && trial.availableAt <= clock;
  const availableAt = sample?.data.cooldownAvailableAt;
  const availableLabel = typeof availableAt === 'number' && Number.isFinite(availableAt) &&
    Math.abs(availableAt) < 8.64e15
    ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(availableAt)
    : null;

  return createPortal(
    <dialog ref={panel} className={`fr-trial-dialog fr-editorial67 fr-editorial68 fr-night69 fr-director-shell ${reducedMotion ? 'fr-trial-quiet' : ''} ${!shellReady ? styles.loadingFallback : ''}`.trim()}
      data-trial-id={id} data-phase={phase} data-shell="stable" data-stage-clock-layout data-testid="trial-overlay" aria-labelledby="fr-trial-title"
      style={shellStyle} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      {terminal ? <div className={`${terminalStyles.surface} ${mode === 'review' ? terminalStyles.review : ''}`}>
        <div className={terminalStyles.art} aria-hidden="true" style={entryArt ? { backgroundImage: `url("${entryArt.art}")` } : undefined} />
        {closeButton}
        {mode === 'review' ? <section className={terminalStyles.report} aria-label="Разбор попытки">
          <header className={terminalStyles.reviewHeading}>
            {entryArt && <span className={terminalStyles.plate}><MasterNightMark art={entryArt} size={52} /></span>}
            <div><p className={terminalStyles.eyebrow}>{descriptor.title}</p>
              <h2 className={terminalStyles.title} id="fr-trial-title" tabIndex={-1} ref={resultTitle}>Разбор попытки</h2></div>
          </header>
          <div ref={reviewRoot} className={`${terminalStyles.reviewBody} r53-content fr691-review-content`} />
          <div className={terminalStyles.actions}><button type="button" className="ft2-secondary" onClick={() => setMode('live')}>К результату</button></div>
        </section> : <div className={terminalStyles.center} data-won={result?.won} ref={reactionRoot}
          data-testid={trial?.phase === 'cooldown' ? 'trial-live-cooldown' : undefined}>
          {entryArt && <span className={terminalStyles.plate}><MasterNightMark art={entryArt} size={100} /></span>}
          <p className={terminalStyles.eyebrow}>{descriptor.title}</p>
          <h2 className={terminalStyles.title} id="fr-trial-title" tabIndex={-1} ref={resultTitle}>{resultHeading}</h2>
          {footballResult ? <div className={terminalStyles.score}>
            <b>Верных ответов: {footballResult.correct} из {footballResult.total}</b>
            <small>
              {footballResult.answered !== null && <>Ответов отправлено: {footballResult.answered}. </>}
              {footballResult.required !== null && <>Для победы: {footballResult.required} из {footballResult.total}.</>}
            </small>
          </div> : result?.score && <div className={terminalStyles.score}><b>{result.score}</b></div>}
          {result?.reason && result.reason !== resultHeading && !footballResult && <p className={terminalStyles.explanation}>{result.reason}</p>}
          {progress !== undefined && <p className={terminalStyles.progress}>Тайны Зимней столицы: {progress} из 8 испытаний пройдено.</p>}
          {result?.won && sample?.data.secretHunterRewardUnlocked && <p className={terminalStyles.reward}>Аура «Похититель Рождества» добавлена в коллекцию.</p>}
          {trial?.phase === 'cooldown' && <p className={terminalStyles.explanation}>{retake
            ? 'Можно начать новую попытку.' : `До следующей попытки: ${fmt(trial.availableAt - clock)}`}</p>}
          {result && !result.won && <p className={terminalStyles.explanation}>{availableLabel
            ? `Новая попытка: ${availableLabel}.` : 'Новая попытка доступна через 4 часа после завершения.'}</p>}
          {trial?.phase === 'done' && !result && <p className={terminalStyles.explanation} role="status">Не удалось показать итог попытки. Можно прочитать его ещё раз.</p>}
          <div className={terminalStyles.actions} data-wh-result-actions={id === 'passenger' ? '' : undefined}>
            <button type="button" className="ft2-primary" data-primary onClick={onClose}>Вернуться на карту</button>
            {review && <button className="ft2-secondary" type="button" aria-label="Разобрать попытку" onClick={() => setMode('review')}>Разбор</button>}
            {retake && <button className="ft2-secondary" type="button" disabled={busy} onClick={() => void run(undefined, true)}>Начать новую попытку</button>}
            {trial?.phase === 'done' && !result && <button className="ft2-secondary" type="button" disabled={busy} onClick={() => void run()}>Обновить итог</button>}
          </div>
        </div>}
      </div> : <>
      {mode === 'intro' && ready && entryArt
        ? <MasterTrialEntry cooldown={cooldown} art={entryArt} close={closeButton} disabled={!ready || busy} onStart={() => void run(undefined, true)} onPractice={() => { void audio.current?.ready(); setMode('practice'); }} />
        : mode === 'intro'
          ? <>{closeButton}<div className="ft2-sheet fr69-loading-sheet"><h2 id="fr-trial-title" tabIndex={-1}>{descriptor.title}</h2>{!error && <><p role="status">Готовим площадь. Секунду.</p><div className="ft2-loader" /></>}</div></>
          : <header className="ft2-bar">
              <div className="ft2-bar-title">{entryArt && <MasterTrialIcon art={entryArt} name={entryArt.sigil} size={25} />}<div><p className="ft2-eyebrow">{mode === 'practice' ? 'Тренировка' : entryArt?.kind}</p><h2 tabIndex={-1} id="fr-trial-title">{descriptor.title}</h2></div></div>
              {closeButton}
            </header>}
      {mode === 'practice' && <div className="ft2-tutorial-note">Тренировка не тратит попытку и не даёт награду.</div>}
      <div className={`ft2-stage-reserve ${styles.serverTrialHidden}`} hidden={mode === 'intro'}>
        <div className="ft2-body-scroll" data-t2-scroll>
          <div className="ft2-board-clock-anchor">
            {mode === 'live' && phase === 'playing' && id !== 'passenger' && (
              <div className="ft2-stage-clock" data-low={low ? '' : undefined}>
                <span id="fr-stage-time-label">{countLabel || descriptor.clockLabel}</span>
                <b role="timer" aria-labelledby="fr-stage-time-label" data-t2-clock>{remaining !== undefined ? fmt(remaining) : '—'}</b>
              </div>
            )}
            <div ref={retainBody} className={`ft2-host trial-${id} ${styles.serverTrialHidden}`} hidden={false} />
          </div>
        </div>
        {mode === 'live' && trial?.phase === 'countdown' && <div className="ft2-count">{entryArt && <i className="fr68-count-sigil"><MasterNightMark art={entryArt} size={86} /></i>}<span>{entryArt?.copy.count ?? 'Старт'}</span><strong role="timer" aria-label="До старта">{Math.max(1, Math.ceil((trial.playAt - clock) / 1000))}</strong></div>}
      </div>
      {mode === 'practice' && <footer className="ft2-playfoot"><span>Тренировка не тратит попытку.</span><button type="button" className="ft2-secondary" onClick={() => setMode('intro')}>К правилам</button></footer>}
      {mode === 'live' && phase !== 'result' && <footer className="ft2-playfoot"><span role="status">{notice ?? 'Не давай ответу потеряться.'}</span><button type="button" className="ft2-secondary" onClick={onClose}>Вернуться на карту</button></footer>}
      <div className={`ft2-body-scroll ${styles.serverTrialHidden}`} hidden={!error}>
        {error && <div className={styles.status} role="alert"><p>{error}</p><button type="button" className="ft2-secondary" onClick={() => { if (!ready) setRetryKey((k) => k + 1); else void run(undefined, !sample?.data.attemptId); }}>{ready ? 'Попробовать ещё раз' : 'Загрузить ещё раз'}</button></div>}
      </div>
      </>}
    </dialog>, document.body);
}
