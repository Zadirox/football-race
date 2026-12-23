'use client';

import type { CSSProperties } from 'react';
import { masterShell, masterShellBox, masterSheet } from './master-shell';
import { MasterNightMark, MasterTrialEntry, MasterTrialIcon, masterTrialEntryArt, type MasterTrialEntryArt } from './MasterTrialEntry';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  beginChimneyTrialAction, beginMagicTrialAction, discoverWinterTrialAction,
  playChimneyTrialAction, playMagicTrialAction, voidMagicInterruptedDemoAction,
} from '@/lib/actions/winter-trials';
import config from '@/public/art/map/easter-eggs/config.json';
import { winterSecretHitPercent } from '../../winter-master/easter-eggs/concealment';
import {
  deadlineFor, isServerWin, magicFrame,
  type MasterInput, type Snapshot, type TrialId,
} from './protocol';
import { createChimneyInput } from './chimney-input';
import { createMagicInput } from './magic-input';
import { traceDirectTrialInput } from './input-trace';
import styles from './master-trial.module.css';
import { useTrialCooldown } from '@/components/winter-scenes/TrialCooldown';
import { MasterOpeningReveal, type MasterOpeningAudioProps, type MasterCityCue } from '@/components/winter-scenes/MasterOpeningReveal';
import { nextMasterWarning, isLowTime, type WarningHistory } from './master-timer-warning';

type MasterAudio = {
  open: (id: TrialId) => void; setMute: (muted: boolean) => void;
  setSuspended: (hidden: boolean) => void; setPhase: (phase: string) => void;
  ready: () => Promise<boolean>; sound: (kind: string, value?: number) => boolean;
  dispose: () => Promise<void>;
};
type MasterApi = {
  reduced: boolean;
  send: (action: MasterInput) => void;
  sound: MasterAudio['sound'];
  now: () => number;
  timer?: (deadline: number, label: string) => void;
  done?: () => void;
};
type MasterGame = {
  assets: readonly string[];
  view: (host: HTMLElement, state: unknown, api: MasterApi) => void;
  animate?: (host: HTMLElement, state: unknown, now: number, api: MasterApi) => void;
  tutorial: (host: HTMLElement, api: MasterApi) => (() => void) | void;
  dispose?: (host: HTMLElement) => void;
  suspend?: (host: HTMLElement) => void;
};
const descriptions = {
  magic: {
    title: 'Сердце города', number: '06', styles: '/trials/games/magic.css',
    intro: 'Запомни, как загораются знаки, и нажми их в том же порядке.',
    rules: 'Повтори три цепочки без ошибок: 4, 6 и 8 знаков. Нажимай знаки или клавиши 1–6.',
  },
  chimneySanta: {
    title: 'Спасательная операция', number: '07', styles: '/trials/games/chimney-v66.css',
    intro: 'Передвигай предметы и освободи путь Санте.',
    rules: 'Выведи Санту за 120 секунд. Предмет двигается только вдоль своей стрелки. Ход можно отменить.',
  },
} as const;
type Sample = { data: Snapshot; from: number; received: number; clockAtReceipt: number; acceptedRune: number | null };
type Mode = 'intro' | 'practice' | 'live' | 'review';
const now = () => performance.now();
const attemptOf = (data?: Snapshot) => data && 'attemptId' in data ? data.attemptId : undefined;

/** The server timestamp was taken at some point before receipt, not at
 * send time. Do not spend the full network round-trip from the user's timer. */
function serverNow(sample: Sample): number {
  return sample.clockAtReceipt + Math.max(0, now() - sample.received);
}
const fmt = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)} ч ${Math.floor((seconds % 3600) / 60)} мин`
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

type SupportedTrialId = 'magic' | 'chimneySanta';

export type MasterTrialHotspotProps = MasterOpeningAudioProps & {
  id: SupportedTrialId;
  discovered: boolean;
  muted?: boolean;
  blocked?: boolean;
  onReward?: (text: string) => void;
  onRewardUnlocked?: () => void;
  onHover?: (hover: boolean) => void;
  onSceneActive?: (active: boolean) => void;
  onPresentation?: (open: boolean) => void;
  onDiscovered?: () => void;
  onCue?: (cue: MasterCityCue) => void;
};
export function MasterTrialHotspot({ id, discovered, muted = false, blocked = false, onReward, onRewardUnlocked, onHover, onSceneActive, onPresentation, onDiscovered, onCue, audioOutput, onMasterScene }: MasterTrialHotspotProps) {
  const descriptor = descriptions[id as 'magic' | 'chimneySanta'];
  const def = config.eggs.find((egg) => egg.id === id)!;
  const [mode, setMode] = useState<Mode>('intro');
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [entryArt, setEntryArt] = useState<MasterTrialEntryArt | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shellReady, setShellReady] = useState(false);
  const [ready, setReady] = useState(false);
  const [sample, setSample] = useState<Sample | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [clock, setClock] = useState(0);
  const [countLabel, setCountLabel] = useState('');
  const [displayAt, setDisplayAt] = useState<number>();
  const [pendingRunes, setPendingRunes] = useState<readonly number[]>([]);
  const [inputNotice, setInputNotice] = useState('');
  const [chimneyNotice, setChimneyNotice] = useState('');
  const [loadingDiscovery, setLoadingDiscovery] = useState(false);
  const [localDiscovery, setLocalDiscovery] = useState(discovered);
  const game = useRef<MasterGame | null>(null);
  const audio = useRef<MasterAudio | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const reviewRoot = useRef<HTMLDivElement>(null);
  const element = useRef<HTMLButtonElement>(null);
  const request = useRef(0);
  const inflight = useRef(false);
  const warningHistory = useRef<WarningHistory>({ seen: new Set<string>() });
  const countTick = useRef(0);
  const lastResult = useRef<string | null>(null);
  const chimneyInput = useRef<ReturnType<typeof createChimneyInput> | null>(null);
  const magicInput = useRef<ReturnType<typeof createMagicInput> | null>(null);
  const latestSample = useRef<Sample | null>(null);
  const magicDisplayed = useRef<Set<string>>(new Set());
  const magicMissed = useRef(false);
  const magicVoided = useRef(false);
  const liveRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const router = useRouter();

  useEffect(() => { if (discovered) setLocalDiscovery(true); }, [discovered]);
  const presenting = open || opening;
  const cooldown = useTrialCooldown(id as any, open && mode === 'intro');
  useEffect(() => { if (presenting) { onPresentation?.(true); return () => onPresentation?.(false); } }, [onPresentation, presenting]);
  const close = useCallback(() => {
    liveRef.current = false;
    request.current++;
    inflight.current = false;
    chimneyInput.current?.dispose();
    chimneyInput.current = null;
    magicInput.current?.dispose();
    magicInput.current = null;
    latestSample.current = null;
    magicDisplayed.current.clear();
    magicMissed.current = false;
    magicVoided.current = false;
    setPendingRunes([]);
    setInputNotice('');
    setChimneyNotice('');
    warningHistory.current = { seen: new Set<string>() };
    countTick.current = 0;
    setOpen(false);
    setOpening(false);
    setReady(false);
    setMode('intro');
    setError(null);
    setBusy(false);
    setSample(null);
    setDisplayAt(undefined);
    element.current?.focus({ preventScroll: true });
  }, []);
  const activate = useCallback(async () => {
    if (blocked || loadingDiscovery || open || opening) return;
    if (!localDiscovery) {
      setLoadingDiscovery(true);
      const token = ++request.current;
      const result = await discoverWinterTrialAction({ trialId: id }).catch(() => null);
      if (token !== request.current) return;
      setLoadingDiscovery(false);
      if (!result?.ok) {
        const msg = result && 'error' in result ? (result as { error?: { message?: string } }).error?.message : null;
        setError(msg || 'Не удалось открыть находку. Попробуй ещё раз.');
        return;
      }
      setLocalDiscovery(true);
      onDiscovered?.();
    }
    setError(null);
    setOpening(true);
  }, [blocked, id, loadingDiscovery, localDiscovery, open, onDiscovered, opening]);
  useEffect(() => () => { request.current++; }, []);
  useEffect(() => {
    if (!open || mode !== 'intro') return;
    onSceneActive?.(true);
    return () => onSceneActive?.(false);
  }, [open, mode, onSceneActive]);

  useEffect(() => {
    const current = panel.current;
    if (!open || !current) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(motion.matches);
    sync();
    motion.addEventListener('change', sync);
    current.showModal();
    return () => {
      motion.removeEventListener('change', sync);
      if (current.open) current.close();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(null);
    setReady(false);
    const css = masterShell().then(() => {
      if (active) setShellReady(true);
      return masterSheet('fr-server-trial-game-' + id, descriptor.styles);
    });
    const host = bodyRef.current;
    const gameURL = `/trials/games/${id}.js`;
    const audioURL = '/trials/audio.js';
    const load = Promise.all([
      import(/* webpackIgnore: true */ gameURL) as Promise<{ default: MasterGame }>,
      import(/* webpackIgnore: true */ audioURL) as Promise<{ createTrialAudio: () => MasterAudio }>,
      css, masterTrialEntryArt(id as any),
    ]).then(async ([module, sound, , art]) => {
      await Promise.all(module.default.assets.map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
      }));
      return [module, sound, art] as const;
    });
    let loadTimer = 0;
    const timeout = new Promise<never>((_, reject) => {
      loadTimer = window.setTimeout(() => reject(new Error('timeout')), 12_000);
    });
    void Promise.race([load, timeout]).then(([module, sound, art]) => {
      if (!active) return;
      game.current = module.default;
      audio.current = sound.createTrialAudio();
      audio.current.setMute(mutedRef.current);
      audio.current.setSuspended(document.hidden);
      audio.current.open(id);
      setEntryArt(art);
      setReady(true);
    }).catch(() => { if (active) setError('Не удалось загрузить оформление испытания.'); }).finally(() => window.clearTimeout(loadTimer));
    const visibility = () => {
      audio.current?.setSuspended(document.hidden);
      if (document.hidden && bodyRef.current) game.current?.suspend?.(bodyRef.current);
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      active = false;
      window.clearTimeout(loadTimer);
      if (host) { game.current?.suspend?.(host); game.current?.dispose?.(host); }
      document.removeEventListener('visibilitychange', visibility);
      void audio.current?.dispose();
      audio.current = null;
      game.current = null;
    };
  }, [open, id, descriptor.styles, retryKey]);

  useEffect(() => { audio.current?.setMute(muted); }, [muted]);
  const applySample = useCallback((data: Snapshot, from: number, acceptedRune: number | null) => {
    const previous = latestSample.current;
    const clockAtReceipt = previous && attemptOf(data) && attemptOf(previous.data) === attemptOf(data)
      ? Math.max(data.serverTime, serverNow(previous)) : data.serverTime;
    const snapshot = { data, from, received: now(), clockAtReceipt, acceptedRune };
    latestSample.current = snapshot;
    setSample(snapshot);
    setClock(serverNow(snapshot));
    setDisplayAt(undefined);
  }, []);
  const run = useCallback(async (starting = false) => {
    if (inflight.current) return;
    if (!starting && !liveRef.current) return;
    const attemptId = attemptOf(sample?.data);
    if (!starting && !attemptId) return;
    const ticket = request.current;
    const from = now();
    inflight.current = true;
    setBusy(true);
    setError(null);
    if (starting) {
      void audio.current?.ready().catch(() => false);
      audio.current?.setPhase('countdown');
      magicDisplayed.current.clear();
      magicMissed.current = false;
      magicVoided.current = false;
      liveRef.current = true;
      setMode('live');
    }
    try {
      traceDirectTrialInput({ trial: id, attemptId, phase: sample?.data.trial.phase, kind: starting ? 'start' : 'poll', stage: 'request' });
      const result = starting
        ? id === 'magic' ? await beginMagicTrialAction() : await beginChimneyTrialAction()
        : id === 'magic'
          ? await playMagicTrialAction({ attemptId })
          : await playChimneyTrialAction({ attemptId });
      if (ticket !== request.current) return;
      if (!result.ok) throw Error('unavailable');
      traceDirectTrialInput({ trial: id, attemptId: attemptOf(result.data), phase: result.data.trial.phase, kind: starting ? 'start' : 'poll', stage: 'response' });
      applySample(result.data, from, null);
    } catch {
      if (ticket === request.current) setError('Не удалось получить ответ сервера. Проверь состояние попытки.');
    } finally {
      if (ticket === request.current) { inflight.current = false; setBusy(false); }
    }
  }, [applySample, id, sample]);

  const inputRing = sample?.data.trial.phase === 'input' ? sample.data.trial.round : undefined;
  const inputDeadline = sample?.data.trial.phase === 'input' ? sample.data.trial.deadlineAt : undefined;
  const inputAttempt = attemptOf(sample?.data);
  useEffect(() => {
    if (id !== 'magic' || !ready || mode !== 'live' || !inputAttempt || inputRing === undefined) return;
    const first = latestSample.current;
    if (!first || first.data.trial.phase !== 'input' || first.data.trial.round !== inputRing
      || first.data.trial.deadlineAt !== inputDeadline || attemptOf(first.data) !== inputAttempt) return;
    setPendingRunes([]);
    setInputNotice('');
    const ticket = request.current;
    const channel = createMagicInput({
      attemptId: inputAttempt, initial: first.data.trial,
      now: () => serverNow(latestSample.current ?? first),
      stamp: now,
      async write(action) {
        const result = await playMagicTrialAction({ attemptId: inputAttempt, action });
        if (!result.ok || ticket !== request.current) throw Error('unavailable');
        return result.data;
      },
      apply: applySample,
      show: setPendingRunes,
      notice(message) {
        setInputNotice({
          lost: 'Связь прервалась. Проверь состояние кольца.',
          recovered: 'Кольцо сверено. Неподтверждённые знаки не повторялись.',
          stale: 'Ввод изменился на сервере. Продолжи с указанного знака.',
          background: 'После паузы проверь текущий знак. Отложенный ввод не повторялся.',
        }[message]);
      },
    });
    const visibility = () => channel.setHidden(document.hidden);
    magicInput.current = channel;
    if (document.hidden) visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      channel.dispose();
      if (magicInput.current === channel) magicInput.current = null;
    };
  }, [applySample, id, inputAttempt, inputDeadline, inputRing, mode, ready]);

  useEffect(() => {
    if (!sample || mode !== 'live') return;
    const next = deadlineFor(sample.data.trial);
    if (next === undefined && sample.data.trial.phase !== 'cooldown') return;
    const tick = () => {
      const t = serverNow(sample);
      setClock(t);
      const phase = sample.data.trial;
      const seconds = phase.phase === 'countdown' ? Math.ceil((phase.playAt - t) / 1000) : 0;
      if (seconds >= 1 && seconds <= 3 && seconds !== countTick.current) {
        countTick.current = seconds;
        audio.current?.sound('time-count', seconds);
      }
      const playerDeadline = 'deadlineAt' in sample.data.trial && ['input', 'board'].includes(sample.data.trial.phase) ? next : undefined;
      const attempt = attemptOf(sample.data);
      if (playerDeadline !== undefined && attempt) {
        const cue = nextMasterWarning(warningHistory.current, `${attempt}:${playerDeadline}`, playerDeadline - t, !document.hidden);
        if (cue) audio.current?.sound(cue[0], cue[1]);
      }
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [sample, mode]);

  useEffect(() => {
    if (!sample || mode !== 'live' || error) return;
    const next = deadlineFor(sample.data.trial);
    const phase = sample.data.trial.phase;
    if (next === undefined && phase !== 'cooldown') return;
    const demoPhase = phase === 'prepare' || phase === 'show' || phase === 'gap';
    const schedule = () => {
      if (document.hidden) return;
      if (chimneyInput.current) chimneyInput.current.refresh();
      else if (magicInput.current) magicInput.current.refresh();
      else void run();
    };
    const visibility = () => {
      if (document.hidden) return;
      // After a tab switch/throttle, resync immediately instead of waiting for the old edge timer.
      if (next === undefined || serverNow(sample) >= next || (id === 'magic' && demoPhase)) schedule();
    };
    const edgeDelay = next === undefined ? 250 : Math.max(35, next - serverNow(sample) + 35);
    const edgeTimer = window.setTimeout(schedule, edgeDelay);
    // Frequent polling during magic demo prevents a single delayed timer from skipping a reveal.
    const pollTimer = (id === 'magic' && demoPhase)
      ? window.setInterval(() => {
          if (document.hidden) return;
          const due = next !== undefined && serverNow(sample) >= next;
          const overdue = next !== undefined && serverNow(sample) >= next + 300;
          if (due || overdue || next === undefined) schedule();
        }, 250)
      : 0;
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearTimeout(edgeTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [id, sample, mode, error, run]);

  useEffect(() => {
    const host = bodyRef.current;
    const master = game.current;
    if (!host || !master || !ready || mode !== 'practice') return;
    void audio.current?.ready().catch(() => false);
    audio.current?.setPhase('tutorial');
    const dispose = master.tutorial(host, {
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      now, send: () => {}, sound: (kind, v) => audio.current?.sound(kind, v) ?? false,
      done: () => setMode('intro'),
    });
    return () => { dispose?.(); master.suspend?.(host); master.dispose?.(host); host.replaceChildren(); };
  }, [mode, ready]);

  useEffect(() => {
    const master = game.current;
    const host = bodyRef.current;
    if (!host || !master || !ready || mode !== 'live' || !sample) return;
    const trial = sample.data.trial;
    if (trial.phase === 'board') {
      const attemptId = attemptOf(sample.data);
      if (!attemptId) return;
      const ticket = request.current;
      const channel = createChimneyInput({
        attemptId,
        initial: trial,
        now: () => serverNow(sample),
        paint: (state) => master.view(host, state, api),
        write: async (sequence, input) => {
          const result = await playChimneyTrialAction({ attemptId, action: input && { ...input, sequence } });
          if (!result.ok || ticket !== request.current ||
              !('attemptId' in result.data) || result.data.attemptId !== attemptId) throw Error('unavailable');
          return result.data;
        },
        terminal: (data) => {
          if (ticket !== request.current) return;
          applySample(data, now(), null);
        },
        failed: () => {
          if (ticket !== request.current) return;
          chimneyInput.current = null;
          setError('Не удалось получить ответ сервера. Проверь состояние попытки.');
        },
        notice: (message) => setChimneyNotice({
          'unknown-undo': 'Сверяем предыдущий ход.',
          'stale-board': 'Положение предметов изменилось. Неподтверждённые ходы не повторялись.',
          'tab-hidden': 'Отложенные ходы не повторяются после возврата.',
        }[message]),
      });
      const api: MasterApi = {
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        send: (input) => {
          if (input.type === 'rune') return;
          if (input.type !== 'undo') setChimneyNotice('');
          channel.send(input);
        },
        sound: (kind, value) => audio.current?.sound(kind, value) ?? false,
        now: () => serverNow(sample),
      };
      chimneyInput.current = channel;
      const visibility = () => channel.setHidden(document.hidden);
      if (document.hidden) visibility();
      document.addEventListener('visibilitychange', visibility);
      audio.current?.setPhase('playing');
      channel.show();
      // The conservative timer can reach 0 slightly before the server. Re-read
      // until the authoritative timeout confirms, without sending queued moves.
      const edge = window.setInterval(() => {
        if (!document.hidden && serverNow(sample) >= trial.deadlineAt) channel.refresh();
      }, 500);
      return () => {
        document.removeEventListener('visibilitychange', visibility);
        window.clearInterval(edge);
        channel.dispose();
        if (chimneyInput.current === channel) chimneyInput.current = null;
      };
    }
    if (trial.phase === 'input' || trial.phase === 'prepare' || trial.phase === 'show' || trial.phase === 'gap') {
      const state = magicFrame(trial, sample.acceptedRune, trial.phase === 'input' ? pendingRunes : []);
      if (!state) return;
      const attemptId = attemptOf(sample.data);
      audio.current?.setPhase('playing');
      const shownKey = (round: number, shown: number) => `${attemptId ?? 'na'}:${round}:${shown}`;
      const markDisplayed = (round: number, shown: number) => { magicDisplayed.current.add(shownKey(round, shown)); };
      const wasDisplayed = (round: number, shown: number) => magicDisplayed.current.has(shownKey(round, shown));
      const recordMissing = (round: number, shown: number) => {
        if (wasDisplayed(round, shown)) return;
        magicMissed.current = true;
        markDisplayed(round, shown); // prevent duplicate reports
      };
      // Detect indices that should have been displayed before the current authoritative phase.
      if ('round' in trial) {
        const round = trial.round;
        const expectedLen = state.rings[round]?.length ?? 0;
        const mustHave = trial.phase === 'show' ? trial.shown
          : trial.phase === 'gap' ? trial.shown + 1
          : trial.phase === 'input' ? expectedLen
          : 0;
        for (let i = 0; i < mustHave; i++) {
          if (!wasDisplayed(round, i)) recordMissing(round, i);
        }
        if (trial.phase === 'prepare' && round > 0) {
          const prevLen = state.rings[round - 1]?.length ?? 0;
          for (let i = 0; i < prevLen; i++) {
            if (!wasDisplayed(round - 1, i)) recordMissing(round - 1, i);
          }
        }
      }

      if (magicMissed.current) {
        // Real missed reveal: do not let the player guess blindly / take unfair loss.
        if (!magicVoided.current) {
          magicVoided.current = true;
          if (attemptId) {
            void voidMagicInterruptedDemoAction({ attemptId }).catch(() => undefined);
          }
        }
        master.dispose?.(host);
        host.replaceChildren();
        setDisplayAt(undefined);
        setBusy(false);
        setError('Демо прервалось технически: часть символов не была показана. Попытка не засчитана. Нажмите «Начать снова» — кулдаун не применяется.');
        return;
      }

      const api: MasterApi = {
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        send: (input) => {
          if (input.type !== 'rune') return;
          if (magicInput.current) magicInput.current.send(input.index);
          else traceDirectTrialInput({ trial: 'magic', attemptId: attemptOf(sample.data), phase: trial.phase, kind: 'rune', stage: 'drop', reason: 'phase-transition' });
        },
        sound: (kind, value) => audio.current?.sound(kind, value) ?? false,
        timer: (deadline, label) => { setDisplayAt(deadline); setCountLabel(label); },
        now: () => serverNow(sample),
      };
      const paintFrame = (at: number) => {
        if (state.phase === 'show' && at >= state.deadline) {
          // Remove only the expired glyph, not the board. The next server
          // sample decides which rune, if any, may become visible.
          master.view(host, { ...state, phase: 'gap', deadline: state.deadline + state.durations.gap }, api);
        } else {
          master.view(host, state, api);
          master.animate?.(host, state, at, api);
        }
      };
      const at = serverNow(sample);
      paintFrame(at);
      if (state.phase === 'show') {
        const lag = at - state.deadline;
        if (lag >= 0) {
          // Never drop a revealed symbol. If network/timer lag ate the deadline,
          // keep it visible for a short guaranteed hold, then move to gap and resync.
          const lateKey = shownKey(state.round, state.shown);
          const alreadyDisplayed = magicDisplayed.current.has(lateKey);
          const minLateHoldMs = 350;
          if (!alreadyDisplayed && lag < minLateHoldMs) {
            master.view(host, state, api);
            master.animate?.(host, state, at, api);
            const holdLeft = Math.ceil(minLateHoldMs - lag);
            const timer = window.setTimeout(() => {
              if (latestSample.current !== sample) return;
              master.view(host, { ...state, phase: 'gap', deadline: state.deadline + state.durations.gap }, api);
              if (!document.hidden) void run();
            }, holdLeft);
            return () => window.clearTimeout(timer);
          }
          // Glyph was displayed or the miss is too large to fake safely.
          if (!alreadyDisplayed) {
            // Server revealed this index but we couldn't guarantee visible hold in time.
            recordMissing(state.round, state.shown);
            if (!magicVoided.current) {
              magicVoided.current = true;
              const voidAttemptId = attemptOf(sample.data);
              if (voidAttemptId) {
                void voidMagicInterruptedDemoAction({ attemptId: voidAttemptId }).catch(() => undefined);
              }
            }
            master.dispose?.(host);
            host.replaceChildren();
            setDisplayAt(undefined);
            setBusy(false);
            setError('Демо прервалось технически: часть символов не была показана. Попытка не засчитана. Нажмите «Начать снова» — кулдаун не применяется.');
            return;
          }
          master.view(host, { ...state, phase: 'gap', deadline: state.deadline + state.durations.gap }, api);
          if (!document.hidden) void run();
          return;
        }
        const clearGlyph = () => {
          if (latestSample.current !== sample) return;
          const time = serverNow(sample);
          if (time < state.deadline) {
            timer = window.setTimeout(clearGlyph, Math.ceil(state.deadline - time));
          } else {
            markDisplayed(state.round, state.shown);
            master.view(host, { ...state, phase: 'gap', deadline: state.deadline + state.durations.gap }, api);
            if (!document.hidden) void run();
          }
        };
        let timer = window.setTimeout(clearGlyph, Math.ceil(state.deadline - at));
        return () => window.clearTimeout(timer);
      }
      if (state.phase === 'prepare' || state.phase === 'gap') {
        const wait = Math.max(35, state.deadline - at + 35);
        const timer = window.setTimeout(() => {
          if (latestSample.current !== sample) return;
          if (!document.hidden) void run();
        }, wait);
        return () => window.clearTimeout(timer);
      }
    } else {
      master.dispose?.(host);
      host.replaceChildren();
    }
  }, [applySample, mode, pendingRunes, ready, sample]);

  useEffect(() => {
    const attempt = attemptOf(sample?.data);
    if (!sample || sample.data.trial.phase !== 'done' || !attempt || lastResult.current === attempt) return;
    lastResult.current = attempt;
    const won = isServerWin(sample.data.trial);
    audio.current?.sound(won ? 'win' : 'lose');
    if (won) {
      // Both normal requests and Santa's sequential input queue reach this
      // authoritative result. The enclosing map opens only after it closes.
      if ('secretHunterRewardUnlocked' in sample.data && sample.data.secretHunterRewardUnlocked) onRewardUnlocked?.();
      onReward?.(`${descriptor.title}: испытание пройдено.`);
      router.refresh();
    }
  }, [sample, descriptor.title, onReward, onRewardUnlocked, router]);

  const trial = sample?.data.trial;
  const review = trial?.phase === 'done' && 'review' in trial ? trial.review : undefined;
  useEffect(() => {
    const host = reviewRoot.current;
    if (mode !== 'review' || !host || !review) return;
    let active = true;
    let dispose: (() => void) | undefined;
    const moduleURL = '/trials/review-view.js';
    void (import(/* webpackIgnore: true */ moduleURL) as Promise<{
      mountTrialReview: (target: HTMLElement, data: unknown, key: TrialId, options: { reduced: boolean }) => () => void;
    }>).then((module) => {
      if (!active) return;
      dispose = module.mountTrialReview(host, review, id, { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
    }).catch(() => { if (active) host.textContent = 'Не удалось открыть разбор попытки.'; });
    return () => { active = false; dispose?.(); };
  }, [id, mode, review]);
  const deadline = trial && deadlineFor(trial);
  const paint = !!trial && ['prepare', 'show', 'gap', 'input', 'board'].includes(trial.phase);
  const hiddenPaint = !paint;
  const displayedDeadline = displayAt ?? deadline;
  const introImage = entryArt?.art;
  const phase = !ready && !error ? 'loading' : mode === 'intro' ? 'ready' : mode === 'practice' ? 'tutorial'
    : mode === 'review' ? 'review' : trial?.phase === 'done' || trial?.phase === 'cooldown' || trial?.phase === 'completed'
      ? 'result' : trial?.phase === 'countdown' || !trial ? 'countdown' : 'playing';
  useEffect(() => {
    if (!open || document.hidden) return;
    const focusFrame = window.requestAnimationFrame(() => {
      const dialog = panel.current;
      const focused = document.activeElement;
      // When the entry button disappears at a phase boundary, Chrome may
      // focus body. Never take focus away from a real control or other modal.
      if (document.hidden || !dialog?.matches(':modal') ||
        (focused && focused !== document.body && focused !== document.documentElement)) return;
      dialog.querySelector<HTMLElement>('#fr-trial-title')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(focusFrame);
  }, [open, phase]);
  const terminal = phase === 'result' || phase === 'review';
  // The result/review have a real header and one scroll panel, unlike the
  // single-row poster template and four-row active board.
  const shellStyle = { ...masterShellBox, ...(terminal ? { gridTemplateRows: 'auto minmax(0,1fr)' } : {}),
    '--accent': entryArt?.accent, '--scene': entryArt?.dark } as CSSProperties;
  const closeButton = <button type="button" className="ft2-close" onClick={close} aria-label="Закрыть">
    {entryArt ? <MasterTrialIcon art={entryArt} name="close" size={22} /> : '✕'}
  </button>;

  return (
    <>
      <button ref={element} type="button" className={styles.hotspot} data-map-hotspot={id} data-secret-trigger={localDiscovery ? id : undefined}
        style={{ ...winterSecretHitPercent(id), width: `${def.hit * 10}%`, height: `${def.hit * 20}%` }}
        aria-label={localDiscovery ? descriptor.title : 'Секрет города'} aria-haspopup="dialog"
        onPointerEnter={() => onHover?.(true)} onPointerLeave={() => onHover?.(false)}
        onFocus={() => onHover?.(true)} onBlur={() => onHover?.(false)}
        onClick={() => void activate()} disabled={loadingDiscovery} />
      {opening && <MasterOpeningReveal id={id} origin={element} muted={muted} audioOutput={audioOutput}
        onMasterScene={onMasterScene} onCue={onCue} onClose={close} onPlay={() => { setOpening(false); setOpen(true); }} />}
      {!open && !opening && error && <span className={styles.offscreen} role="status">{error}</span>}
      {open && createPortal(
        <dialog ref={panel} className={`fr-trial-dialog fr-editorial67 fr-editorial68 fr-night69 fr-director-shell ${reducedMotion ? 'fr-trial-quiet' : ''} ${!shellReady ? styles.loadingFallback : ''}`.trim()}
          data-trial-id={id} data-phase={phase} data-shell="stable" data-stage-clock-layout data-testid="trial-overlay" aria-labelledby="fr-trial-title"
          style={shellStyle} onCancel={(event) => { event.preventDefault(); close(); }}>
          {mode === 'intro' && ready && entryArt
            ? <MasterTrialEntry cooldown={cooldown} art={entryArt} close={closeButton} disabled={!ready || busy} onStart={() => void run(true)}
                onPractice={() => { void audio.current?.ready(); setMode('practice'); }} />
            : mode === 'intro'
              ? <>{closeButton}<div className="ft2-sheet fr69-loading-sheet">
                  <h2 id="fr-trial-title" tabIndex={-1}>{descriptor.title}</h2>
                  {!error && <><p role="status">Готовим площадку. Таймер ещё не идёт.</p><div className="ft2-loader" /></>}
                </div></>
              : <header className="ft2-bar" style={terminal ? { gridTemplateColumns: 'minmax(0,1fr) 44px' } : undefined}>
                  <div className="ft2-bar-title">
                    {entryArt && <MasterTrialIcon art={entryArt} name={entryArt.sigil} size={25} />}
                    <div><p className="ft2-eyebrow">{mode === 'practice' ? 'Тренировка' : entryArt?.kind}</p>
                      <h2 tabIndex={-1} id="fr-trial-title">{descriptor.title}</h2></div>
                  </div>
                  {closeButton}
                </header>}
          {mode === 'practice' && <div className="ft2-tutorial-note">Действия в тренировке не влияют на результат.</div>}
          <div className={`ft2-stage-reserve ${styles.serverTrialHidden}`} hidden={mode === 'intro' || mode === 'review' || phase === 'result'}>
            <div className="ft2-body-scroll" data-t2-scroll>
              <div className="ft2-board-clock-anchor">
                {mode === 'live' && phase === 'playing' && (
                  <div className="ft2-stage-clock" data-low={['board', 'input'].includes(trial?.phase ?? '') && displayedDeadline !== undefined && isLowTime(displayedDeadline - clock) ? '' : undefined}>
                    <span id="fr-stage-time-label">{countLabel || 'Время'}</span>
                    <b role="timer" aria-labelledby="fr-stage-time-label" data-t2-clock>{paint && displayedDeadline !== undefined ? fmt(displayedDeadline - clock) : '—'}</b>
                  </div>
                )}
                <div ref={bodyRef} className={`ft2-host trial-${id} ${styles.serverTrialHidden}`} hidden={mode === 'live' && hiddenPaint} />
              </div>
            </div>
            {mode === 'live' && trial?.phase === 'countdown' && (
              <div className="ft2-count" style={{ backgroundImage: `url("${introImage}")` }}>
                {entryArt && <i className="fr68-count-sigil"><MasterNightMark art={entryArt} size={86} /></i>}
                <span>{entryArt?.copy.count}</span><strong role="timer" aria-label="До старта">{Math.max(1, Math.ceil((trial.playAt - clock) / 1000))}</strong>
              </div>
            )}
          </div>
          {mode === 'practice' && <footer className="ft2-playfoot">
            <span>Тренировка не тратит попытку.</span>
            <button type="button" className="ft2-secondary" onClick={() => setMode('intro')}>К испытанию</button>
          </footer>}
          {mode === 'live' && phase !== 'result' && <footer className="ft2-playfoot">
            <span role={inputNotice || chimneyNotice ? 'status' : undefined}>
              {trial?.phase === 'input' && inputNotice || trial?.phase === 'board' && chimneyNotice || 'На карте таймер не остановится.'}
            </span>
            {trial?.phase === 'input' && inputNotice.startsWith('Связь') &&
              <button type="button" className="ft2-secondary" onClick={() => magicInput.current?.refresh()}>Сверить кольцо</button>}
            <button type="button" className="ft2-secondary" onClick={close}>Вернуться на карту</button>
          </footer>}
          <div className={`ft2-body-scroll ${styles.serverTrialHidden}`} hidden={phase !== 'result' && mode !== 'review' && !error}>
            {trial?.phase === 'cooldown' && <div className={styles.status} data-testid="trial-live-cooldown">
              <strong>На перезарядке</strong>
              {trial.availableAt > clock
                ? <p>До следующей попытки: {fmt(trial.availableAt - clock)}</p>
                : <p>Перезарядка закончилась. Новая попытка начнётся только по нажатию.</p>}
              <div className={styles.resultActions}>
                {trial.availableAt <= clock && <button className="ft2-primary" type="button" disabled={busy} onClick={() => void run(true)}>Начать новую попытку</button>}
                <button className="ft2-secondary" type="button" onClick={close}>Вернуться на карту</button>
              </div>
            </div>}
            {trial?.phase === 'completed' && <div className={styles.status}>Испытание уже пройдено.
              <div className={styles.resultActions}><button type="button" className="ft2-primary" onClick={close}>Вернуться на карту</button></div>
            </div>}
            {mode === 'live' && trial?.phase === 'done' && (
              <div className={`${styles.result} ${styles.status}`} data-won={trial.result.won}
                style={{ minBlockSize: '100%', backgroundImage: `linear-gradient(180deg, #1216258c, #111626f5 75%), url("${introImage}")` }}>
                <small>{trial.result.won ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</small>
                <strong>{id === 'magic'
                  ? trial.result.won ? 'Сердце города пробудилось' : 'Механизм погас'
                  : trial.result.won ? 'Санта спасён' : 'Доставка задерживается'}</strong>
                <p>{trial.result.reason}</p><p>{trial.result.score}</p>
                {!trial.result.won && <p>Следующая попытка будет доступна через 4 часа.</p>}
                <div className={styles.resultActions}>
                  {review && <button className="ft2-secondary" type="button" onClick={() => setMode('review')}>Разобрать попытку</button>}
                  <button className="ft2-primary" type="button" onClick={close}>Вернуться на карту</button>
                </div>
              </div>
            )}
            {mode === 'review' && (
              <section aria-label="Сведения о завершённой попытке">
                <div ref={reviewRoot} className="r53-content fr691-review-content" />
                <button className="ft2-secondary" type="button" onClick={() => setMode('live')}>К результату</button>
              </section>
            )}
            {error && <div className={styles.status} role="alert">
              <p>{error}</p>
              <button type="button" className="ft2-secondary" onClick={() => {
                if (!ready) { setRetryKey((key) => key + 1); return; }
                if (magicMissed.current) {
                  const missedAttemptId = attemptOf(sample?.data);
                  if (missedAttemptId && !magicVoided.current) {
                    magicVoided.current = true;
                    void voidMagicInterruptedDemoAction({ attemptId: missedAttemptId }).finally(() => { void run(true); });
                  } else {
                    const p = missedAttemptId ? voidMagicInterruptedDemoAction({ attemptId: missedAttemptId }).catch(() => null) : Promise.resolve(null);
                    void p.finally(() => { void run(true); });
                  }
                  return;
                }
                void run(!attemptOf(sample?.data));
              }}>{ready ? (magicMissed.current ? 'Начать снова' : 'Проверить попытку') : 'Загрузить ещё раз'}</button>
            </div>}
          </div>
        </dialog>, document.body)}
    </>
  );
}
