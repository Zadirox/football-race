'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { acquireRewardCinematicAudio, isMuted, setMuted, subscribeMuted } from '../../lib/audio';
import type { GameUpdate, UpdateMedia } from '../../lib/game/update-release-state';
import { createWinterImmersionAudio, type ImmersionCue } from '@/lib/winter-capital/immersion-audio';
import { journalStationAt, LETTER_BEATS, nextLetterStep, type JournalLetterStep } from './journal-view';
import styles from './update-presentation.module.css';
import { LINE_OF_FIELD_ID, LineOfFieldPresentation } from './LineOfFieldPresentation';

const routePoints = [[23,23],[98,34],[175,19],[251,30],[329,21],[404,34],[482,20],[555,29]] as const;
const roman = ['I','II','III','IV','V','VI','VII','VIII'];
const artRoot = '/art/winter-journal';
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const LINE_TRAILER_SRC = '/assets/art7/trailer/footballrace-art77-trailer-web.mp4';
const LINE_TRAILER_POSTER = '/assets/art7/trailer/footballrace-art77-poster.webp';

function isLineOfField(update: GameUpdate) {
  return update.id === LINE_OF_FIELD_ID || update.theme === 'matchday';
}

function FrostMark({ className }: { className?: string }) {
  return <svg viewBox="0 0 56 56" className={className} aria-hidden="true">
    <path d="M28 3 48 14 48 40 28 53 8 40 8 14Z M28 7 44 17V38L28 48 12 38V17Z" fill="none" stroke="currentColor" />
    <path d="M28 13v30m-13-22 26 15m-26 0 26-15m-17-2 4 4 4-4m-8 19 4-4 4 4m-17-12 5-1-1-5m17 16-1-5 5-1m-21 7 1-5-5-1m25-5-5-1 1-5" fill="none" stroke="currentColor" strokeLinecap="round" />
  </svg>;
}

function ModelArtwork({ media }: { media: UpdateMedia & { model: string } }) {
  const host = useRef<HTMLDivElement>(null);
  const control = useRef<{ reset(): void; turn(direction: number): void } | null>(null);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const node = host.current;
    if (!node || !('IntersectionObserver' in window)) return;
    let stopped = false;
    let dispose: (() => void) | undefined;
    const visibility = new IntersectionObserver(items => {
      if (!items.some(item => item.isIntersecting)) return;
      visibility.disconnect();
      void import('./update-model').then(module => {
        if (stopped) return;
        const exhibit = module.mountUpdateModel(node, media.model, ready => { if (!stopped) setAvailable(ready); });
        if (!exhibit) return;
        control.current = exhibit;
        dispose = exhibit.dispose;
      }).catch(() => { /* Keep the originally approved poster. */ });
    }, { rootMargin: '100px 0px' });
    visibility.observe(node);
    return () => { stopped = true; visibility.disconnect(); dispose?.(); control.current = null; };
  }, [media.model]);
  return <div className={styles.exhibit}>
    <div ref={host} className={styles.model} data-update-model>
      <span className={styles.plinth} aria-hidden="true" />
      <img alt={media.alt} src={media.src} loading="lazy" decoding="async" />
    </div>
    <div className={styles.exhibitControls} aria-label="Управление экспонатом">
      <span>{available ? 'Потяни, чтобы повернуть' : 'Иллюстрация'}</span>
      {available && <>
        <button type="button" onClick={()=>control.current?.turn(-1)} aria-label="Повернуть влево">‹</button>
        <button type="button" onClick={()=>control.current?.turn(1)} aria-label="Повернуть вправо">›</button>
        <button type="button" onClick={()=>control.current?.reset()} aria-label="Вернуть исходный ракурс">↺</button>
      </>}
    </div>
  </div>;
}

function Artwork({ media, onError, live = false, cover = false }: {
  media: UpdateMedia; onError?: () => void; live?: boolean; cover?: boolean;
}) {
  const art = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  useEffect(() => {
    const node = art.current;
    if (!node || !live || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      node.dataset.lit = entries.some(entry => entry.isIntersecting) && !document.hidden ? 'true' : 'false';
    }, { threshold: .12 });
    const pause = () => { if (document.hidden) node.dataset.lit = 'false'; else { observer.unobserve(node); observer.observe(node); } };
    observer.observe(node);
    document.addEventListener('visibilitychange', pause);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pause);
      cancelAnimationFrame(frame.current);
    };
  }, [live]);
  if (media.model) return <ModelArtwork media={{ ...media, model: media.model }} />;
  if (media.type === 'video') return <video src={media.src} aria-label={media.alt} controls playsInline preload={media.preload ?? 'none'} poster={media.poster} style={{width:'100%',height:'100%',objectFit:'cover',display:'block',borderRadius:'inherit'}} />;
  function shift(event: PointerEvent<HTMLDivElement>) {
    if (!live || event.pointerType !== 'mouse' || reducedMotion()) return;
    const node = event.currentTarget;
    const box = node.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => { node.style.setProperty('--shift-x', `${x * 12}px`); node.style.setProperty('--shift-y', `${y * 9}px`); });
  }
  return <div ref={art} className={styles.artwork} data-living-art={live || undefined} onPointerMove={shift}
    onPointerLeave={event => {
      cancelAnimationFrame(frame.current);
      event.currentTarget.style.removeProperty('--shift-x');
      event.currentTarget.style.removeProperty('--shift-y');
    }}>
    <img src={media.src} alt={media.alt} loading={cover ? 'eager' : 'lazy'} fetchPriority={cover ? 'high' : undefined}
      decoding="async" onError={onError} />
    {live && <div className={styles.weather} aria-hidden="true"><i /><i /><i /></div>}
  </div>;
}

function SecretLetter({ cue }: { cue: (sound: ImmersionCue) => void }) {
  const [step, setStep] = useState<JournalLetterStep>('sealed');
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLQuoteElement>(null);
  const status = useRef<JournalLetterStep>('sealed');
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { if (step === 'read') note.current?.focus({ preventScroll: true }); }, [step]);
  const advance = () => {
    const old = status.current;
    const next = nextLetterStep(old, reducedMotion());
    if (old === next) return;
    status.current = next;
    setStep(next);
    if (old === 'sealed') cue('envelope');
    if (old === 'read') { cue('wood'); button.current?.focus(); }
    if (old === 'held') {
      cue('seal-break');
      if (next === 'read') return;
      timers.current.push(window.setTimeout(() => cue('document'), LETTER_BEATS.extract));
      timers.current.push(window.setTimeout(() => {
        status.current = 'read';
        setStep('read');
        timers.current = [];
      }, LETTER_BEATS.ready));
    }
  };
  return <div className={styles.letter} data-letter-stage={step}>
    <div className={styles.letterDesk} aria-hidden="true">
      <div className={styles.envelope}>
        <img src={artRoot + '/envelope-body.webp'} alt="" loading="lazy" decoding="async" />
        <img src={artRoot + '/envelope-note.webp'} className={styles.noteProp} alt="" loading="lazy" decoding="async" />
        <img src={artRoot + '/envelope-flap.webp'} className={styles.flap} alt="" loading="lazy" decoding="async" />
        <img src={artRoot + '/envelope-seal.webp'} className={styles.seal} alt="" loading="lazy" decoding="async" />
      </div>
    </div>
    <blockquote ref={note} id="journal-letter-note" className={styles.letterText} hidden={step !== 'read'} tabIndex={-1}>
      <p>Привет!</p>
      <p>Я тут уже несколько дней пытаюсь разобраться, что происходит в этом городе.</p>
      <p>Вчера решил просто прогуляться перед матчем. В итоге пропустил весь первый тайм.</p>
      <p>Если найдёшь что-нибудь интересное, остальным сразу не рассказывай. Пусть тоже помучаются.</p>
      <p>С наступающим!</p>
      <cite>P. S. Я до сих пор не уверен, что нашёл всё.</cite>
    </blockquote>
    <button ref={button} className={styles.letterControl} type="button" onClick={advance} aria-expanded={step === 'read'}
      aria-controls="journal-letter-note" aria-disabled={step === 'unfolding'}>
      {{ sealed: 'Взять конверт', held: 'Вскрыть печать', unfolding: 'Письмо раскрывается…', read: 'Сложить письмо' }[step]}
      <span aria-hidden="true"> {step === 'read' ? '↶' : '↗'}</span>
    </button>
  </div>;
}

function TrailerIntro({ onDone }: { onDone: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    // Autoplay muted is allowed by browsers; user can unmute via controls.
    v.muted = true;
    const p = v.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => { setNeedsPlay(true); });
    }
  }, []);

  const finish = useCallback(() => {
    const v = videoRef.current;
    if (v) { try { v.pause(); } catch { /* ignore */ } }
    onDone();
  }, [onDone]);

  return <div className={styles.trailerIntro} data-trailer-intro>
    <div className={styles.trailerIntroHead}>
      <p className={styles.trailerIntroEyebrow}>COMPETITIVE BALANCE 2.0</p>
      <h2 className={styles.trailerIntroTitle}>Линия поля</h2>
      <p className={styles.trailerIntroLead}>Сначала трейлер обновления. После просмотра откроется интерактивная презентация.</p>
    </div>
    <div className={styles.trailerStage}>
      <video
        ref={videoRef}
        className={styles.trailerVideo}
        src={LINE_TRAILER_SRC}
        poster={LINE_TRAILER_POSTER}
        controls
        playsInline
        preload="metadata"
        onEnded={() => { setEnded(true); finish(); }}
      />
    </div>
    <div className={styles.trailerActions}>
      {needsPlay && <button type="button" className={styles.primary} onClick={() => {
        const v = videoRef.current;
        if (!v) return;
        v.muted = false;
        void v.play().then(() => setNeedsPlay(false)).catch(() => {
          v.muted = true;
          void v.play().then(() => setNeedsPlay(false)).catch(() => {});
        });
      }}>Смотреть трейлер</button>}
      <button type="button" className={styles.secondaryAction} onClick={finish}>{ended ? 'К презентации' : 'Пропустить трейлер'}</button>
      <button type="button" className={styles.secondaryAction} onClick={() => {
        const v = videoRef.current;
        if (!v) return;
        if (v.requestFullscreen) { void v.requestFullscreen().catch(() => {}); }
      }}>На весь экран</button>
    </div>
    <p className={styles.trailerHint}>Звук включается в плеере. Если браузер блокирует автозапуск, нажмите «Смотреть трейлер».</p>
  </div>;
}

export function UpdatePresentation(props: { update: GameUpdate; onClose: () => void; trailerFromGesture?: boolean }) {
  // The actual server-resolved release uses ART-7; the journal keeps its winter presentation.
  return props.update.id === LINE_OF_FIELD_ID
    ? <LineOfFieldPresentation {...props} />
    : <JournalPresentation {...props} />;
}

function JournalPresentation({ update, onClose }: { update: GameUpdate; onClose: () => void }) {
  const lineMode = isLineOfField(update);
  const [phase, setPhase] = useState<'trailer' | 'presentation'>(lineMode ? 'trailer' : 'presentation');
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const sound = useRef<ReturnType<typeof createWinterImmersionAudio> | null>(null);
  const targetChapter = useRef<{ id: string; until: number } | null>(null);
  const raf = useRef(0);
  const [missingArt, setMissingArt] = useState<ReadonlySet<string>>(new Set());
  const effective = (item: UpdateMedia) => missingArt.has(item.src) && item.fallback ? item.fallback : item;
  const markMissing = (src: string) => setMissingArt(previous => previous.has(src) ? previous : new Set([...previous, src]));
  const cover = effective(update.cover);
  const [chapter, setChapter] = useState('cover');
  const [exhibitIndex, setExhibitIndex] = useState(0);
  const [visited, setVisited] = useState<ReadonlySet<string>>(new Set());
  const [playing, setPlaying] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const playingRef = useRef(false);
  const startingRef = useRef(false);
  const cue = useCallback((soundName: ImmersionCue) => { if (playingRef.current) void sound.current?.cue(soundName); }, []);
  const stop = useCallback(() => {
    playingRef.current = false;
    sound.current?.dispose();
    sound.current = null;
    setPlaying(false);
  }, []);
  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    if (!node) return;
    if (!node.open) node.showModal();
    // Do not acquire reward cinematic/game music during line-of-field trailer-first.
    const releaseMusic = lineMode ? () => {} : acquireRewardCinematicAudio();
    closeButton.current?.focus();
    const syncMute = () => {
      try {
        const muted = isMuted();
        setSoundBlocked(muted);
        if (muted && playingRef.current) stop();
      } catch { /* No audio by default. */ }
    };
    syncMute();
    const removeMuteListener = subscribeMuted(syncMute);
    const pauseOnHide = () => { if (document.hidden && playingRef.current) stop(); };
    document.addEventListener('visibilitychange', pauseOnHide);
    return () => {
      document.removeEventListener('visibilitychange', pauseOnHide);
      removeMuteListener();
      cancelAnimationFrame(raf.current);
      stop();
      releaseMusic();
      if (node.open) node.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  }, [stop, lineMode]);
  const close = () => { stop(); onClose(); };
  const measure = () => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const frame = viewport.current;
      if (!frame) return;
      const nodes = [...frame.querySelectorAll<HTMLElement>('[data-release-section]')];
      const id = journalStationAt(nodes.map(node => ({id: node.dataset.releaseSection!, top: node.getBoundingClientRect().top})),
        frame.getBoundingClientRect().top, frame.clientHeight, frame.scrollHeight-frame.scrollTop-frame.clientHeight);
      if (targetChapter.current && targetChapter.current.id !== id && performance.now() < targetChapter.current.until) return;
      targetChapter.current = null;
      setChapter(id);
      if (id !== 'cover') setVisited(previous => previous.has(id) ? previous : new Set([...previous, id]));
    });
  };
  const go = (id: string) => {
    const frame = viewport.current;
    const node = frame?.querySelector<HTMLElement>('#release-'+CSS.escape(id));
    if (!node || !frame) return;
    const offset = node.getBoundingClientRect().top - frame.getBoundingClientRect().top + frame.scrollTop;
    const previousIndex = update.sections.findIndex(section => section.id === chapter);
    const targetIndex = update.sections.findIndex(section => section.id === id);
    if (previousIndex !== targetIndex) cue(previousIndex === -1 ? 'journal-open' : targetIndex > previousIndex ? 'page-turn-1' : 'page-turn-2');
    setChapter(id);
    if (id !== 'cover') setVisited(previous => previous.has(id) ? previous : new Set([...previous, id]));
    targetChapter.current = { id, until: performance.now()+900 };
    frame.scrollTo({ top: offset, behavior: reducedMotion() ? 'instant' : 'smooth' });
    measure();
  };
  const journalOpenCued = useRef(false);
  const startSound = useCallback(async (allowUnmute = false): Promise<boolean> => {
    if (lineMode) return false; // no background music in line-of-field presentation
    if (playingRef.current) {
      const ok = await sound.current?.loop('winter-bed');
      return Boolean(ok || sound.current?.isPlaying('winter-bed'));
    }
    if (startingRef.current) return false;
    startingRef.current = true;
    try {
      try {
        if (isMuted()) {
          if (!allowUnmute) { setSoundBlocked(true); return false; }
          setMuted(false);
        }
      } catch { return false; }
      sound.current = createWinterImmersionAudio();
      const bedOk = await sound.current.loop('winter-bed');
      if (!bedOk) {
        sound.current.dispose();
        sound.current = null;
        playingRef.current = false;
        setPlaying(false);
        setSoundBlocked(false);
        return false;
      }
      playingRef.current = true;
      setPlaying(true);
      setSoundBlocked(false);
      if (!journalOpenCued.current) {
        journalOpenCued.current = true;
        void sound.current.cue('journal-open');
      }
      return true;
    } catch {
      playingRef.current = false;
      setPlaying(false);
      return false;
    } finally {
      startingRef.current = false;
    }
  }, [lineMode]);
  const toggleSound = () => {
    if (playingRef.current) { stop(); return; }
    void startSound(true);
  };
  useEffect(() => {
    if (lineMode) return;
    let active = true;
    const tryStart = () => {
      if (!active) return;
      try { if (isMuted()) return; } catch { return; }
      void startSound(false);
    };
    tryStart();
    const unlock = (event: Event) => {
      if (!active) return;
      const target = event.target;
      if (target instanceof Element && target.closest('[data-journal-sound-toggle]')) return;
      if (playingRef.current) {
        void sound.current?.loop('winter-bed');
        return;
      }
      try { if (isMuted()) return; } catch { return; }
      void startSound(false);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      active = false;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, [startSound, lineMode]);
  useEffect(() => {
    if (lineMode || !playing) return;
    if (chapter === 'city') void sound.current?.loop('city-night');
    else sound.current?.stopLoop('city-night');
  }, [chapter, playing, lineMode]);

  const currentIndex = update.sections.findIndex(section => section.id === chapter);
  const clearTarget = () => { targetChapter.current = null; };
  const stations = update.sections.slice(0, routePoints.length);
  const title = update.title;

  return <dialog ref={dialog} className={styles.dialog} data-update-presentation data-theme={update.theme} data-winter-edition={update.id === 'winter-capital-2026' || undefined}
    onCancel={event => {event.preventDefault(); close();}} aria-labelledby={lineMode && phase === 'trailer' ? 'release-trailer-title' : 'release-title'}>
    <div className={styles.toolbar}>
      <button className={styles.mark} type="button" onClick={() => { if (lineMode && phase === 'trailer') return; go('cover'); }} aria-label={lineMode ? 'Обновление FootballRace' : 'Обложка журнала'}>
        <FrostMark /><span>{lineMode ? <>FOOTBALLRACE<br />LINE OF FIELD</> : <>ФУТБОЛЬНЫЙ<br />АЛЬМАНАХ</>}</span>
      </button>
      {lineMode ? <div className={styles.route} aria-hidden="true"><span className={styles.compactLabel}>Competitive Balance 2.0</span></div> : <nav className={styles.route} aria-label="Зимний маршрут чтения">
        <svg viewBox="0 0 578 46" preserveAspectRatio="none" className={styles.routeLine} aria-hidden="true">
          <path d="M23 23C51 4 71 41 98 34S145 10 175 19 220 43 251 30 302 11 329 21 372 42 404 34 454 11 482 20 528 37 555 29" />
          <path data-route-progress d="M23 23C51 4 71 41 98 34S145 10 175 19 220 43 251 30 302 11 329 21 372 42 404 34 454 11 482 20 528 37 555 29"
            pathLength="7" style={{'--route-length': Math.max(0, currentIndex)} as CSSProperties} />
        </svg>
        <ol>
          {stations.map((station, index) => <li key={station.id} style={{'--route-x': (routePoints[index]![0]/578*100)+'%', '--route-y': (routePoints[index]![1]/46*100)+'%'} as CSSProperties}>
            <button type="button" onClick={() => go(station.id)} aria-current={chapter === station.id ? 'step' : undefined}
              data-visited={visited.has(station.id) || undefined} aria-label={`${roman[index]}. ${station.title}`} title={station.title}
              ><span>{roman[index]}</span></button>
          </li>)}
        </ol>
      </nav>}
      {!lineMode && <label className={styles.chapterPicker}><span className={styles.sr}>Раздел обновления</span>
        <select value={chapter} onChange={event => go(event.target.value)}>
          <option value="cover">Обложка</option>
          {update.sections.map(section => <option key={section.id} value={section.id}>{section.title}</option>)}
        </select>
      </label>}
      <div className={styles.actions}>
        {!lineMode && <button type="button" data-journal-sound-toggle="true" onClick={toggleSound} aria-pressed={playing}
          aria-label={playing ? 'Звук включён' : 'Звук выключен'}
          title={soundBlocked && !playing ? 'Звук выключен в настройках игры — нажмите, чтобы включить' : 'Звуковое оформление журнала'}>
          <span aria-hidden="true">{playing ? '♫' : '♩'}</span><b>Звук</b><span className={styles.sr}>{playing ? ' включён' : ' выключен'}</span>
        </button>}
        {lineMode && phase === 'presentation' && <button type="button" onClick={() => setPhase('trailer')}>Смотреть трейлер</button>}
        <button ref={closeButton} type="button" onClick={close} aria-label="Закрыть"><b>Закрыть</b><span aria-hidden="true">×</span></button>
      </div>
    </div>

    {lineMode && phase === 'trailer' ? <div className={styles.viewport} tabIndex={0} aria-label="Трейлер обновления">
      <div className={styles.trailerIntroWrap}>
        <TrailerIntro onDone={() => setPhase('presentation')} />
      </div>
    </div> : <div ref={viewport} className={styles.viewport} onScroll={measure} onWheel={clearTarget} onTouchStart={clearTarget}
      onKeyDown={event => { if (['PageDown','PageUp','Home','End','ArrowDown','ArrowUp',' '].includes(event.key)) clearTarget(); }}
      tabIndex={0} aria-label="Презентация обновления">
      <header id="release-cover" className={styles.hero}>
        <figure className={styles.heroVista}><Artwork media={cover} cover live={!lineMode} onError={() => markMissing(update.cover.src)} />
          {cover.credit && <figcaption>{cover.credit}</figcaption>}</figure>
        <div className={styles.heroTitle}>
          <div className={styles.heroSeal}><FrostMark /><span>{lineMode ? <>COMPETITIVE BALANCE 2.0<br />ЛИНИЯ ПОЛЯ</> : <>ВЫПУСК № 02<br />ЗИМНЯЯ СТОЛИЦА</>}</span></div>
          <p>{update.label}</p>
          <h1 id="release-title">{title}</h1>
          <p className={styles.heroIntro}>{update.intro ?? ''}</p>
          <button type="button" className={styles.primary} onClick={() => go(update.sections[0]?.id ?? '')}>Смотреть, что нового <span aria-hidden="true">↘</span></button>
        </div>
      </header>
      {update.sections.map((section, index) => <section key={section.id} id={'release-'+section.id} data-release-section={section.id}
        data-layout={section.layout} className={styles.section} aria-labelledby={'release-heading-'+section.id}>
        <div className={styles.story}>
          <p className={styles.eyebrow}><span aria-hidden="true">{roman[index]}</span>{section.eyebrow.replace(/^\d+\s*\/\s*/, '')}</p>
          <h2 id={'release-heading-'+section.id}>{section.title}</h2>
          {section.paragraphs.map(line => <p key={line}>{line}</p>)}
          {section.layout==='end' && <button type="button" className={styles.primary} onClick={close}>Вернуться к игре <span aria-hidden="true">↗</span></button>}
        </div>
        {!lineMode && section.layout === 'locker' && <ul className={styles.categoryIndex} aria-label="Категории персонализации">
          {['Фишки', 'Кубики', 'Трейлы', 'Ауры'].map((name, plate) => <li key={name}><span aria-hidden="true">{String(plate+1).padStart(2,'0')}</span>{name}</li>)}
        </ul>}
        {!lineMode && section.id === 'secrets' && <SecretLetter cue={cue} />}
        {!!section.media?.length && <div className={styles.media}>
          {!lineMode && section.id === 'rewards' ? <>
            <div className={styles.figureExhibits}>
              {(() => {
                const exhibits = section.media.filter(item => item.model);
                const item = exhibits[exhibitIndex];
                return item && <><figure key={item.src}><Artwork media={item} />
                  {item.credit && <figcaption>{item.credit}</figcaption>}</figure>
                  <div className={styles.exhibitSwitch} aria-label="Выбрать экспонат">
                    {exhibits.map((model, number) => <button key={model.src} type="button" aria-pressed={exhibitIndex === number} onClick={() => {
                      if (exhibitIndex !== number) cue('wood');
                      setExhibitIndex(number);
                    }}>{number === 0 ? 'Пак повышения' : 'Чемодан'}</button>)}
                  </div></>;
              })()}
            </div>
            {section.media.filter(item=>!item.model).map(item => {
              const asset = effective(item);
              return <figure key={item.src}><Artwork media={asset} onError={item.fallback ? () => markMissing(item.src) : undefined} />
                {asset.credit && <figcaption>{asset.credit}</figcaption>}</figure>;
            })}
          </> : section.media.map(item => {
            const asset = effective(item);
            return <figure key={item.src}><Artwork media={asset} live={!lineMode} onError={item.fallback ? () => markMissing(item.src) : undefined} />
              {asset.credit && <figcaption>{asset.credit}</figcaption>}</figure>;
          })}
        </div>}
      </section>)}
    </div>}
  </dialog>;
}
