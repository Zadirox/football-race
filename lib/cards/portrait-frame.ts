import type { CSSProperties } from 'react';
import bounds from './portrait-bounds.json';

export type PortraitBounds = [number, number, number, number]; // [top, right, bottom, left] %
const BOUNDS = bounds as unknown as Record<string, PortraitBounds>;

export type PortraitFrameMode = 'card' | 'contain';

type PortraitFrameOpts = {
  /** 'card' — заполняет рамку (карточки/слоты), 'contain' — показывает весь видимый силуэт (спотлайт). */
  mode?: PortraitFrameMode;
  /** Вертикальный фокус для mode='card' (0=верх, 100=низ). */
  focusY?: number;
};

const clampPct = (n: number) => Math.max(0, Math.min(100, n));

/**
 * Единый механизм позиционирования портрета.
 * Универсальный CSS (без object-view-box): масштаб/смещение вычисляются по прозрачным
 * границам ассета так, чтобы видимый силуэт заполнял рамку (или вписывался целиком).
 * Работает одинаково во всех браузерах.
 */
export function portraitImgStyle(
  src: string | null | undefined,
  opts?: PortraitFrameOpts,
): CSSProperties {
  const b = src ? BOUNDS[src] : undefined;
  const mode = opts?.mode ?? 'card';
  const focusY = opts?.focusY ?? 12;
  if (!b) {
    // Fallback без метаданных: безопасное поведение без обрезки прозрачных полей.
    return mode === 'contain'
      ? { objectFit: 'contain', objectPosition: '50% 100%' }
      : { objectFit: 'cover', objectPosition: `50% ${focusY}%` };
  }

  const top = clampPct(b[0]);
  const right = clampPct(b[1]);
  const bottom = clampPct(b[2]);
  const left = clampPct(b[3]);
  const visW = Math.max(1, 100 - left - right);
  const visH = Math.max(1, 100 - top - bottom);
  const sW = 100 / visW;
  const sH = 100 / visH;

  if (mode === 'contain') {
    const s = Math.min(sW, sH);
    const w = s * 100;
    const h = s * 100;
    const l = -left * s + (100 - visW * s) / 2;
    const t = -top * s + (100 - visH * s) / 2;
    return { position: 'absolute', left: `${l}%`, top: `${t}%`, right: 'auto', bottom: 'auto', width: `${w}%`, height: `${h}%`, maxWidth: 'none', maxHeight: 'none' };
  }

  const s = Math.max(sW, sH);
  const w = s * 100;
  const h = s * 100;
  const overflowX = visW * s - 100;
  const overflowY = visH * s - 100;
  const l = -left * s - overflowX / 2;
  const t = -top * s - overflowY * (clampPct(focusY) / 100);
  return { position: 'absolute', left: `${l}%`, top: `${t}%`, right: 'auto', bottom: 'auto', width: `${w}%`, height: `${h}%`, maxWidth: 'none', maxHeight: 'none' };
}

export function hasPortraitBounds(src: string | null | undefined): boolean {
  return !!(src && BOUNDS[src]);
}
