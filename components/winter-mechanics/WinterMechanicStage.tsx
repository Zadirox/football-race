'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { MechanicArt } from '@/components/map/MechanicArt';
import {
  isMechanicSuccessor, mechanicIntent, validMechanicMaze, WINTER_MECHANIC_CUES, WINTER_MECHANIC_PRESENTATION,
  type MechanicCommand, type MechanicDirection, type MechanicSnapshot, type MechanicTransport, type WinterMechanicCue,
} from '@/lib/game/winter-mechanic-presentation';
import styles from './winter-mechanic.module.css';

type StageProps = {
  initial: MechanicSnapshot;
  transport?: MechanicTransport;
  onClose?: () => void;
  /** Host routes this to its existing mixer. Never called by QA or on rejection. */
  onConfirmedCue?: (cue: WinterMechanicCue, eventId: string) => void;
};

const DIRECTIONS = [
  ['up','↑','Вверх'], ['left','←','Влево'], ['down','↓','Вниз'], ['right','→','Вправо'],
] as const;
const KEY_DIRECTION: Record<string, MechanicDirection | undefined> = {
  ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right',
};
const TILE_LABEL = {
  unseen: 'не открыта', ice: 'лёд', wall: 'преграда', entry: 'вход', exit: 'выход',
};

function Deadline({ value, label }: { value?: string; label: string }) {
  const end = value ? Date.parse(value) : NaN;
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!Number.isFinite(end)) return;
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [end]);
  if (!Number.isFinite(end)) return null;
  const initialized = now !== null;
  const seconds = initialized ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
  const hours = Math.floor(seconds / 3600);
  const mm = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  const time = hours ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  return <p className={styles.clock} data-mechanic-clock={seconds <= 5 && initialized ? 'ending' : 'active'}>
    <span>{label}</span>
    <time dateTime={value}>{!initialized ? '…' : seconds === 0 ? 'Проверь состояние' : time}</time>
  </p>;
}

export function WinterMechanicStage(props: StageProps) {
  const { source, eventId, mechanic } = props.initial;
  return <MechanicSession key={`${source}:${eventId}:${mechanic}`} {...props} />;
}

function MechanicSession({ initial, transport, onClose, onConfirmedCue }: StageProps) {
  const [received, setReceived] = useState<MechanicSnapshot>();
  const view = received && received.revision > initial.revision ? received : initial;
  const current = useRef(view);
  current.current = view;
  const [selected, setSelected] = useState<{ revision: number; token: string }>();
  const [confirmRevision, setConfirmRevision] = useState<number>();
  const [errorRevision, setErrorRevision] = useState<number>();
  const active = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const resultRef = useRef<HTMLElement>(null);
  const confirmationRef = useRef<HTMLElement>(null);
  const choiceName = useId();
  const cuePlayed = useRef(false);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (received && received.revision === view.revision && ['receipt','unavailable','waiting'].includes(view.phase.kind)) {
      resultRef.current?.focus();
    }
  }, [received, view.phase.kind, view.revision]);

  const description = WINTER_MECHANIC_PRESENTATION[view.mechanic];
  const phase = view.phase;
  const chosen = selected?.revision === view.revision ? selected.token : undefined;
  const confirming = confirmRevision === view.revision;
  const error = errorRevision === view.revision;
  useEffect(() => { if (confirming) confirmationRef.current?.focus(); }, [confirming]);
  useEffect(() => {
    if (!onConfirmedCue || cuePlayed.current || !received || received.revision !== view.revision ||
      view.source !== 'server-confirmed' || phase.kind !== 'receipt' || phase.cue !== 'event') return;
    cuePlayed.current = true;
    onConfirmedCue(WINTER_MECHANIC_CUES[view.mechanic], view.eventId);
  }, [onConfirmedCue, phase, received, view.eventId, view.mechanic, view.revision, view.source]);
  const local = view.source === 'local-preview';

  async function submit(command: MechanicCommand, option?: string) {
    if (active.current || !transport) return;
    const intent = mechanicIntent(view, command.token, option);
    if (!intent) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setErrorRevision(undefined);
    try {
      const next = await transport(intent, controller.signal);
      if (controller.signal.aborted) return;
      if (!isMechanicSuccessor(view, next) || next.revision <= current.current.revision) {
        if (current.current.revision === view.revision) setErrorRevision(view.revision);
        return;
      }
      setReceived(next);
    } catch {
      if (!controller.signal.aborted) setErrorRevision(view.revision);
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setPending(false);
      }
    }
  }

  function runButton(command: MechanicCommand, secondary = false, option?: string) {
    return <button type="button" className={secondary ? styles.secondary : styles.primary} disabled={pending || !transport}
      onClick={() => void submit(command, option)}>{command.label}</button>;
  }

  function move(direction: MechanicDirection) {
    if (phase.kind !== 'maze') return;
    const action = phase.commands[direction];
    if (action) void submit(action);
  }

  return <article className={styles.stage} data-mechanic={view.mechanic} data-mechanic-mood={description.mood}
    data-mechanic-phase={phase.kind} data-mechanic-source={view.source} aria-busy={pending}>
    <header className={styles.hero}>
      <div className={styles.stamp}><span>Зимняя столица</span><strong>{view.mechanic}</strong></div>
      <div>
        <p className={styles.category}>{description.mood === 'ledger' ? 'Городские сделки' : description.mood === 'duel' ? 'Встречи игроков'
          : description.mood === 'gift' ? 'Праздничные события' : description.mood === 'transit' ? 'Маршрут' : 'Городские сигналы'}</p>
        <h2>{description.title}</h2><p>{description.lead}</p>
      </div>
      <MechanicArt key={view.mechanic} code={view.mechanic} size={116} className={styles.art} />
      {local && <small className={styles.preview}>Изолированный QA · без изменений в игре</small>}
    </header>
    <div className={styles.panel}>
      {phase.kind === 'notice' && <><p className={styles.prompt}>{phase.text}</p>{phase.action && runButton(phase.action)}</>}
      {phase.kind === 'decision' && <>
        <p className={styles.prompt}>{phase.prompt}</p>
        {phase.round && <p className={styles.round}>Раунд {phase.round.current} из {phase.round.total}</p>}
        <Deadline value={phase.windowEndsAt} label="Окно участия" />
        {!confirming && phase.selection && <fieldset className={styles.choices} disabled={pending || !transport}>
          <legend>{phase.selection.legend}</legend>
          {phase.selection.options.length === 0 && <p>Пока нет доступных {phase.selection.role === 'target' ? 'целей' : 'вариантов'}.</p>}
          {phase.selection.options.map(option => <label key={option.token} className={styles.choice} data-selected={chosen === option.token}>
            <input type="radio" name={choiceName} checked={chosen === option.token} disabled={!!option.disabledReason}
              onChange={() => { setSelected({ revision: view.revision, token: option.token }); setErrorRevision(undefined); }} />
            <span><strong>{option.label}</strong>{option.detail && <small>{option.detail}</small>}{option.disabledReason && <small>{option.disabledReason}</small>}</span>
          </label>)}
        </fieldset>}
        {confirming && <section ref={confirmationRef} tabIndex={-1} className={styles.confirm} aria-label="Подтверждение действия">
          <h3>Подтверждение</h3><p>{phase.confirmation}</p>
          {chosen && <p>Выбрано: <strong>{phase.selection?.options.find(option => option.token === chosen)?.label}</strong></p>}
        </section>}
        <div className={styles.actions}>
          {confirming ? <>{runButton(phase.action, false, chosen)}
            <button type="button" className={styles.secondary} disabled={pending} onClick={() => setConfirmRevision(undefined)}>Назад</button></>
            : <button type="button" className={styles.primary} disabled={pending || !transport || (!!phase.selection && !chosen)}
              onClick={() => { setConfirmRevision(view.revision); setErrorRevision(undefined); }}>К подтверждению</button>}
          {phase.decline && runButton(phase.decline, true)}
        </div>
      </>}
      {phase.kind === 'waiting' && <section ref={resultRef} tabIndex={-1} className={styles.waiting} aria-live="polite">
        <h3>{phase.title}</h3><p>{phase.text}</p><Deadline value={phase.until} label="Ожидание" />
        <div className={styles.actions}>{phase.refresh && runButton(phase.refresh)}{phase.decline && runButton(phase.decline, true)}</div>
      </section>}
      {phase.kind === 'maze' && (validMechanicMaze(phase) ?
        <section className={styles.maze} aria-label="Поле лабиринта и управление" tabIndex={0} onKeyDown={event => {
          const direction = KEY_DIRECTION[event.key];
          if (direction && phase.commands[direction] && !event.repeat) { event.preventDefault(); move(direction); }
        }}>
          <p>{phase.prompt}</p><p className={styles.round}>Жизни: {phase.lives}</p><Deadline value={phase.deadline} label="До конца попытки" />
          <ol className={styles.mazeGrid} aria-label="Поле 6 на 6">{phase.tiles.map((tile, idx) =>
            <li key={idx} data-maze-tile={tile} data-maze-actor={phase.actor === idx}
              aria-label={`Ряд ${Math.floor(idx / phase.width) + 1}, клетка ${idx % phase.width + 1}: ${phase.actor === idx ? 'игрок' : TILE_LABEL[tile]}`}>
              {phase.actor === idx ? '●' : tile === 'exit' ? '◎' : tile === 'wall' ? '■' : tile === 'entry' ? '◇' : ''}
            </li>)}
          </ol>
          <div className={styles.directions}>{DIRECTIONS.map(([key,icon,label]) =>
            <button key={key} type="button" className={styles.secondary} aria-label={label}
              disabled={!phase.commands[key] || pending || !transport} onClick={() => move(key)}>{icon}</button>)}</div>
        </section> : <p role="alert">Схема поля недоступна. Ход не отправлен.</p>)}
      {phase.kind === 'receipt' && <section ref={resultRef} tabIndex={-1} className={styles.receipt} data-mechanic-tone={phase.tone} aria-live="polite">
        <h3>{phase.title}</h3><p>{phase.text}</p>
        {phase.facts && <dl className={styles.facts}>{phase.facts.map(({ label, value }) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        {phase.notice && <aside className={styles.notice}>
          <strong>{phase.notice.title}</strong><p>{phase.notice.text}</p>
        </aside>}
      </section>}
      {phase.kind === 'unavailable' && <section ref={resultRef} tabIndex={-1} className={styles.waiting} aria-live="polite">
        <h3>{phase.title}</h3><p>{phase.text}</p>{phase.retry && runButton(phase.retry)}
      </section>}
      {pending && <p className={styles.status} role="status">{local ? 'Переходим к следующему экрану QA…' : 'Ждём ответ игры…'}</p>}
      {error && <p className={styles.error} role="alert">Ответ не получен или состояние устарело. Ничего не подтверждено здесь. Проверь действие перед повтором.</p>}
      {onClose && <div className={styles.footer}><button type="button" className={styles.secondary} disabled={pending} onClick={onClose}>Закрыть</button></div>}
    </div>
  </article>;
}
