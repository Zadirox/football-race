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

/**
 * Единый механизм позиционирования портрета:
 * - object-view-box обрезает прозрачные поля исходника (по метаданным всех ассетов),
 * - card: cover + верхний фокус держат лицо в верхней части без пустоты сверху,
 * - contain: показывает весь видимый силуэт без прозрачных полей,
 * - без зависимости от клуба/страны/экрана и без per-screen костылей.
 * Для ассетов без метаданных возвращает безопасный fallback.
 */
export function portraitImgStyle(
  src: string | null | undefined,
  opts?: PortraitFrameOpts,
): CSSProperties {
  const b = src ? BOUNDS[src] : undefined;
  const mode = opts?.mode ?? 'card';
  const focusY = opts?.focusY ?? 12;
  if (!b) {
    return mode === 'contain'
      ? { objectFit: 'contain', objectPosition: '50% 100%' }
      : { objectFit: 'cover', objectPosition: `50% ${focusY}%` };
  }
  const [top, right, bottom, left] = b;
  const base: CSSProperties & { objectViewBox?: string } = {
    // Современный CSS (Chrome/FF/Safari): убирает прозрачные поля исходника.
    // В браузерах без поддержки свойство игнорируется, остаётся fallback ниже.
    objectViewBox: `inset(${top}% ${right}% ${bottom}% ${left}%)`,
  };
  if (mode === 'contain') {
    return { ...base, objectFit: 'contain', objectPosition: '50% 100%' };
  }
  return { ...base, objectFit: 'cover', objectPosition: `50% ${focusY}%` };
}

export function hasPortraitBounds(src: string | null | undefined): boolean {
  return !!(src && BOUNDS[src]);
}
