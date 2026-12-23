'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { acquireRewardCinematicAudio, isMuted, subscribeMuted } from '@/lib/audio';
import { isPackAudioHeld, subscribePackAudio } from '@/lib/ui/pack-audio-ownership';
import type { GameUpdate } from '@/lib/game/update-release-state';
import { LINE_AWARDS, LINE_BADGES, LINE_CHAPTERS, LINE_COMPENSATION, LINE_DICE_DETAILS, LINE_PERFORMANCE_DETAILS, LINE_POINTS_DETAILS, LINE_VISUALS, type LineChapterId, type LineDetails } from './line-of-field-data';
import styles from './line-of-field.module.css';

export const LINE_OF_FIELD_ID = 'line-of-field-2026-b8';
const ART = '/assets/art7/whats-new';
const VIDEO = '/assets/art7/trailer/footballrace-art77-trailer-web.mp4';
const POSTER = '/assets/art7/trailer/footballrace-art77-poster.webp';
const ENERGY = '/assets/art4/elite-energy';
const reducedQuery = '(prefers-reduced-motion: reduce)';

function RaceMark() { return <span className={styles.mark} aria-hidden="true"><i /><i /><i /></span>; }
function mediaBusy() {
  // Existing resident HUD is an active speech indicator; no new audio engine.
  return isPackAudioHeld() || Boolean(document.querySelector('.resident-dialogue'));
}
function globalMuted() { try { return isMuted(); } catch { return true; } }

/** No background or queued media: the original track only exists while the user is watching. */
function Trailer({ onDone, autoTry }: { onDone: () => void; autoTry: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const hold = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [canFull, setCanFull] = useState(true);
  const release = useCallback(() => { hold.current?.(); hold.current = null; }, []);
  const pause = useCallback(() => {
    ref.current?.pause();
    release();
    setPlaying(false);
  }, [release]);
  const start = useCallback(async () => {
    const v = ref.current;
    if (!v || failed) return;
    if (mediaBusy()) { setNotice('Сначала завершите открытие пака или диалог.'); return; }
    if (globalMuted()) v.muted = true;
    try {
      await v.play();
      setNotice('');
    } catch {
      release();
      setNotice('Автозапуск недоступен. Нажмите «Смотреть трейлер».');
    }
  }, [failed, release]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = globalMuted();
    setCanFull(!!v.requestFullscreen || !!(v as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen);
    const stopIfBusy = () => {
      if (!v.paused && (document.hidden || mediaBusy())) {
        pause();
        setNotice(document.hidden ? 'Воспроизведение приостановлено.' : 'Трейлер приостановлен для диалога или открытия пака.');
      }
    };
    const cleanupPack = subscribePackAudio(stopIfBusy);
    const cleanupMute = subscribeMuted(() => { v.muted = globalMuted(); });
    const check = window.setInterval(stopIfBusy, 300);
    document.addEventListener('visibilitychange', stopIfBusy);
    if (autoTry && navigator.userActivation?.isActive && !matchMedia(reducedQuery).matches) void start();
    return () => {
      window.clearInterval(check);
      document.removeEventListener('visibilitychange', stopIfBusy);
      cleanupPack();
      cleanupMute();
      v.pause();
      release();
    };
  // Mount / unmount are the media lifecycle. Do not retry autoplay on render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const complete = () => { pause(); onDone(); };
  const full = () => {
    const v = ref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!v) return;
    if (v.requestFullscreen) void v.requestFullscreen().catch(() => setNotice('Полноэкранный режим недоступен в этом браузере.'));
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  };
  return <section className={styles.trailer} data-trailer-intro aria-label="Трейлер обновления">
    <div className={styles.trailerHeader}>
      <div><p className={styles.eyebrow}>Большое обновление · 01 / Линия поля</p>
        <h1 id="release-trailer-title">Competitive Balance <em>2.0</em></h1>
      </div>
      <span className={styles.runtime}>01:04 · Full HD</span>
    </div>
    <div className={styles.trailerStage}>
      <video ref={ref} controls playsInline poster={POSTER} preload="metadata" src={VIDEO}
        aria-label="Финальный трейлер Competitive Balance 2.0"
        onPlay={() => {
          if (mediaBusy()) { pause(); setNotice('Сначала завершите открытие пака или диалог.'); return; }
          if (!hold.current) hold.current = acquireRewardCinematicAudio('instant');
          setNotice('');
          setPlaying(true);
        }}
        onPause={() => { release(); setPlaying(false); }}
        onEnded={complete}
        onError={() => { pause(); setFailed(true); setNotice('Видео не удалось воспроизвести. Можно перейти к презентации.'); }} />
      {!playing && !failed && <button className={styles.bigPlay} type="button" aria-label="Смотреть трейлер" onClick={() => void start()}>
        <span aria-hidden="true">▶</span>
      </button>}
    </div>
    <div className={styles.trailerFoot}>
      <div><strong>Матч не заканчивается финальным свистком.</strong><p role="status">{notice || 'Hyper — Spoiler · управление звуком и паузой в плеере.'}</p></div>
      <div className={styles.actions}>
        {canFull && <button type="button" className={styles.action} onClick={full}>На весь экран</button>}
        <button type="button" className={`${styles.action} ${styles.primary}`} onClick={complete}>Пропустить трейлер <span aria-hidden="true">→</span></button>
      </div>
    </div>
  </section>;
}
function FAQ({ entries }: { entries: LineDetails }) {
  return <div className={styles.states}>{entries.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>;
}
function Choices({ choices, selected, onSelect, label }: { choices: readonly string[]; selected: number; onSelect: (index: number) => void; label: string }) {
  return <div className={styles.choices} role="group" aria-label={label}>{choices.map((name, i) => <button key={name} type="button" aria-pressed={i === selected} onClick={() => onSelect(i)}>{name}</button>)}</div>;
}
function Ledger({ values }: { values: readonly (readonly [string, string])[] }) {
  return <div className={styles.ledger} role="status">{values.map(([value, name], i) => <div key={name}><b>{i === 2 ? <strong>{value}</strong> : value}</b><small>{name}</small></div>)}</div>;
}
function EffectPreview({ asset, animate }: { asset: number; animate: number }) {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const connect = useCallback((node: HTMLVideoElement | null) => { if (ref.current !== node) ref.current?.pause(); ref.current = node; }, []);
  // Only transient muted visual playback on desktop, no event or actual ledger.
  useEffect(() => {
    if (!animate || matchMedia(reducedQuery).matches || matchMedia('(max-width:720px)').matches) { setShow(false); return; }
    setShow(true);
    const fade = () => setShow(false);
    const timer = window.setTimeout(fade, 2300);
    const change = () => { if (document.hidden) fade(); };
    const mq = matchMedia(reducedQuery);
    mq.addEventListener('change', fade);
    document.addEventListener('visibilitychange', change);
    return () => { clearTimeout(timer); mq.removeEventListener('change', fade); document.removeEventListener('visibilitychange', change); };
  }, [animate, asset]);
  const poster = `${ENERGY}/ee${asset}-still.webp`;
  return <div className={styles.fx} aria-hidden="true">
    {show ? <video key={animate} ref={connect} muted autoPlay playsInline preload="none" poster={poster} onEnded={() => setShow(false)} onError={() => setShow(false)}>
      <source src={`${ENERGY}/ee${asset}-l.webm`} type="video/webm" />
      <source src={`${ENERGY}/ee${asset}-l.mp4`} type="video/mp4" />
    </video> : <img src={poster} alt="" width="256" height="256" />}
  </div>;
}
function Performance() {
  const [state, setState] = useState({ index: 0, animate: 0 });
  const a = LINE_AWARDS[state.index] ?? LINE_AWARDS[0];
  const normal = 'asset' in a;
  return <>
    <fieldset className={styles.scenario}><legend>Демонстрационные начисления</legend>
      <Choices choices={LINE_AWARDS.map(s => s.name)} selected={state.index} onSelect={index => setState(s => ({ index, animate: s.animate + 1 }))} label="Варианты начисления" />
      <div className={styles.scenarioOut}><Ledger values={[[a.base,'Базовые очки'],[a.factor,'Множитель'],[a.total,normal ? 'Начислено в примере' : 'Не подтверждено']]} />
        {normal && <EffectPreview key={a.asset} asset={a.asset} animate={state.animate} />}
      </div>
      <p className={styles.scenarioNote}>{'note' in a ? a.note : 'Учебный пример: исходные очки и множитель уже известны. Здесь не рассчитываются критерии назначения множителя.'}</p>
    </fieldset>
    <FAQ entries={LINE_PERFORMANCE_DETAILS} />
  </>;
}
function Compensation() {
  const [kind, setKind] = useState(1);
  const [index, setIndex] = useState(0);
  const e = LINE_COMPENSATION[index] ?? LINE_COMPENSATION[0];
  const dice = kind === 1;
  return <>
    <fieldset className={styles.scenario}><legend>Разобрать пример</legend>
      <Choices choices={['Компенсация очков','Компенсационные кубики']} selected={kind} onSelect={setKind} label="Виды компенсации" />
      {dice && <><Choices choices={LINE_COMPENSATION.map(s => s.name)} selected={index} onSelect={setIndex} label="Сценарии дистанции" />
        <Ledger values={[[e.predictions,'Прогнозы'],[e.gap,'Отставание'],[e.bank,'Кубиков в банке']]} /></>}
      <div className={styles.compOut} role="status"><div><strong>{dice ? e.result : 'В модели: бонус к выполненным действиям'}</strong>
        <small>{dice ? e.explanation : 'Действия, которые игрок уже выполнил, могут получить дополнительный бонус в расчётной модели. Пропущенная активность сама по себе очков не даёт.'}</small></div>
      </div>
    </fieldset>
    <FAQ entries={dice ? LINE_DICE_DETAILS : LINE_POINTS_DETAILS} />
  </>;
}
function Badge({ file, name }: { file: string; name: string }) {
  return <figure><img src={`${ART}/badges/${file}.webp`} alt="" loading="lazy" decoding="async" width="256" height="256" /><figcaption>{name}</figcaption></figure>;
}
function Badges({ onClose }: { onClose: () => void }) {
  const [set, setSet] = useState(0);
  return <>
    <div className={styles.badges}>{LINE_BADGES.map(([file, name]) => <Badge key={file} file={file} name={name} />)}</div>
    <fieldset className={styles.scenario}><legend>Развитие эмблемы</legend>
      <Choices choices={['Матч жизни','Коллекционер']} selected={set} onSelect={setSet} label="Серия эмблем" />
      <div className={styles.badges}>{['I','II','III','IV'].slice(0, set === 0 ? 3 : 4).map((lvl, i) => <Badge key={lvl} file={`${set === 0 ? 'match' : 'collector'}_${i+1}`} name={`${lvl} уровень`} />)}</div>
    </fieldset>
    <Link href="/achievements" className={styles.action} onClick={onClose}>Открыть Зал трофеев <span aria-hidden="true">↗</span></Link>
  </>;
}
function Visual({ id, onClose }: { id: keyof typeof LINE_VISUALS; onClose: () => void }) {
  const v = LINE_VISUALS[id];
  return <><figure className={styles.visual}><img src={`${ART}/shots/${v.image}.webp`} alt={v.alt} decoding="async" loading="lazy" width="1366" height="768" /><figcaption>{v.caption}</figcaption></figure>
    <div className={styles.actions}>{v.links.map(([text, path]) => <Link key={path} href={path} className={styles.action} onClick={onClose}>{text}<span aria-hidden="true">↗</span></Link>)}</div></>;
}

export function LineOfFieldPresentation({ update, onClose, trailerFromGesture = true }: { update: GameUpdate; onClose: () => void; trailerFromGesture?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const featureTitle = useRef<HTMLHeadingElement>(null);
  const editorial = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<'trailer'|'presentation'>('trailer');
  const [manualTrailer, setManualTrailer] = useState(trailerFromGesture);
  const [id, setId] = useState<LineChapterId>('performance');
  const [focusFeature, setFocusFeature] = useState(false);
  const chapter = LINE_CHAPTERS.find(c => c.id === id) ?? LINE_CHAPTERS[0];

  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    if (!node) return;
    if (!node.open) node.showModal();
    closeButton.current?.focus();
    return () => {
      if (node.open) node.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll: true});
    };
  }, []);
  useEffect(() => {
    viewport.current?.scrollTo({ top: 0, behavior: 'instant' });
    closeButton.current?.focus({preventScroll: true});
  }, [phase]);
  useEffect(() => {
    if (!focusFeature) return;
    featureTitle.current?.focus({preventScroll: true});
    if (matchMedia('(max-width:720px)').matches) featureTitle.current?.scrollIntoView({block:'start', behavior:'instant'});
  }, [id, focusFeature]);

  return <dialog ref={dialog} className={styles.dialog} data-update-presentation data-line-of-field data-theme={update.theme}
      aria-labelledby={phase === 'trailer' ? 'release-trailer-title' : 'release-title'}
      onCancel={e => { e.preventDefault(); if (phase === 'trailer') setPhase('presentation'); else onClose(); }}>
    <header className={styles.mast}>
      <div className={styles.mastIn}><span className={styles.brand}><RaceMark /><b>FOOTBALL<span>RACE</span></b></span><i className={styles.mastSep} />
        <span>Что нового</span>
        {update.publication !== 'published' && <span className={styles.mastLabel}><span>Демонстрационный выпуск</span><span className={styles.demoShort}>Демо</span></span>}
        <button ref={closeButton} type="button" className={styles.close} onClick={onClose} aria-label="Закрыть обновление">×</button>
      </div>
    </header>
    <div ref={viewport} className={styles.viewport}>
      {phase === 'trailer' ? <Trailer autoTry={manualTrailer} onDone={() => setPhase('presentation')} /> : <>
        <section className={styles.hero}>
          <picture className={styles.key}><source media="(max-width:720px)" srcSet={ART + '/a-mobile.webp'} /><img src={update.cover.src} alt="" decoding="async" /></picture>
          <div className={`${styles.wrap} ${styles.heroContent}`}>
            <p className={styles.eyebrow}>Большое обновление</p>
            <h1 id="release-title">Competitive<br />Balance <em>2.0</em></h1>
            <p>Матч не заканчивается<br />финальным свистком.</p>
            <div className={styles.actions}>
              <button type="button" className={`${styles.action} ${styles.primary}`} onClick={() => editorial.current?.scrollIntoView({ block: 'start', behavior: matchMedia(reducedQuery).matches ? 'instant' : 'smooth' })}>Что меняется <span aria-hidden="true">↓</span></button>
              <button type="button" className={styles.action} onClick={() => { setManualTrailer(true); setPhase('trailer'); }}><span aria-hidden="true">▶</span> Смотреть трейлер</button>
            </div>
          </div>
          <div className={`${styles.wrap} ${styles.heroCaption}`}><span>FootballRace / The next era</span><span>01 / Линия поля</span></div>
        </section>
        <section className={`${styles.wrap} ${styles.editorial}`} ref={editorial}>
          <div className={styles.sectionTop}><div><p className={styles.eyebrow}>Путеводитель по обновлению</p><h2>От поля до таблицы</h2></div><p>Разберите начисление за выступление, откройте матч-центр или изучите одиннадцать игроков Команды недели.</p></div>
          <div className={styles.editorialGrid}>
            <nav className={styles.chapterNav} aria-label="Главы обновления">{LINE_CHAPTERS.map((c, i) => <button key={c.id} type="button" aria-current={c.id === id ? 'true' : undefined} onClick={() => { setFocusFeature(true); setId(c.id); }}><small>{String(i + 1).padStart(2,'0')}</small><span>{c.name}</span></button>)}</nav>
            <article key={id} className={styles.feature} style={{'--theme':chapter.theme} as CSSProperties}>
              <header className={styles.featureTitle}><div><p className={styles.cardKicker}>{chapter.kicker}</p><h2 ref={featureTitle} tabIndex={-1}>{chapter.title}</h2></div><span className={styles.stamp}>{chapter.badge}</span></header>
              <p className={styles.dek}>{chapter.lead}</p>
              {id === 'performance' ? <Performance /> : id === 'compensation' ? <Compensation /> : id === 'badges' ? <Badges onClose={onClose} /> : <Visual id={id} onClose={onClose} />}
            </article>
          </div>
        </section>
        <footer className={`${styles.wrap} ${styles.foot}`}><span><b>FootballRace</b> · Competitive Balance 2.0</span><span>Учебные примеры не меняют игровой прогресс.</span></footer>
      </>}
    </div>
  </dialog>;
}
