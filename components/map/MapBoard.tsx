'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { mechanic } from '@/lib/game/catalog';
import { winterEventName } from '@/lib/game/winter-event-rules';
import { flavorMap, type PlainFlavor } from '@/lib/game/cell-flavor';
import { buildPathD, cellPoint, stackOffset } from '@/lib/game/map-layout';
import { describeEffects } from '@/lib/game/engine';
import { avatarColor } from '@/lib/avatar';
import type { Rect } from '@/lib/ui/card-placement';
import type { CellView, PlayerView } from '@/lib/types';
import { CellCard } from './CellCard';
import { WinterToken } from '../winter-motion/WinterToken';
import type { WinterBeat } from '../winter-motion/route-glide';

type MapBoardProps = {
  cells: CellView[];
  players: PlayerView[];
  onSelectPlayer: (player: PlayerView | null) => void;
  selectedPlayerId: string | null;
  /** 1 / текущий масштаб: размеры маркеров не зависят от зума. */
  inverseScale?: number;
  /** Показывать маршрут и клетки (переключатель вида карты). */
  showOverlay?: boolean;
  path?: string;
  pointForCell?: (idx: number) => ReturnType<typeof cellPoint> | undefined;
  chapterBoundary?: boolean;
  winterBeats?: Record<string, WinterBeat | undefined>;
};

type ActiveCard = {
  idx: number;
  anchor: Rect;
  target: Element;
  source: 'hover' | 'pin' | 'focus';
};

const PATH_D = buildPathD();

function polarityOf(code: string | null): string {
  if (!code) return 'plain';
  if (code === 'secret') return 'neutral';
  return mechanic(code)?.polarity ?? 'neutral';
}

function anchorOf(element: Element): Rect {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

export function MapBoard({
  cells,
  players,
  onSelectPlayer,
  selectedPlayerId,
  inverseScale = 1,
  showOverlay = true,
  path = PATH_D,
  pointForCell = cellPoint,
  chapterBoundary = false,
  winterBeats,
}: MapBoardProps) {
  const [active, setActive] = useState<ActiveCard | null>(null);

  const byCell = useMemo(() => {
    const groups = new Map<number, PlayerView[]>();
    for (const player of players) {
      const list = groups.get(player.position) ?? [];
      list.push(player);
      groups.set(player.position, list);
    }
    return groups;
  }, [players]);

  const flavors = useMemo(() => {
    const plainCells = cells.filter((cell) => cell.kind === 'plain').map((cell) => cell.idx);
    return flavorMap(plainCells);
  }, [cells]);

  const myPosition = players.find((p) => p.isMe)?.position ?? 1;
  const activeCell = active ? cells.find((c) => c.idx === active.idx) ?? null : null;
  const activeFlavor: PlainFlavor | null = activeCell ? flavors.get(activeCell.idx) ?? null : null;

  const open = useCallback((cell: CellView, element: Element, source: ActiveCard['source']) => {
    setActive({ idx: cell.idx, anchor: anchorOf(element), target: element, source });
  }, []);

  const closeIf = useCallback((idx: number, source: ActiveCard['source']) => {
    setActive((current) =>
      current && current.idx === idx && current.source === source ? null : current,
    );
  }, []);

  useEffect(() => {
    if (!active) return;

    let pressed = false;
    let pressX = 0;
    let pressY = 0;

    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      pressed = true;
      pressX = event.clientX;
      pressY = event.clientY;
      if (target?.closest('.cell')) return;
      setActive(null);
    };

    const onMove = (event: PointerEvent) => {
      if (!pressed) return;
      if (Math.hypot(event.clientX - pressX, event.clientY - pressY) > 6) {
        pressed = false;
        setActive(null);
      }
    };

    const onUp = () => {
      pressed = false;
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActive(null);
    };

    const onWheel = () => { if (!winterBeats) setActive(null); };

    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
  }, [active, winterBeats]);

  const renderTokenGroups = () => Array.from(byCell.entries()).flatMap(([cellIdx, group]) =>
          group.map((player, slot) => {
            const point = pointForCell(cellIdx);
            if (!point) return null;
            const offset = stackOffset(slot, group.length);
            const selected = player.profileId === selectedPlayerId;
            const Token = winterBeats ? WinterToken : 'button';
            return (
              <Token
                key={player.profileId}
                {...(winterBeats && { beat: winterBeats[player.profileId], localContact: player.isMe })}
                type="button"
                className="token"
                data-map-hotspot={path ? true : undefined}
                data-me={player.isMe}
                data-finished={chapterBoundary ? player.finishedAt !== null : player.position >= 80}
                aria-label={`${player.nickname}, клетка ${player.position}${
                  player.isMe ? ', это ты' : ''
                }`}
                style={{
                  left: `${point.x * 100}%`,
                  top: `${point.y * 100}%`,
                  marginLeft: `${offset.x * inverseScale}px`,
                  marginTop: `${offset.y * inverseScale}px`,
                  zIndex: selected ? 12 : undefined,
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelectPlayer(player);
                }}
              >
                <span
                  key="body"
                  className="token__body"
                  data-map-token={player.profileId}
                  style={{
                              background: `linear-gradient(150deg, ${avatarColor(player.nickname, 0)}, ${avatarColor(player.nickname, 1)})`,
                              overflow: 'hidden',
                            }}
                >
                            {player.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={player.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} loading="lazy" />
                            ) : (
                              player.nickname.slice(0, 1).toUpperCase()
                            )}
                          </span>
                <span key="name" className="token__name">{player.nickname}</span>
              </Token>
            );
          }),
        );

  return (
    <>
      {showOverlay && (
        <>
          <svg className="map-layer map-layer--svg" viewBox="0 0 4096 2048" aria-hidden="true">
            <defs>
              <linearGradient id="routeLine" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#ffd166" />
                <stop offset="28%" stopColor="#d8ff74" />
                <stop offset="62%" stopColor="#8ff0b8" />
                <stop offset="100%" stopColor="#7fd3ff" />
              </linearGradient>
              <linearGradient id="routeGlow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#ffd166" stopOpacity="0.9" />
                <stop offset="40%" stopColor="#d8ff74" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#7fd3ff" stopOpacity="0.9" />
              </linearGradient>
              <filter id="routeSoftGlow" x="-8%" y="-20%" width="116%" height="140%">
                <feGaussianBlur stdDeviation="6" result="blur" />
                <feColorMatrix
                  in="blur"
                  type="matrix"
                  values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.55 0"
                  result="glow"
                />
                <feMerge>
                  <feMergeNode in="glow" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <path
              d={path}
              fill="none"
              stroke="#071018"
              strokeWidth="44"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.28"
            />
            <path
              d={path}
              fill="none"
              stroke="rgba(20, 38, 54, 0.55)"
              strokeWidth="28"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={path}
              fill="none"
              stroke="url(#routeGlow)"
              strokeWidth="18"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.22"
              filter="url(#routeSoftGlow)"
            />
            <path
              d={path}
              fill="none"
              stroke="rgba(255, 255, 255, 0.88)"
              strokeWidth="15"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={path}
              fill="none"
              stroke="url(#routeLine)"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.98"
            />
            <path
              d={path}
              fill="none"
              stroke="rgba(255, 255, 255, 0.55)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="1 22"
              opacity="0.9"
            />
          </svg>

          <div className="map-layer map-layer--markers">
            {cells.map((cell) => {
              const point = pointForCell(cell.idx);
              if (!point) return null;
              const polarity = polarityOf(cell.mechanicCode);
              const isCurrent = players.some((p) => p.position === cell.idx && p.isMe);
              const flavor = flavors.get(cell.idx);
              const eventName =
                cell.mechanicCode === 'secret' ? 'секрет' : mechanic(cell.mechanicCode)?.name ?? winterEventName(cell.mechanicCode);
              const label =
                cell.kind === 'event'
                  ? `Клетка ${cell.idx}, ${eventName ?? 'событие'}`
                  : cell.kind === 'start'
                    ? `Клетка ${cell.idx}, старт`
                    : cell.kind === 'finish'
                      ? `Клетка ${cell.idx}, ${chapterBoundary ? 'конец главы' : 'финиш'}`
                      : `Клетка ${cell.idx}, ${flavor?.title ?? 'обычная клетка'}, обычная клетка`;
              const isOpen = active?.idx === cell.idx;

              return (
                <button
                  key={cell.idx}
                  type="button"
                  className="cell"
                  data-map-hotspot={path ? true : undefined}
                  data-kind={cell.kind}
                  data-polarity={polarity}
                  data-current={isCurrent}
                  data-passed={cell.idx < myPosition}
                  data-open={isOpen}
                  style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
                  aria-label={label}
                  aria-describedby={isOpen ? 'cell-card' : undefined}
                  onPointerEnter={(event) => { if (!event.buttons && event.pointerType !== 'touch') open(cell, event.currentTarget, 'hover'); }}
                  onMouseLeave={() => closeIf(cell.idx, 'hover')}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible')) open(cell, event.currentTarget, 'focus');
                  }}
                  onBlur={() => closeIf(cell.idx, 'focus')}
                  onClick={(event) => {
                    const pointerType = (event.nativeEvent as PointerEvent).pointerType;
                    const isTouch = Boolean(pointerType && pointerType !== 'mouse');
                    if (isTouch || event.detail === 0) {
                      if (isOpen) setActive(null);
                      else open(cell, event.currentTarget, 'pin');
                    }
                  }}
                >
                  {cell.kind === 'finish' ? '★' : cell.idx}
                </button>
              );
            })}
          </div>
        </>
      )}

      {showOverlay && (
      <div className="map-layer map-layer--players">
        {winterBeats ? renderTokenGroups().flat() : renderTokenGroups()}
      </div>
      )}

      {showOverlay && activeCell && active && (
        <CellCard
          chapterBoundary={chapterBoundary}
          cell={activeCell}
          flavor={activeFlavor}
          target={active.target}
          anchor={active.anchor}
          phase={active.idx === myPosition ? 'current' : active.idx < myPosition ? 'passed' : 'ahead'}
        />
      )}
    </>
  );
}

export { avatarColor } from '@/lib/avatar';

export function PlayerBadge({ player, size }: { player: PlayerView; size?: 'sm' }) {
  const px = size === 'sm' ? 26 : 34;
  if (player.avatarUrl) {
    return (
      <span
        className={`avatar ${size === 'sm' ? 'avatar--sm' : ''}`}
        style={{
          width: px,
          height: px,
          borderRadius: '50%',
          overflow: 'hidden',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `linear-gradient(150deg, ${avatarColor(player.nickname, 0)}, ${avatarColor(player.nickname, 1)})`,
          flex: '0 0 auto',
        }}
        aria-hidden="true"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={player.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} loading="lazy" />
      </span>
    );
  }
  return (
    <span
      className={`avatar ${size === 'sm' ? 'avatar--sm' : ''}`}
      style={{
        background: `linear-gradient(150deg, ${avatarColor(player.nickname, 0)}, ${avatarColor(
          player.nickname,
          1,
        )})`,
      }}
      aria-hidden="true"
    >
      {player.nickname.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function effectSummary(player: PlayerView): string[] {
  return describeEffects({ position: player.position, effects: player.effects, finished: false }).map(
    (effect) => `${effect.label}${effect.charges > 1 ? ` ×${effect.charges}` : ''}`,
  );
}
