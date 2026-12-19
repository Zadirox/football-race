'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { winterDivisionArt } from '@/lib/game/winter-approved-art';
import styles from './map-chapter-navigation.module.css';

export const MAP_CHAPTER_SLOT = 'map-chapter-slot';
export const MAP_PROMOTION_SLOT = 'map-promotion-slot';

const CHAPTERS = {
  1: { title: 'Любитель', crest: winterDivisionArt('amateur') },
  2: { title: 'Зимняя столица', crest: winterDivisionArt('professional') },
} as const;
type AvailableChapter = keyof typeof CHAPTERS;

export function MapChapterNavigation({ current, onChoose, promotion }: {
  current: AvailableChapter;
  onChoose: (chapter: AvailableChapter) => void;
  promotion?: ReactNode;
}) {
  const panelId = useId();
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [promotionHost,setPromotionHost] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const releaseTouchClick = useRef<(() => void) | null>(null);

  useEffect(() => () => releaseTouchClick.current?.(), []);

  function suppressTouchClick(x: number, y: number) {
    releaseTouchClick.current?.();
    // Closing on pointerup can retarget the browser's subsequent compatibility
    // click to the now-uncovered map hotspot. Swallow only that same touch.
    const timer = window.setTimeout(disarm, 400);
    function disarm() {
      window.clearTimeout(timer);
      document.removeEventListener('click', capture, true);
      releaseTouchClick.current = null;
    }
    function capture(event: MouseEvent) {
      const touchEvent = event as PointerEvent & { sourceCapabilities?: { firesTouchEvents: boolean } };
      if (touchEvent.pointerType !== 'touch' && !touchEvent.sourceCapabilities?.firesTouchEvents) return;
      if (Math.hypot(event.clientX - x, event.clientY - y) > 12) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      disarm();
    }
    releaseTouchClick.current = disarm;
    document.addEventListener('click', capture, true);
  }

  useEffect(() => {
    // A streamed DOM node may exist before its owning Header hydrates.
    // Portal into the committed ref, never into that unhydrated HTML.
    const syncHost = () => {
      const node = document.querySelector<HTMLElement>(`#${MAP_CHAPTER_SLOT}[data-map-chapter-ready]`);
      setHost((current) => current === node ? current : node);
      const rewardNode = document.querySelector<HTMLElement>(`#${MAP_PROMOTION_SLOT}[data-map-chapter-ready]`);
      setPromotionHost(current => current === rewardNode ? current : rewardNode);
    };
    syncHost();
    const observer = new MutationObserver(syncHost);
    observer.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-map-chapter-ready'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const root = nav.current ?? trigger.current?.closest('nav');
      if (root?.contains(target) || trigger.current?.contains(target)) return;
      const touch = event.pointerType === 'touch';
      if (touch) suppressTouchClick(event.clientX, event.clientY);
      setOpen(false);
    };
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [open]);

  function closeAndRestoreFocus() {
    setOpen(false);
    trigger.current?.focus();
  }

  if (!host) return null;
  const { title, crest } = CHAPTERS[current];

  return <>
    {createPortal(<div className={styles.group}>
      <nav className={styles.nav} aria-label="Главы сезона"
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') {
            event.stopPropagation();
            closeAndRestoreFocus();
          }
        }}
        onBlur={(event) => {
          // A portal can transiently lose focus without a destination during a pointer interaction.
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}>
        <button ref={trigger} type="button" className={styles.trigger} aria-expanded={open}
          aria-controls={panelId} title={`Карта сезона: ${title}`} aria-label={`Сменить карту. Сейчас: ${title}`}
          onClick={() => setOpen((v) => !v)}>
          <img alt="" src={crest} width={30} height={30} className={styles.crest} />
          <span className={styles.label}><span className={styles.kicker}>Карта сезона</span>{title}</span>
          <span className={styles.chapterNumber} aria-hidden="true">{current===1?'I':'II'}</span>
          <svg className={styles.chevron} width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="m2 4 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <ul className={styles.panel} id={panelId} hidden={!open}>
          {([1, 2] as const).map((chapter) => (
            <li key={chapter}>
              <button type="button" className={styles.option} aria-current={current === chapter ? 'true' : undefined}
                onPointerDown={(event) => {
                  // The map's pointer layer can move underneath this short
                  // two-option panel before the device synthesizes a click.
                  // Select once on the direct press, retaining native keys.
                  const touch = event.pointerType === 'touch';
                  if ((!touch && (event.pointerType !== 'mouse' || event.button !== 0)) ||
                      (touch && event.isPrimary === false)) return;
                  event.preventDefault();
                  event.stopPropagation();
                  if (touch) suppressTouchClick(event.clientX, event.clientY);
                  if (chapter !== current) onChoose(chapter);
                  closeAndRestoreFocus();
                }}
                onClick={(event) => {
                  const native = event.nativeEvent as PointerEvent;
                  if (native.pointerType === 'touch') return; // handled on the direct press
                  if (chapter !== current) onChoose(chapter);
                  closeAndRestoreFocus();
                }}>
                <img alt="" src={CHAPTERS[chapter].crest} width={32} height={32} className={styles.crest} />
                <span className={styles.label}><span className={styles.kicker}>Глава 0{chapter}</span>{CHAPTERS[chapter].title}</span>
                {current === chapter && <span className={styles.current} aria-hidden="true">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>,host)}
    {promotionHost&&promotion&&createPortal(<div className={styles.promotion}>{promotion}</div>,promotionHost)}
  </>;
}
