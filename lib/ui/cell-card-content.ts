/**
 * Тексты карточки клетки (docs/03 §6).
 *
 * Чистая функция: маркер на карте не должен знать, что писать в карточке.
 * У обычной клетки бейдж всегда говорит «Обычная клетка» — флейвор стоит
 * рядом и ничего не меняет в правилах.
 */

import { mechanic, POLARITY_LABEL, type MechanicPolarity } from '@/lib/game/catalog';
import type { PlainFlavor } from '@/lib/game/cell-flavor';
import type { CellView } from '@/lib/types';
import { WINTER_MECHANIC_PRESENTATION, type WinterMechanicCode } from '@/lib/game/winter-mechanic-presentation';
import { WINTER_CHAPTER } from '@/lib/game/season-route';
import { winterEventName, WINTER_EVENT_RULES } from '@/lib/game/winter-event-rules';

export type CardTone = 'plain' | 'positive' | 'negative' | 'trap' | 'neutral' | 'start' | 'finish';

export type CardContent = {
  badge: string;
  tone: CardTone;
  title: string;
  line: string;
  note: string | null;
  mechanicCode: string | null;
};

/** Статус клетки относительно игрока: стоит на ней, прошёл или ещё идёт. */
export type CellCardPhase = 'passed' | 'current' | 'ahead';

const TONE_BY_POLARITY: Record<MechanicPolarity, CardTone> = {
  positive: 'positive',
  negative: 'negative',
  trap: 'trap',
  neutral: 'neutral',
};

function eventNote(phase: CellCardPhase): string {
  if (phase === 'current') return 'Ты стоишь на этой клетке';
  if (phase === 'passed') return 'Клетка позади — событие не сработает';
  return 'Сработает, когда встанешь на клетку';
}

export function cellCardContent(
  cell: CellView,
  flavor: PlainFlavor | null,
  phase: CellCardPhase = 'ahead',
  chapterBoundary = false,
): CardContent {
  if (cell.kind === 'start') {
    return {
      badge: 'Старт',
      tone: 'start',
      title: 'Старт',
      line: cell.idx === WINTER_CHAPTER.firstCell ? 'Здесь начинается Зимняя столица' : 'Отсюда все начинают сезон',
      note: phase === 'current' ? 'Ты стоишь на этой клетке' : null,
      mechanicCode: null,
    };
  }

  if (cell.kind === 'finish') {
    if (chapterBoundary) return {
      badge: 'Граница главы',
      tone: 'finish',
      title: 'Конец главы',
      line: cell.idx === WINTER_CHAPTER.lastCell
        ? 'Остаток броска сохранится до открытия следующей главы'
        : 'Продолжай путь в Зимнюю столицу',
      note: null,
      mechanicCode: null,
    };
    return {
      badge: 'Финиш',
      tone: 'finish',
      title: 'Финиш',
      line: 'Кубок. Первый дошедший забирает сезон по дистанции',
      note: phase === 'current' ? 'Ты дошёл до финиша' : null,
      mechanicCode: null,
    };
  }

  if (cell.kind === 'event') {
    if (cell.mechanicCode === 'secret') {
      return {
        badge: 'Секрет',
        tone: 'neutral',
        title: 'Секрет',
        line: 'Эта клетка откроется позже. Пока её эффект скрыт.',
        note: cell.idx < WINTER_CHAPTER.firstCell ? 'Откроется для всех, когда кто-нибудь дойдёт до 30-й клетки' : null,
        mechanicCode: null,
      };
    }
    const entry = mechanic(cell.mechanicCode);
    if (!entry) {
      const winterName = winterEventName(cell.mechanicCode);
      if (winterName) {
        const hunt = cell.mechanicCode === WINTER_EVENT_RULES.leaderHunt.code;
        const tax = cell.mechanicCode === WINTER_EVENT_RULES.luxuryTax.code;
        const info = WINTER_MECHANIC_PRESENTATION[cell.mechanicCode as WinterMechanicCode];
        const badges = { choice: 'Выбор', notice: 'Событие', duel: 'Дуэль', confirm: 'Обмен', target: 'Выбор игрока', maze: 'Испытание' };
        const details = hunt
          ? { badge: 'Шанс', tone: 'positive', line: 'Шаг вперёд. Если лидер впереди на 15 клеток или больше, пройдёшь четыре.' } as const
          : tax
            ? { badge: POLARITY_LABEL.negative, tone: 'negative', line: 'Самый дорогой доступный кубик теряет один уровень.' } as const
            : { badge: badges[info.type], tone: 'neutral', line: info.lead } as const;
        return {
          ...details,
          title: winterName,
          note: hunt || tax ? eventNote(phase) : 'В игре пока недоступно.',
          mechanicCode: cell.mechanicCode,
        };
      }
      return {
        badge: 'Событие',
        tone: 'neutral',
        title: 'Событие',
        line: 'Описание пока не добавлено',
        note: eventNote(phase),
        mechanicCode: cell.mechanicCode,
      };
    }
    return {
      badge: POLARITY_LABEL[entry.polarity],
      tone: TONE_BY_POLARITY[entry.polarity],
      title: entry.name,
      line: cell.idx >= WINTER_CHAPTER.firstCell ? entry.description : entry.tagline,
      note: eventNote(phase),
      mechanicCode: entry.code,
    };
  }

  if (flavor) {
    return {
      badge: 'Обычная клетка',
      tone: 'plain',
      title: flavor.title,
      line: flavor.line,
      note: phase === 'current' ? 'Ты стоишь на этой клетке' : null,
      mechanicCode: null,
    };
  }

  return {
    badge: 'Обычная клетка',
    tone: 'plain',
    title: 'Обычная клетка',
    line: 'Здесь ничего не происходит — просто шаг по пути.',
    note: phase === 'current' ? 'Ты стоишь на этой клетке' : null,
    mechanicCode: null,
  };
}
