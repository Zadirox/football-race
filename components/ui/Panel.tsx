'use client';

import { useState, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PanelCloseButton } from './PanelCloseButton';
import { armWinterTabAudio } from '@/lib/ui/winter-tab-audio';

/**
 * Панель поверх карты (docs/05 §1): карта остаётся фоном,
 * контент живёт в тёмной полупрозрачной карточке.
 */

const winterRooms = {
 lineups:'Стадион · матчевые составы',ratings:'Зимняя лига · турнирная таблица',profile:'Зимняя лига · клубный кабинет',
 collection:'Зимняя лига · архив коллекционера',achievements:'Зимняя лига · зал трофеев',matches:'Стадион · матчевое табло',
 predictions:'Стадион · комментаторская',participants:'Зимняя лига · раздевалка',
} as const;
type WinterRoom = keyof typeof winterRooms;
type PanelProps = {
  winterRoom?: WinterRoom;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  size?: 'default' | 'wide' | 'narrow';
  /** Панель по высоте контента, а не на весь экран: для коротких состояний. */
  hug?: boolean;
};

export function Panel({ title, subtitle, actions, children, size = 'default', hug = false, winterRoom }: PanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const prefix=pathname.split('/')[1]||'';
  const room=winterRoom??(Object.hasOwn(winterRooms,prefix)?prefix as WinterRoom:undefined);
  const [closing, setClosing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const closingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const handleClose = useCallback((trusted: boolean) => {
    if (closingRef.current) return;
    if (trusted) armWinterTabAudio(pathname, '/');
    closingRef.current = true;
    setClosing(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      router.push('/');
    }, 170);
  }, [pathname, router]);

  const sizeClass = size === 'wide' ? 'panel--wide' : size === 'narrow' ? 'panel--narrow' : '';
  const holderClass = `panel-holder page-enter${hug ? ' panel-holder--hug' : ''}${closing ? ' panel-holder--closing' : ''}`;
  return (
    <div className={holderClass}>
      <section className={`panel ${sizeClass}`.trim()} aria-label={title} data-winter-room={room}>
        <header className="panel__head">
          <div>
            {room&&<span className="league-kicker">{winterRooms[room]}</span>}
            <h1 className="panel__title">{title}</h1>
            {subtitle && <p className="panel__subtitle">{subtitle}</p>}
          </div>
          <div className="panel__head-actions">
            {actions}
            <PanelCloseButton onClose={handleClose} />
          </div>
        </header>
        <div className="panel__body">{children}</div>
      </section>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="section__title">{children}</h2>;
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <p className="empty__title">{title}</p>
      <p className="empty__text">{text}</p>
    </div>
  );
}

export function Notice({
  children,
  tone = 'warning',
}: {
  children: ReactNode;
  tone?: 'warning' | 'info' | 'danger';
}) {
  const toneClass = tone === 'info' ? ' notice--info' : tone === 'danger' ? ' notice--danger' : '';
  return <div className={`notice${toneClass}`}>{children}</div>;
}
