'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TACTICAL_ITEM_IDS, TACTICAL_ITEMS, type TacticalItem } from '@/lib/game/tactical-inventory';
import { presentableIntent, type TacticalPresentation } from '@/lib/game/tactical-presentation';
import { useTacticalPresentation, type TacticalTransport } from './use-tactical-presentation';
import styles from './tactical-use.module.css';

const Model = dynamic(() => import('@/components/map/TacticalItemPreview').then(m => m.TacticalItemPreview), {
  ssr: false,
  loading: () => <p role="status">Загружаем витрину…</p>,
});
const captions = {
  shield: ['01', 'Защита', 'Блокировка отката'],
  'second-chance': ['02', 'Переброс', 'Второй бросок'],
  cleanse: ['03', 'Очищение', 'Снятие метки'],
  trip: ['04', 'Предупреждение', 'Метка следующего броска'],
} as const;

export function TacticalUseStage({ view, submit, toolbar, entryItem }: {
  view: TacticalPresentation; submit: TacticalTransport; toolbar?: ReactNode; entryItem?: TacticalItem;
}) {
  const local = view.source === 'local-preview';
  const [picked, setPicked] = useState<TacticalItem>(entryItem ?? 'shield');
  const [target, setTarget] = useState('');
  const [muted, setMuted] = useState(false);
  const allowSound = useRef(true);
  const choice = useRef<HTMLButtonElement>(null);
  const confirmation = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const { state, reset, activate, finish, confirm } = useTacticalPresentation(view, submit);
  const availability = view.sequences[picked];
  const intent = presentableIntent(picked, availability, target);
  const locked = state.phase === 'pending' || state.phase === 'effect';
  const effect = state.phase === 'effect' ? state.receipt : null;
  const effectEvent = effect?.eventId;
  const effectItem = effect?.item;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!effectEvent || !effectItem) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sound = audio.current;
    if (sound && allowSound.current) {
      sound.src = `/soundscape/gameplay/tactical.${effectItem}.ogg`;
      sound.volume = 0.26;
      sound.play().catch(() => undefined);
    }
    const timer = window.setTimeout(() => finishRef.current(), reduced ? 180 : 1650);
    return () => {
      clearTimeout(timer);
      sound?.pause();
    };
  }, [effectEvent, effectItem]);
  useEffect(() => {
    if (state.phase === 'confirm') confirmation.current?.focus();
    if (state.phase === 'result' || state.phase === 'error') result.current?.focus();
  }, [state.phase]);

  const Container = entryItem ? 'section' : 'main';
  return <Container className={styles.main} data-tactical-phase={state.phase} data-tactical-item={picked} onKeyDown={event => {
    if (event.key === 'Escape' && state.phase === 'confirm') {
      event.preventDefault();
      reset();
      window.requestAnimationFrame(() => choice.current?.focus());
    }
  }}>
    {local && !entryItem && <a className={styles.back} href="/winter-master-qa">← К проверке Master</a>}
    <header className={styles.header}>
      <div>
        <p className={styles.eyebrow}>Зимняя столица · Тактическое табло</p>
        <h1>Применение тактики</h1>
        {local && <p>Посмотри, как предмет выбирается, срабатывает и сообщает о результате. Инвентарь, бросок и игроки не меняются.</p>}
      </div>
      {local && <span className={styles.local}>ЛОКАЛЬНЫЙ МАКЕТ</span>}
    </header>
    <div className={styles.layout}>
      <nav className={styles.rack} aria-label="Тактические предметы">
        {(entryItem ? [entryItem] : TACTICAL_ITEM_IDS).map(id => (
          <button key={id} type="button" aria-pressed={id === picked} data-tactic-choice={id} disabled={locked}
            onClick={() => { setPicked(id); setTarget(''); reset(); }}>
            <small>{captions[id][0]} / {captions[id][1]}</small>
            <strong>{TACTICAL_ITEMS[id].label}</strong>
          </button>
        ))}
      </nav>
      <section className={styles.stage} aria-label="Витрина тактики">
        <header className={styles.stageHeading}><span>СЦЕНА {captions[picked][0]}</span><strong>{captions[picked][2]}</strong></header>
        <div className={styles.scene}>
          <Model item={picked} />
          {effect && <div key={effect.eventId} className={styles.effect} aria-hidden="true" data-tactic-effect={effect.item}>
            <i/><i/><i/><i/><i/><i/><i/><i/>
          </div>}
        </div>
        <footer className={styles.stageFoot}>
          <span>Утверждённая модель · V2</span>
          <button type="button" aria-pressed={muted} onClick={() => {
            allowSound.current = muted;
            if (!muted) audio.current?.pause();
            setMuted(!muted);
          }}>{muted ? 'Звук выключен' : 'Звук включён'}</button>
        </footer>
      </section>
      <section className={styles.control} aria-label="Выбор применения" aria-busy={locked}>
        <p className={styles.eyebrow}>Предмет {captions[picked][0]} / 04</p>
        <h2>{TACTICAL_ITEMS[picked].label}</h2>
        <p className={styles.description}>{TACTICAL_ITEMS[picked].description}</p>
        <div className={styles.interaction}>
          {(state.phase === 'selection' || state.phase === 'confirm') && availability.kind === 'target' && <fieldset
            className={styles.target} disabled={state.phase === 'confirm'}>
            <legend>{availability.legend}</legend>
            {!availability.options.length && <p>Нет доступных вариантов.</p>}
            {availability.options.map(option => <label key={option.token}>
              <input type="radio" name="tactical-target" value={option.token} checked={target === option.token}
                onChange={() => setTarget(option.token)} />
              <span>{option.label}{option.detail && <small>{option.detail}</small>}</span>
            </label>)}
          </fieldset>}
          {state.phase === 'selection' && (availability.kind === 'unavailable'
            ? <p role="status">{availability.message}</p>
            : <button type="button" ref={choice} disabled={!intent} className={styles.primary} onClick={confirm}>
                {local ? 'Подготовить сцену' : 'Продолжить'}
              </button>)}
          {state.phase === 'confirm' && availability.kind !== 'unavailable' && <>
            <p>{availability.confirmation}</p>
            <div className={styles.actions}>
              <button type="button" ref={confirmation} className={styles.primary} disabled={!intent} onClick={() => intent && void activate(intent)}>
                {local ? 'Проиграть сцену' : 'Подтвердить'}
              </button>
              <button type="button" className={styles.secondary} onClick={() => { reset(); window.requestAnimationFrame(() => choice.current?.focus()); }}>Назад</button>
            </div>
          </>}
          {locked && <p role="status">{effect ? 'Сцена применения…' : 'Ждём подтверждение…'}</p>}
          {state.phase === 'result' && <div className={styles.receipt} data-tactical-receipt={state.receipt.kind}>
            {local && <p className={styles.eyebrow}>Тестовый результат</p>}
            <h3 ref={result} tabIndex={-1}>{state.receipt.heading}</h3>
            <p>{state.receipt.detail}</p>
            {state.receipt.notice && <aside aria-label="Личное уведомление" className={styles.notice}>
              <strong>{state.receipt.notice.title}</strong><p>{state.receipt.notice.text}</p>
            </aside>}
            <button type="button" className={styles.secondary} onClick={() => { reset(); window.requestAnimationFrame(() => choice.current?.focus()); }}>К выбору</button>
          </div>}
          {state.phase === 'error' && <div className={styles.receipt} data-tactical-receipt="error">
            <h3 ref={result} tabIndex={-1}>Сцена не запущена</h3><p>{state.message}</p>
            <button type="button" className={styles.secondary} onClick={() => { reset(); window.requestAnimationFrame(() => choice.current?.focus()); }}>К выбору</button>
          </div>}
        </div>
        {toolbar && <div className={styles.toolbar}>{toolbar}</div>}
      </section>
    </div>
    <audio ref={audio} preload="none" />
  </Container>;
}
