import { WINTER_EVENT_RULES } from './winter-event-rules';

export const WINTER_MECHANIC_CODES = [
  '38','39','40','41','42','43','44','45','46','47','48','49','50','51','52','53','54',
] as const;
export type WinterMechanicCode = (typeof WINTER_MECHANIC_CODES)[number];
export type MechanicMood = 'transit' | 'signal' | 'gift' | 'duel' | 'ledger';

const r = WINTER_EVENT_RULES;
export const WINTER_MECHANIC_PRESENTATION = {
  '38': { type: 'choice', mood: 'transit', title: 'Метро', lead: `Переезд на ${r.metro.steps.map(n => '+' + n).join(', ')} клеток. Можно отказаться. Повторной пересадки нет.` },
  '39': { type: 'notice', mood: 'transit', title: 'Снежный затор', lead: 'Следующий бросок делится пополам, с округлением вверх. Не меньше одной клетки.' },
  '40': { type: 'notice', mood: 'gift', title: 'Секретный Санта', lead: 'Подарок определяется по согласованному пулу. Состав пула ожидает решения.' },
  '41': { type: 'choice', mood: 'gift', title: 'Новогодняя ёлка', lead: `Выбор одной из ${r.tree.boxCount} закрытых коробок. Содержимое не показывается до подтверждения сервера.` },
  '42': { type: 'duel', mood: 'duel', title: 'Снежки', lead: `Дуэль: ${r.snowballs.rounds} раунда. Окно участия — 24 часа.` },
  '43': { type: 'notice', mood: 'signal', title: 'Праздничный салют', lead: 'Дополнительный серебряный кубик за следующий точный прогноз.' },
  '44': { type: 'confirm', mood: 'ledger', title: 'Футбольный агент', lead: 'Новая футбольная карточка в обмен на один золотой кубик.' },
  '45': { type: 'choice', mood: 'ledger', title: 'Чёрный рынок', lead: `Выбор ${r.blackMarket.picks} из ${r.blackMarket.options} предложенных тактических предметов.` },
  '46': { type: 'notice', mood: 'ledger', title: 'Полицейский досмотр', lead: 'Случайный предмет из инвентаря. Если предметов нет — откат на одну клетку.' },
  '47': { type: 'choice', mood: 'ledger', title: 'Городской банк', lead: 'Вклад кубика на 48 часов, затем возврат вклада и один деревянный кубик.' },
  '48': { type: 'notice', mood: 'signal', title: 'Заморозка', lead: 'Ручное применение предметов недоступно 24 часа.' },
  '49': { type: 'choice', mood: 'ledger', title: 'Подпольное казино', lead: `Игровые кубики: ${r.casino.doubleWeight}% — удвоение ставки, ${r.casino.loseWeight}% — потеря. Экран не разыгрывает исход.` },
  '50': { type: 'target', mood: 'duel', title: 'Обмен позициями', lead: `Нужно согласие обоих игроков. Дистанция: от ${r.positionSwap.minDistance} до ${r.positionSwap.maxDistance} клеток. Дополнительная награда ожидает решения.` },
  '51': { type: 'notice', mood: 'transit', title: 'Охота за лидером', lead: `При отставании на ${r.leaderHunt.gap}+ клеток — +${r.leaderHunt.leadingDelta}, иначе +${r.leaderHunt.baseDelta}. Действующий сервер определяет движение.` },
  '52': { type: 'maze', mood: 'transit', title: 'Ледяной лабиринт', lead: `Поле ${r.iceMaze.width}×${r.iceMaze.height}, 25 секунд, две жизни. Существующие исходы: +4 / +2 / −2 клетки; экран их не вычисляет.` },
  '53': { type: 'target', mood: 'gift', title: 'Рождественская почта', lead: 'Клубный пак и серебряный кубик распределяются между двумя игроками. Допустимые цели и варианты приходят с сервера.' },
  '54': { type: 'notice', mood: 'ledger', title: 'Налог на роскошь', lead: 'На один уровень понижается самый дорогой неиспользованный кубик. При равном уровне выбирается выданный раньше.' },
} as const satisfies Record<WinterMechanicCode, { type: string; mood: MechanicMood; title: string; lead: string }>;

/** Exact cue IDs selected by FINAL MASTER BUILD soundscape/mechanic-audit.json.
 * Host receives this scoped ID only after explicitly projected confirmation. */
export const WINTER_MECHANIC_CUES = {
  '38':'winter.metro', '39':'winter.snow-jam', '40':'event.reward', '41':'event.magic',
  '42':'winter.snowballs', '43':'winter.fireworks', '44':'event.economy', '45':'event.tactical',
  '46':'event.negative', '47':'event.economy', '48':'winter.freeze', '49':'event.tactical',
  '50':'event.movement', '51':'event.positive', '52':'winter.freeze', '53':'winter.post', '54':'winter.luxury-tax',
} as const satisfies Record<WinterMechanicCode, string>;
export type WinterMechanicCue = (typeof WINTER_MECHANIC_CUES)[WinterMechanicCode];

export function isWinterMechanicCode(raw: unknown): raw is WinterMechanicCode {
  return typeof raw === 'string' && (WINTER_MECHANIC_CODES as readonly string[]).includes(raw);
}

export type MechanicOption = Readonly<{ token: string; label: string; detail?: string; disabledReason?: string }>;
export type MechanicCommand = Readonly<{ token: string; label: string; kind: 'accept' | 'decline' | 'refresh' | 'move' }>;
export type MechanicDirection = 'up' | 'down' | 'left' | 'right';
export type MechanicNotice = Readonly<{ audience: 'viewer' | 'public'; title: string; text: string }>;
export type MechanicMazeTile = 'unseen' | 'ice' | 'wall' | 'entry' | 'exit';
export type MechanicSnapshot = Readonly<{
  source: 'server-confirmed' | 'local-preview';
  eventId: string;
  mechanic: WinterMechanicCode;
  revision: number;
  phase:
    | { kind: 'notice'; text: string; action?: MechanicCommand }
    | { kind: 'decision'; prompt: string; selection?: { legend: string; role: 'choice' | 'target'; options: readonly MechanicOption[] };
        confirmation: string; action: MechanicCommand; decline?: MechanicCommand; windowEndsAt?: string; round?: { current: number; total: number } }
    | { kind: 'waiting'; title: string; text: string; until?: string; refresh?: MechanicCommand; decline?: MechanicCommand }
    | { kind: 'maze'; prompt: string; width: number; height: number; tiles: readonly MechanicMazeTile[]; actor: number;
        lives: number; deadline?: string; commands: Partial<Record<MechanicDirection, MechanicCommand>> }
    | { kind: 'receipt'; title: string; text: string; tone: 'neutral' | 'positive' | 'negative'; facts?: readonly { label: string; value: string }[]; notice?: MechanicNotice; cue?: 'event' }
    | { kind: 'unavailable'; title: string; text: string; retry?: MechanicCommand };
}>;

export type MechanicIntent = Readonly<{ eventId: string; revision: number; mechanic: WinterMechanicCode; command: string; option?: string }>;
export type MechanicTransport = (intent: MechanicIntent, signal: AbortSignal) => Promise<MechanicSnapshot>;

/** The selected option is scoped to the current projected command and cannot be supplied on decline/refresh. */
export function mechanicIntent(view: MechanicSnapshot, token: string, option?: string): MechanicIntent | null {
  const phase = view.phase;
  const command = phase.kind === 'notice' ? phase.action
    : phase.kind === 'decision' ? [phase.action, phase.decline].find(c => c?.token === token)
    : phase.kind === 'waiting' ? [phase.refresh, phase.decline].find(c => c?.token === token)
    : phase.kind === 'maze' ? Object.values(phase.commands).find(c => c?.token === token)
    : phase.kind === 'unavailable' ? phase.retry : undefined;
  if (!command || command.token !== token) return null;
  if (phase.kind === 'decision' && command === phase.action && phase.selection) {
    if (!phase.selection.options.some(o => o.token === option && !o.disabledReason)) return null;
  } else if (option !== undefined) return null;
  return { eventId: view.eventId, revision: view.revision, mechanic: view.mechanic, command: token, ...(option === undefined ? {} : { option }) };
}

/** A response may update only the same event, source and mechanic, and must advance its revision. */
export function isMechanicSuccessor(current: MechanicSnapshot, next: MechanicSnapshot): boolean {
  return next.eventId === current.eventId && next.mechanic === current.mechanic && next.source === current.source
    && Number.isSafeInteger(next.revision) && next.revision > current.revision;
}

export function validMechanicMaze(phase: Extract<MechanicSnapshot['phase'], { kind: 'maze' }>): boolean {
  return phase.width === r.iceMaze.width && phase.height === r.iceMaze.height &&
    phase.tiles.length === phase.width * phase.height && Number.isSafeInteger(phase.actor) &&
    phase.actor >= 0 && phase.actor < phase.tiles.length && Number.isSafeInteger(phase.lives) && phase.lives >= 0 && phase.lives <= r.iceMaze.lives;
}
