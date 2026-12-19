'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMasterTimerWarning } from './trial-adapters/use-master-timer-warning';
import timerStyles from './trial-adapters/master-trial.module.css';
import { answerGrinchTrialAction, beginGrinchTrialAction } from '@/lib/actions/winter-trials';
import { GRINCH_TRIAL_ART, TRIAL_GAME } from './grinch-egg';
import { createGrinchInput, type GrinchAnswer, type GrinchData, type GrinchView } from './trial-adapters/grinch-input';

type BoardItem = { id: string; color: string };

const PALETTE: Record<string, { title: string; hex: string }> = {
  красный: { title: 'Красный', hex: '#f27878' },
  зелёный: { title: 'Зелёный', hex: '#91d5a5' },
  синий: { title: 'Синий', hex: '#89baf2' },
  фиолетовый: { title: 'Фиолетовый', hex: '#c4a0f4' },
  золотой: { title: 'Золотой', hex: '#f3c277' },
  серебряный: { title: 'Серебряный', hex: '#d1dce4' },
};

const LABELS: Record<string, string> = {
  gift: 'Подарок',
  phone: 'Телефон',
  sack: 'Мешок',
  card: 'Открытка',
  bauble: 'Игрушка',
  foot: 'Следы',
  bell: 'Колокольчик',
  key: 'Ключ',
  ribbon: 'Лента',
};

const GIFT_ART: Record<string, string> = {
  красный: 'gift-red',
  золотой: 'gift-gold',
  зелёный: 'gift-green',
  синий: 'gift-green',
  фиолетовый: 'gift-purple',
};

const TINT: Record<string, number> = { красный: 140, зелёный: 276, синий: 0, фиолетовый: 53 };
const TITLE_TO_COLOR = Object.fromEntries(Object.entries(PALETTE).map(([key, value]) => [value.title, key]));
const LABEL_TO_ID = Object.fromEntries(Object.entries(LABELS).map(([id, label]) => [label, id]));

function artUrl(id: string) {
  return `${GRINCH_TRIAL_ART}/memory-${id}.webp`;
}

function Evidence({ item, className }: { item: BoardItem; className?: string }) {
  const sprite = item.id === 'gift' ? GIFT_ART[item.color] : item.id;
  const tint = item.id === 'phone' ? TINT[item.color] : item.id === 'gift' && item.color === 'синий' ? 88 : 0;
  if (!sprite) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className ?? 'memory-evidence'}
      src={artUrl(sprite)}
      alt=""
      draggable={false}
      style={tint ? ({ '--sprite-hue': `${tint}deg` } as React.CSSProperties) : undefined}
    />
  );
}

function Clue({ item, index }: { item: BoardItem; index: number }) {
  const color = PALETTE[item.color] ?? PALETTE.серебряный!;
  return (
    <li style={{ '--evidence': color.hex, '--clue-delay': `${index * 8}ms` } as React.CSSProperties}>
      <span className="memory-coord" aria-hidden="true">
        {String.fromCharCode(65 + (index % 4))}
        {Math.floor(index / 4) + 1}
      </span>
      <Evidence item={item} />
      <span className="memory-tag">
        <b>{LABELS[item.id] ?? item.id}</b>
        {item.id === 'gift' || item.id === 'phone' ? <small>{color.title}</small> : null}
      </span>
    </li>
  );
}

function OptionPicture({ question, value }: { question: { index: number; text: string }; value: string }) {
  // The engine carries only the question text; the picture is inferred from the option.
  if (/Сколько/.test(question.text) && /^\d+$/.test(value)) {
    return <span className="memory-count-ink" aria-hidden="true">{value}</span>;
  }
  if (/цвета/.test(question.text)) {
    const color = TITLE_TO_COLOR[value];
    return color ? <Evidence item={{ id: 'phone', color }} /> : null;
  }
  const id = LABEL_TO_ID[value];
  return id ? <Evidence item={{ id, color: 'серебряный' }} /> : null;
}

function useRemaining(deadlineAt: number, offset: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, deadlineAt - (now + offset));
}

function StudyBoard({ view, offset }: { view: Extract<GrinchView, { phase: 'study' }>; offset: number }) {
  const left = useRemaining(view.deadlineAt, offset);
  return (
    <article className="memory-file memory-v67 memory-study-file" data-expanded-study={view.board.length>12||undefined} style={{ '--memory-desk': `url('${GRINCH_TRIAL_ART}/memory-desk.webp')` } as React.CSSProperties}>
      <header className="memory-casehead">
        <div className="memory-stamp" aria-hidden="true">
          <svg viewBox="0 0 42 48" aria-hidden="true">
            <path d="M21 2 38 8v17c0 11-11 17-17 21C15 42 4 36 4 25V8z" fill="#691e1a" stroke="#f4b783" strokeWidth="1.5" />
            <path d="M21 9v29m-13-7 26-15M8 16l26 15m-18-17 5 5 5-5m-10 19 5-5 5 5" fill="none" stroke="#f4b783" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
        <div>
          <span className="memory-kicker">Расследование Гринча</span>
          <h2 tabIndex={-1}>Запомни улики</h2>
        </div>
        <i className="memory-file-stamp" aria-hidden="true">АРХИВ<br />01 / СЕВЕР</i>
      </header>
      <div className="memory-stage">
        <aside className="memory-memo">
          <strong>На заметку</strong>
          <p className="memory-brief">Потом ответь на три вопроса. Для победы нужны все три.</p>
          <div className="memory-focus" aria-label="На что обратить внимание">
            {(view.focus ?? []).map((item, index) => (
              <span key={item}><b>{index + 1}</b>{item}</span>
            ))}
          </div>
        </aside>
        <div className="memory-clue-table">
          <p className="memory-play-time" role="timer" aria-label={`Улики исчезнут через ${Math.ceil(left / 1000)} секунд`}>
            <span>Улики исчезнут через</span> <b>{Math.ceil(left / 1000)} с</b>
          </p>
        <ol className="memory-clues" aria-label="Стол улик: строки слева направо">
          {view.board.map((item, index) => <Clue key={`${item.id}-${item.color}-${index}`} item={item} index={index} />)}
        </ol>
        </div>
      </div>
    </article>
  );
}

function RecallBoard({
  view,
  attemptId,
  offset,
  send,
  pending,
}: {
  view: Extract<GrinchView, { phase: 'recall' }>;
  attemptId: string;
  offset: number;
  send: (answer: GrinchAnswer) => void;
  pending: GrinchAnswer | null;
}) {
  const { question } = view;
  const left = useRemaining(view.deadlineAt, offset);
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey ||
        document.hidden || !group.current?.closest('dialog:modal') || (event.target instanceof HTMLElement &&
          (event.target.matches('input,textarea,select') || event.target.isContentEditable))) return;
      if (!/^[1-4]$/.test(event.key)) return;
      const option = question.options[Number(event.key) - 1];
      if (option !== undefined) {
        event.preventDefault();
        send({ index: question.index, value: option });
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [question, send]);
  useEffect(() => { group.current?.focus({ preventScroll: true }); }, [attemptId, question.index]);

  return (
    <article className="memory-file memory-v67 memory-interview" style={{ '--memory-desk': `url('${GRINCH_TRIAL_ART}/memory-desk.webp')` } as React.CSSProperties}>
      <div className="memory-question" ref={group} tabIndex={-1}>
        <div className="memory-question-meta">
          <span className="memory-kicker">Вопрос {question.index + 1} / 3</span>
          <p className="memory-play-time" role="timer" aria-label={`На ответ ${Math.ceil(left / 1000)} секунд`}>
            <span>На ответ</span> <b>{Math.ceil(left / 1000)} с</b>
          </p>
          <div className="memory-checks" aria-hidden="true">
            {[0, 1, 2].map((step) => (
              <i key={step} data-step={step < question.index ? 'past' : step === question.index ? 'now' : 'future'}>{step + 1}</i>
            ))}
          </div>
        </div>
        <h2 tabIndex={-1}>{question.text}</h2>
        <p>Один ответ. Подсказок больше нет.</p>
      </div>
      <div className="memory-options" aria-busy={!!pending}>
        {question.options.map((value, index) => (
          <button
            key={value}
            type="button"
            className="memory-choice"
            onClick={() => send({ index: question.index, value })}
            aria-disabled={!!pending}
            data-answer-pending={pending?.index === question.index && pending.value === value || undefined}
            aria-keyshortcuts={String(index + 1)}
          >
            <kbd>{index + 1}</kbd>
            <OptionPicture question={question} value={value} />
            {/Сколько/.test(question.text) ? null : <b>{value}</b>}
          </button>
        ))}
      </div>
    </article>
  );
}

export function GrinchTrial({
  onClose,
  onWon,
  onRewardUnlocked,
  muted = false,
}: {
  onClose: () => void;
  onWon: () => void;
  onRewardUnlocked?: () => void;
  muted?: boolean;
}) {
  const [data, setData] = useState<GrinchData | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<GrinchAnswer | null>(null);
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now());
  const input = useRef<ReturnType<typeof createGrinchInput> | null>(null);
  const sample = useRef<{ time: number; at: number } | null>(null);
  const attemptId = data?.attemptId ?? null;

  const rewardUnlockSeen = useRef(false);
  const unlock = useRef(onRewardUnlocked);
  unlock.current = onRewardUnlocked;
  const serverNow = useCallback(() => sample.current
    ? sample.current.time + Math.max(0, performance.now() - sample.current.at) : 0, []);
  const apply = useCallback((snapshot: GrinchData) => {
    const time = Math.max(serverNow(), snapshot.serverTime);
    sample.current = { time, at: performance.now() };
    setData(snapshot);
    setOffset(time - Date.now());
    setError(null);
    if (snapshot.secretHunterRewardUnlocked && !rewardUnlockSeen.current) {
      rewardUnlockSeen.current = true;
      unlock.current?.();
    }
  }, [serverNow]);
  const send = useCallback((answer: GrinchAnswer) => {
    void input.current?.send(answer);
  }, []);

  useEffect(() => {
    let active = true;
    setError(null);
    void beginGrinchTrialAction().then(result => {
      if (!active) return;
      if (!result.ok) {
        setError(result.code === 'FORBIDDEN' ? 'Открытие главы ещё не активно.' : 'Досье не ответило. Попробуй снова.');
        return;
      }
      const state = result.data;
      apply(state);
      if (!('attemptId' in state)) return;
      const id = state.attemptId;
      input.current = createGrinchInput({
        initial: state, now: serverNow, apply, show: setPending,
        async call(answer) {
          const response = await answerGrinchTrialAction({ attemptId: id, answer });
          if (!response.ok) throw Error('unavailable');
          return response.data;
        },
        notice(message) {
          setNotice({
            clear: '',
            lost: 'Связь прервалась. Проверь состояние досье.',
            recovered: 'Досье сверено. Предыдущий ответ не отправлялся повторно.',
            unconfirmed: 'Ответ не подтверждён. Проверь, какой вопрос открыт.',
          }[message]);
        },
      });
      if (document.hidden) input.current.setHidden(true);
    }).catch(() => { if (active) setError('Досье не ответило. Попробуй снова.'); });
    const visibility = () => input.current?.setHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', visibility);
      input.current?.dispose();
      input.current = null;
    };
  }, [apply, retry, serverNow]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const trial = data?.trial;
  const warningLow = useMasterTimerWarning('grinch', attemptId, trial?.phase === 'study' || trial?.phase === 'recall' ? trial.deadlineAt : undefined, now + offset, muted);
  useEffect(() => {
    if (!trial || document.hidden) return;
    if (trial.phase === 'study' || trial.phase === 'recall') {
      if (trial.deadlineAt <= serverNow()) input.current?.refresh();
    }
    if (trial.phase === 'countdown' && trial.playAt <= serverNow()) input.current?.refresh();
  }, [now, serverNow, trial]);

  return (
    <div className={`trial-grinch winter-trial ${warningLow ? timerStyles.trialTimerLow : ''}`}>
      <span className={timerStyles.offscreen} role="status">{warningLow ? 'Осталось не больше 15 секунд' : ''}</span>
      <span className="winter-trial__kicker">{TRIAL_GAME.kicker}</span>
      {error && <p className="winter-trial__error" role="status">{error} <button type="button" className="winter-trial__action" onClick={() => setRetry(n => n + 1)}>Проверить попытку</button></p>}
      {!trial && !error && <p className="winter-trial__loading" role="status">Готовим досье…</p>}
      {trial?.phase === 'countdown' && (
        <div className="winter-trial__countdown" role="status">
          <span>{Math.max(1, Math.ceil((trial.playAt - (now + offset)) / 1000))}</span>
          <p>Заседание начинается</p>
        </div>
      )}
      {trial?.phase === 'study' && <StudyBoard view={trial} offset={offset} />}
      {trial?.phase === 'recall' && attemptId && (
        <RecallBoard view={trial} attemptId={attemptId} offset={offset} send={send} pending={pending} />
      )}
      {trial && ['countdown', 'study', 'recall'].includes(trial.phase) && notice && <p className="winter-trial__error" role="status">{notice}
        {notice.startsWith('Связь') && <button type="button" className="winter-trial__action" onClick={() => input.current?.refresh()}>Сверить досье</button>}</p>}
      {trial?.phase === 'done' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">{trial.result.won ? 'Дело закрыто' : 'Проверка окончена'}</span>
            <h2 tabIndex={-1}>{trial.result.won ? 'Рождество возвращено' : 'Рождество осталось у Гринча'}</h2>
            <p>{trial.result.reason}</p>
            <p className="winter-trial__score">Результат: {trial.result.score}</p>
          </div>
          {trial.result.won ? (
            <button type="button" className="winter-trial__action" onClick={onWon}>Забрать награду</button>
          ) : (
            <button type="button" className="winter-trial__action" onClick={onClose}>Понятно</button>
          )}
        </article>
      )}
      {trial?.phase === 'completed' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">Дело закрыто</span>
            <h2 tabIndex={-1}>Испытание уже пройдено</h2>
            <p>Пасхалка открыта, награда в коллекции.</p>
          </div>
          <button type="button" className="winter-trial__action" onClick={onClose}>Закрыть досье</button>
        </article>
      )}
      {trial?.phase === 'cooldown' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">Повторная попытка</span>
            <h2 tabIndex={-1}>Гринч спрятался</h2>
            <p>{trial.availableAt > now + offset
              ? `Новая попытка будет доступна через ${Math.ceil((trial.availableAt - (now + offset)) / 60000)} мин.`
              : 'Перезарядка закончилась. Вернись к сценке, чтобы начать новую попытку.'}</p>
          </div>
          <button type="button" className="winter-trial__action" onClick={onClose}>Вернуться на карту</button>
        </article>
      )}
    </div>
  );
}
