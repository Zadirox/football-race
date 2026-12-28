'use client';

import { remainingLabel } from '@/lib/ui/matchday-clock';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import styles from './season-header.module.css';
import { armWinterTabAudio, cancelWinterTabAudio, commitWinterTabAudio, isPlainTabInput, observeWinterTabAudioMix } from '@/lib/ui/winter-tab-audio';
import { signOutAction } from '@/lib/auth/actions';
import { getUnopenedPacksCountAction } from '@/lib/actions/cards';
import { AchievementsBadge } from '@/components/achievements/AchievementsBadge';
import { GameUpdateEntry } from '@/components/game-updates/GameUpdateEntry';
import type { VisibleGameUpdate } from '@/lib/game/update-release-state';
import { CardBonusReportsBadge } from '@/components/cards/CardBonusReportsBadge';
import type { MeView } from '@/lib/types';

type HeaderProps = {
  me: MeView | null;
  meAvatarUrl?: string | null;
  /** Конец игрового дня по МСК; null — день ещё не собран. */
  closesAt: string | null;
  initialTime: number;
  demo: boolean;
  cardsEnabled?: boolean;
  gameUpdateReleases: readonly VisibleGameUpdate[];
  /** Explicit isolated no-database presentation; never a published release. */
  demoGameUpdates?: boolean;
  achievementsEnabled?: boolean;
  achievementActivity?: string;
  /** Deprecated: badge count is fetched client-side to avoid layout DB load. */
  unopenedPacks?: number;
  secretWishEnabled?: boolean;
};

type Tab = { href: string; label: string; icon: string; adminOnly?: boolean };

const LEFT_TABS: Tab[] = [
  { href: '/effects', label: 'Эффекты', icon: '◈' },
  { href: '/rules', label: 'Правила', icon: '☰' },
  { href: '/collection', label: 'Коллекция', icon: '🃏' },
  { href: '/lineups', label: 'Составы', icon: '▦' },
  { href: '/achievements', label: 'Достижения', icon: '🏅' },
  { href: '/secret-wish', label: 'Новогоднее чудо 2027', icon: '✉' },
];

const RIGHT_TABS: Tab[] = [
  { href: '/matches', label: 'Матчи', icon: '⚽' },
  { href: '/predictions', label: 'Прогнозы', icon: '✎' },
  { href: '/analytics', label: 'Аналитика', icon: '◎' },
  { href: '/ratings', label: 'Рейтинги', icon: '▲' },
  { href: '/participants', label: 'Участники', icon: '☺' },
  { href: '/admin', label: 'Админка', icon: '⚙', adminOnly: true },
];

const iconLines:Record<string,string>={
 '/effects':'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3Z', '/rules':'M5 4h14v16H5z M8 8h8m-8 4h8m-8 4h5',
 '/secret-wish':'M3 6h18v13H3z M3 6l9 7 9-7 M12 2v3',
 '/collection':'M7 3h12v15H7z M5 7H3v14h12v-1', '/lineups':'M3 4h18v16H3z M12 4v16 M3 9h3v6H3m18-6h-3v6h3',
 '/achievements':'M8 3h8v8a4 4 0 0 1-8 0z M8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 3v5m-4 0h8',
 '/matches':'M4 5h16v13H4z M8 9v5m4-5v5m4-5v5', '/predictions':'M5 19l3-1L19 7l-3-3L5 15z M4 21h16',
 '/analytics':'M3 3v18h18 M7 16l4-6 4 3 5-8', '/ratings':'M3 20h18 M5 20v-6h4v6m1 0V5h4v15m1 0V9h4v11', '/participants':'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 20v-2c0-3 4-5 7-5s7 2 7 5v2z',
 '/admin':'M12 3 4 7v5c0 4 4 7 8 9 4-2 8-5 8-9V7z M9 12l2 2 4-4'
};
function LeagueNavIcon({tab}:{tab:string}){
 const path=iconLines[tab];return path?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>:null;
}

// This lane is owned by a portal from the independently streamed map.
function markMapChapterSlot(node: HTMLDivElement | null) {
  node?.setAttribute('data-map-chapter-ready', '');
}

export function Header({ me, meAvatarUrl, initialTime, closesAt, demo, cardsEnabled, gameUpdateReleases, demoGameUpdates = false, achievementsEnabled, achievementActivity, secretWishEnabled = false }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const previousAudioPath = useRef(pathname);
  useEffect(() => observeWinterTabAudioMix(), []);
  useEffect(() => {
    commitWinterTabAudio(previousAudioPath.current, pathname);
    previousAudioPath.current = pathname;
  }, [pathname]);
  const compactMenu=useRef<HTMLDetailsElement>(null);
  const menuRoot=useRef<HTMLDivElement>(null);
  const header=useRef<HTMLElement>(null);
  const menuId=useId();
  useEffect(()=>{if(compactMenu.current)compactMenu.current.open=false;},[pathname]);
  useEffect(()=>{
    const element=header.current, shell=element?.closest<HTMLElement>('.app-shell');
    if(!element||!shell)return;
    const measure=()=>shell.style.setProperty('--map-topbar-h',`${Math.ceil(element.getBoundingClientRect().height)}px`);
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(element);
    return()=>{observer.disconnect();shell.style.removeProperty('--map-topbar-h');};
  },[]);
  useEffect(()=>{
    function dismiss(event:PointerEvent){
      if(compactMenu.current?.open&&event.target instanceof Node&&!menuRoot.current?.contains(event.target))compactMenu.current.open=false;
    }
    document.addEventListener('pointerdown',dismiss);
    return ()=>document.removeEventListener('pointerdown',dismiss);
  },[]);
  const [now, setNow] = useState<string | null>(null);
  const [packNoticeCount, setPackNoticeCount] = useState(0);

  useEffect(() => {
    // Use the same instant on the server and during hydration, even with clock skew.
    const started = performance.now();
    const tick = () => setNow(remainingLabel(closesAt, initialTime + performance.now() - started));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [closesAt, initialTime]);

  useEffect(() => {
    if (!cardsEnabled || !me) {
      setPackNoticeCount(0);
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let followUp = false;
    let lastFetchAt = 0;
    const minIntervalMs = 15000;

    const refresh = async (force = false) => {
      if (cancelled) return;
      if (inFlight) {
        followUp ||= force;
        return;
      }
      const nowMs = Date.now();
      if (!force && nowMs - lastFetchAt < minIntervalMs) return;
      inFlight = true;
      try {
        const count = await getUnopenedPacksCountAction();
        lastFetchAt = Date.now();
        if (!cancelled) setPackNoticeCount(Math.max(0, Number(count) || 0));
      } catch {
        // A temporary network error does not mean the collection is empty.
      } finally {
        inFlight = false;
        if (followUp && !cancelled) {
          followUp = false;
          void refresh(true);
        }
      }
    };

    void refresh(true);
    const onFocus = () => void refresh(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh(false);
    };
    const onPacksChanged = () => void refresh(true);

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('cards:packs-changed', onPacksChanged as EventListener);
    const interval = window.setInterval(() => void refresh(false), 60000);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('cards:packs-changed', onPacksChanged as EventListener);
      window.clearInterval(interval);
    };
  }, [cardsEnabled, me?.profileId]);

  const leftTabs = useMemo(
    () =>
      LEFT_TABS.filter((tab) => {
        if (!cardsEnabled && (tab.href === '/collection' || tab.href === '/lineups')) return false;
        if (!achievementsEnabled && tab.href === '/achievements') return false;
        if (!secretWishEnabled && tab.href === '/secret-wish') return false;
        return true;
      }),
    [achievementsEnabled, cardsEnabled, secretWishEnabled],
  );

  const tabs = useMemo(
    () =>
      RIGHT_TABS.filter((tab) => {
        if (tab.adminOnly && me?.role !== 'admin') return false;
        return true;
      }),
    [me?.role],
  );

  const allowedTabs = useMemo(() => [...leftTabs, ...tabs], [leftTabs, tabs]);
  const [hiddenTabs, setHiddenTabs] = useState<readonly string[]>([]);
  useLayoutEffect(() => {
    const node = header.current;
    if (!node) return;
    let cancelled = false;
    let frame = 0;
    const primaries = [...node.querySelectorAll<HTMLAnchorElement>('[data-primary-tab]')];
    const visible = (link: HTMLAnchorElement) => link.getClientRects().length > 0
      && getComputedStyle(link).visibility !== 'hidden';
    const measure = () => {
      if (cancelled) return;
      const visibleIds = new Set(primaries.filter(visible).map((link) => link.dataset.primaryTab));
      const overflow = allowedTabs.map((item) => item.href).filter((id) => !visibleIds.has(id));
      const docFocus = document.activeElement;
      if (docFocus instanceof HTMLElement && compactMenu.current?.contains(docFocus)) {
        const id = docFocus.dataset.menuTab;
        const moved = primaries.find((link) => link.dataset.primaryTab === id && visible(link));
        if (moved) moved.focus({ preventScroll: true });
        else if (overflow.length === 0) primaries.find(visible)?.focus({ preventScroll: true });
      }
      if (!overflow.length && compactMenu.current) compactMenu.current.open = false;
      setHiddenTabs((prev) => prev.length === overflow.length && prev.every((id, i) => id === overflow[i]) ? prev : overflow);
    };
    const onMeasure = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(onMeasure);
    observer.observe(node);
    for (const link of primaries) observer.observe(link);
    document.fonts?.addEventListener('loadingdone', onMeasure);
    void document.fonts?.ready.then(() => { if (!cancelled) onMeasure(); });
    window.addEventListener('resize', onMeasure);
    return () => {
      cancelled = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.fonts?.removeEventListener('loadingdone', onMeasure);
      window.removeEventListener('resize', onMeasure);
    };
  }, [allowedTabs]);
  const drawerTabs = allowedTabs.filter((item) => hiddenTabs.includes(item.href));

  const closePanel = () => {
    const closeBtn = document.querySelector<HTMLButtonElement>('.panel__close');
    if (closeBtn) {
      closeBtn.click();
      return;
    }
    router.push('/');
  };

  const tab = (item: Tab, inMenu=false) => {
    const active = pathname === item.href;
    const unopenedPacks = packNoticeCount;
    const showPackNotice = item.href === '/collection' && cardsEnabled && unopenedPacks > 0;
    return (
      <Link
        key={item.href}
        href={active ? '/' : item.href}
        prefetch={!inMenu}
        className="tab"
        data-unopened-packs={showPackNotice || undefined}
        data-essential={['/collection','/lineups','/matches','/predictions'].includes(item.href) || undefined}
        data-active={active}
        data-primary-tab={inMenu ? undefined : item.href}
        data-menu-tab={inMenu ? item.href : undefined}
        aria-current={active ? 'page' : undefined}
        aria-label={
          [item.label, showPackNotice ? `Неоткрытых паков: ${unopenedPacks}` : null, active ? 'Закрыть' : null]
            .filter(Boolean).join('. ')
        }
        title={active ? 'Закрыть' : showPackNotice ? `${item.label} · есть неоткрытые паки` : item.label}
        onClick={(event) => {
          if (isPlainTabInput(event)) {
            if (active) cancelWinterTabAudio();
            else armWinterTabAudio(pathname, item.href);
          }
          if(inMenu&&compactMenu.current){
            compactMenu.current.open=false;
            compactMenu.current.querySelector('summary')?.focus({preventScroll:true});
          }
          if (!active || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

          event.preventDefault();
          const holder = document.querySelector<HTMLElement>('.panel-holder');
          const closing = holder?.classList.contains('panel-holder--closing');
          // Во время закрытия игнорируем повторные клики, чтобы не спорить с анимацией.
          if (closing) return;

          // Если вкладка активна по адресу, но панель не найдена, открываем её заново.
          if (!holder) {
            router.push(item.href);
            return;
          }
          closePanel();
        }}
      >
        <span className="tab__icon" aria-hidden="true"><LeagueNavIcon tab={item.href}/></span>
        <span className="tab__label">{item.label}</span>
        {showPackNotice ? (
          <span className={styles.packCount} aria-hidden="true">{unopenedPacks > 99 ? '99+' : unopenedPacks}</span>
        ) : null}
      </Link>
    );
  };

  const hasTools=Boolean(me);
  const hasMenu=drawerTabs.length>0 || hasTools;
  return (
    <header className={styles.strip} data-season-shell ref={header}>
      <div className={styles.left}>
        <div className={styles.menuRoot} ref={menuRoot} data-has-tools={hasTools||undefined}
          onKeyDown={(event)=>{
            if(event.key!=='Escape'||event.defaultPrevented||!compactMenu.current?.open||
              (event.target instanceof Element&&event.target.closest('dialog[open],[aria-modal="true"]')))return;
            event.stopPropagation();
            compactMenu.current.open=false;
            compactMenu.current.querySelector('summary')?.focus();
          }}>
          <details className={styles.more} ref={compactMenu} hidden={!hasMenu}>
            <summary aria-controls={menuId} aria-label={hasTools ? "Меню разделов: ещё, уведомления и обновления" : "Меню разделов: ещё"}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              <span>Ещё</span>
            </summary>
            <nav className={styles.drawer} id={menuId} aria-label="Дополнительные игровые разделы">
              {drawerTabs.map(item=>tab(item,true))}
            </nav>
          </details>
          {hasTools&&<div className={styles.utilities} role="group" aria-label="Уведомления и обновления">
            {me&&<div className={styles.utility}><GameUpdateEntry profileId={me.profileId} releases={gameUpdateReleases} demo={demoGameUpdates}/></div>}
            {achievementsEnabled&&<div className={styles.utility}><AchievementsBadge key={me?.profileId ?? "guest"} enabled isLoggedIn={!!me} activityId={achievementActivity}/></div>}
            {cardsEnabled&&<div className={styles.utility}><CardBonusReportsBadge enabled isLoggedIn={!!me}/></div>}
          </div>}
        </div>
        <nav className={styles.primary} aria-label="Навигация">{leftTabs.map(item=>tab(item))}</nav>
        <div id="map-chapter-slot" ref={markMapChapterSlot} className={styles.chapter}/>
      </div>

      <div className={styles.center}>
        <Link href="/" className={styles.brand} aria-label="Футбольная гонка: на карту сезона"
          onClick={(event) => { if (isPlainTabInput(event)) armWinterTabAudio(pathname, '/'); }}>
          <svg className={styles.crest} viewBox="0 0 40 44" fill="none" aria-hidden="true">
            <path d="M20 2c5 4 11 5 17 6v14c0 9-7 15-17 20C10 37 3 31 3 22V8c6-1 12-2 17-6Z" fill="#162844" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M20 6c4 3 9 4 13 5v11c0 6-5 12-13 16C12 34 7 28 7 22V11c4-1 9-2 13-5Z" stroke="currentColor" opacity=".55"/>
            <circle cx="20" cy="21" r="9" stroke="currentColor"/>
            <path d="m20 16 4 3-2 5h-4l-2-5 4-3Zm0 0v-4m4 7 5-1m-7 6 3 4m-7-4-3 4m1-9-5-1" stroke="currentColor"/>
          </svg>
          <span className={styles.brandText}>
            <span className={styles.brandLogo}>
              Футбольная гонка
            </span>
            <span className={styles.brandTimer}>
              {now ?? remainingLabel(closesAt, initialTime)}
              {demo ? ' · демо' : ''}
            </span>
          </span>
        </Link>
      </div>

      <div className={styles.right}>
        <nav className={styles.primary} aria-label="Разделы">{tabs.map(item=>tab(item))}</nav>
        <div id="map-promotion-slot" ref={markMapChapterSlot} className={styles.promotion}/>
        <div className={styles.actions}>
        {me ? (
          <Link href="/profile/me" className={`icon-btn ${styles.profile}`} title={me.nickname} aria-label={`Мой профиль: ${me.nickname}`}
            onClick={(event) => { if (isPlainTabInput(event)) armWinterTabAudio(pathname, '/profile/me'); }}>
            {meAvatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={meAvatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit', display: 'block' }} />
            ) : (
              me.nickname.slice(0, 1).toUpperCase()
            )}
          </Link>
        ) : (
          <Link href="/login" className={styles.signIn} aria-current={pathname==='/login'?'page':undefined}>Войти</Link>
        )}
        {me && !demo && (
          <form action={signOutAction}>
            <button type="submit" className="icon-btn" aria-label="Выйти" title="Выйти">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M6.5 2.5h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <path d="m10 5 3 3-3 3M13 8H6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </form>
        )}
        </div>
      </div>
    </header>
  );
}
