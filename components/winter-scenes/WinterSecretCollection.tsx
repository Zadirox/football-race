'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { getMyAchievementsStateAction } from '@/lib/actions/achievements';
import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import { EGG_IDS, EGG_TIERS, getEggTier, isEggId, type EggId } from '../winter-master/easter-eggs/achievement';
import { cityArtURL } from './ArtAssets';
import { EGG_COPY68 } from './egg-copy68';
import './fonts.css';
import './secret-collection.css';
import './secret-collection-integration.css';

const ROOT = '/art/map/easter-eggs/';
const colors: Record<EggId, string> = { grinch: '#b1e49a', snowman: '#a5daf4', gift: '#f2c578', fan: '#ffad7b',
  passenger: '#a7bdff', magic: '#a7ebc7', chimneySanta: '#ffc79d', manholeUltra: '#d8eb91' };
const title = 'Восемь тайн Зимней столицы';
function Mark({ seal = false }: { seal?: boolean }) {
  return <span aria-hidden="true" className={seal ? 'sc-seal' : 'sc-mark'}><i /><b /></span>;
}
function Medal({ tier, active = false }: { tier: string; active?: boolean }) {
  return <img alt="" className={active ? 'sc-active-medal' : 'sc-tier-medal'} src={`/art/reward/tiers/${tier}.svg`} />;
}

type Props = {
  request?: number;
  returnFocus?: RefObject<HTMLButtonElement | null>;
  discovered: readonly string[];
  busy: boolean;
  onReplay: (id: EggId) => boolean;
  replayRemaining: (id: EggId) => number;
  lastGiftVariant?: string;
};

/** The archive receives only real discoveries. Win progress uses the existing owner read model. */
const CLUES = {
  grinch: 'В свежем снегу порой остаются следы, которым не место в городе.',
  snowman: 'Не всё слепленное из снега любит стоять смирно.',
  gift: 'Праздничные украшения похожи друг на друга. Но не все ведут себя одинаково.',
  fan: 'В тихом квартале особенно хорошо слышны футбольные страсти.',
  passenger: 'Иногда о госте сначала рассказывает его багаж.',
  magic: 'Старая кладка помнит больше, чем новые вывески.',
  chimneySanta: 'Вечером стоит замечать не только то, что лежит под ногами.',
  manholeUltra: 'Городская тишина не всегда означает, что вокруг никого нет.',
} as const;

export function WinterSecretCollection({ request, returnFocus, discovered, busy, onReplay, replayRemaining, lastGiftVariant }: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const detailTitle = useRef<HTMLHeadingElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const slot = useRef<EggId | null>(null);
  const replayClose = useRef(false);
  const completedRequest = useRef(request ?? 0);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<EggId | null>(null);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState<number>();
  const [auraEarned, setAuraEarned] = useState(false);
  const [, pulse] = useState(0);

  const discoveries = new Set(discovered.filter(isEggId));
  const active = selected && discoveries.has(selected) ? selected : null;
  const rank = progress === undefined ? undefined : getEggTier(progress);
  const remaining = active ? replayRemaining(active) : 0;
  const blocked = busy || remaining > 0;
  const reason = busy ? 'Сначала закрой текущую сценку.' : remaining > 0 ? `Повтор через ${remaining} с.` : status;

  useEffect(() => {
    if (request === undefined || request === completedRequest.current) return;
    completedRequest.current = request;
    if (busy) return;
    if (!dialog.current || dialog.current.open) return;
    origin.current = returnFocus?.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    replayClose.current = false;
    setStatus('');
    setSelected(null);
    dialog.current.showModal();
    setOpen(true);
  }, [busy, request, returnFocus]);

  useEffect(() => {
    if (!open) return;
    let visible = true;
    setProgress(undefined);
    setAuraEarned(false);
    void getMyAchievementsStateAction().then(snapshot => {
      if (!visible || !snapshot.isOwner || !snapshot.canView) return;
      const hunter = snapshot.achievements.find(achievement => achievement.id === SECRET_HUNTER_ID);
      const progress = hunter?.progress;
      const tier = hunter?.tiers.find(target => target.tier === 'diamond');
      // The ownership projection only attaches this name for an issued cosmetic grant to this viewer.
      setAuraEarned(tier?.reward.kind === 'cosmetic' && Boolean(tier.reward.note));
      if (typeof progress === 'number' && progress >= 0 && progress <= EGG_IDS.length) setProgress(progress);
    }).catch(() => undefined);
    const frame = requestAnimationFrame(() => closeButton.current?.focus({ preventScroll: true }));
    return () => { visible = false; cancelAnimationFrame(frame); };
  }, [open]);

  useEffect(() => {
    if (!open || !active) return;
    detailTitle.current?.focus({ preventScroll: true });
    const timer = window.setInterval(() => pulse(value => value + 1), 300);
    return () => clearInterval(timer);
  }, [open, active]);

  const restore = () => {
    setOpen(false);
    if (!replayClose.current && origin.current?.isConnected) origin.current.focus({ preventScroll: true });
    replayClose.current = false;
  };
  const back = () => {
    setSelected(null);
    setStatus('');
    requestAnimationFrame(() => {
      if (slot.current) dialog.current?.querySelector<HTMLButtonElement>(`[data-secret-id="${slot.current}"]`)?.focus();
    });
  };
  const replay = () => {
    if (!active || blocked) return;
    // Leave the native top layer before focus is handed to the real map hotspot.
    replayClose.current = true;
    dialog.current?.close();
    setOpen(false);
    if (!onReplay(active)) { replayClose.current = false; dialog.current?.showModal(); setOpen(true); setStatus('Не удалось запустить сценку. Попробуй ещё раз.'); }
  };

  return <dialog ref={dialog} className="secret-collection" data-testid="secret-collection" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); dialog.current?.close(); }} onClose={() => {
      if (!dialog.current?.open) restore();
    }}>
    {open && <div className="sc-folio">
      <header className="sc-top">
        <Mark /><div><p>КОЛЛЕКЦИЯ · ЗИМНЯЯ СТОЛИЦА</p><h2 id={titleId}>{title}</h2></div>
        <button ref={closeButton} type="button" className="sc-close" aria-label="Закрыть коллекцию" onClick={() => dialog.current?.close()}>×</button>
      </header>
      <div className="sc-progress" data-testid="secret-progress" data-count={progress} data-discovered={discoveries.size}>
        <div><b>Охотник за секретами</b><span className="sc-rank">{rank && <Medal tier={rank.id} active />}{rank?.title ?? (progress === undefined ? 'Прогресс на странице достижений' : 'Без ранга')}{progress !== undefined && <span className="sc-win-count">{progress}/8 побед</span>}</span>
          <strong aria-label={`Находок ${discoveries.size} из 8`}>{discoveries.size}/8 найдено</strong></div>
        <ol aria-label="Пороги уровней по победам">{EGG_TIERS.map(t => <li key={t.id} data-earned={progress !== undefined && progress >= t.count}>
          <Medal tier={t.id} /><span>{t.title}</span><b>{t.count}/8</b>
        </li>)}</ol>
      </div>
      {!active ? <div className="sc-gallery" aria-label="Восемь коллекционных слотов">
        {EGG_IDS.map((id, i) => {
          const number = String(i + 1).padStart(2, '0');
          if (!discoveries.has(id)) return <div key={id} className="sc-slot sc-locked" data-testid="secret-slot" data-locked="true" aria-label={`Закрытая тайна ${number}. ${CLUES[id]}`}>
            <span aria-hidden="true" className="sc-serial">{number}</span><Mark seal /><span className="sc-cell-caption"><b>Не обнаружено</b><small>{CLUES[id]}</small></span>
          </div>;
          return <button key={id} type="button" className="sc-slot sc-found" data-testid="secret-slot" data-locked="false" data-secret-id={id}
            style={{ color: colors[id] }} onClick={() => { slot.current = id; setSelected(id); setStatus(''); }}>
            <img src={cityArtURL(ROOT, id, id === 'gift' ? lastGiftVariant : undefined)} alt="" draggable={false} loading="lazy"
              onError={e => { e.currentTarget.hidden = true; }} />
            <span className="sc-serial" aria-hidden="true">{number}</span><span className="sc-slot-title">{EGG_COPY68[id].title}</span>
          </button>;
        })}
      </div> : <section className="sc-detail" data-testid="secret-details" data-secret-id={active} style={{ color: colors[active] }}>
        <div className="sc-detail-plate"><img src={cityArtURL(ROOT, active, active === 'gift' ? lastGiftVariant : undefined)} alt="" decoding="async" /><span>ДЕЛО № {String(EGG_IDS.indexOf(active) + 1).padStart(2, '0')}</span></div>
        <div className="sc-detail-body">
          <button type="button" onClick={back} className="sc-back">← К коллекции</button>
          <h3 ref={detailTitle} tabIndex={-1}>{EGG_COPY68[active].title}</h3>
          <p className="sc-story68">{EGG_COPY68[active].teaser}</p>
          <div className="sc-playline">
            <button type="button" aria-disabled={blocked} data-testid="secret-replay" onClick={replay}><span aria-hidden="true">▶</span> Повторить сценку</button>
            <small role="status">{reason || 'Просмотр сценки не расходует игровую попытку.'}</small>
          </div>
        </div>
      </section>}
      <aside className="sc-reward"><Mark seal /><div><b>{auraEarned ? 'Похититель Рождества' : 'Награда запечатана'}</b><span>{auraEarned ? 'Аура за восемь побед' : 'Откроется после завершения досье'}</span></div>
        <a href="/achievements">К достижениям</a></aside>
    </div>}
  </dialog>;
}
