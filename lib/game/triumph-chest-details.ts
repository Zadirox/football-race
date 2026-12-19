import { DICE_SIDES, DICE_TIER_LABEL, type DiceTier } from './dice';
import { TACTICAL_ITEM_IDS, TACTICAL_ITEMS, TACTICAL_INVENTORY_CAPACITY, type TacticalItem } from './tactical-inventory';
import {
  CHEST_LEVEL_LABEL,
  TRIUMPH_CHEST_CONFIG,
  divisionByLevel,
  type CollectionChoice,
  type TriumphChestFamily,
  type TriumphChestLevel,
} from './triumph-chests';

export type TriumphRewardDetailItem = {
  text: string;
  imageKey?: string;
  quantity?: number;
  quantityMin?: number;
  quantityMax?: number;
  rarity?: 'common' | 'rare' | 'epic' | 'legend' | 'legendary' | 'mythic';
};

export type TriumphRewardPublicDetails = {
  version: 'triumph-reward-details-v1';
  family: TriumphChestFamily;
  level: TriumphChestLevel;
  guaranteed: TriumphRewardDetailItem[];
  possible: TriumphRewardDetailItem[];
  conditions: TriumphRewardDetailItem[];
  steps: TriumphRewardDetailItem[];
};

export type TriumphRewardPublicSummary = {
  publicContents: string;
  publicDetails: TriumphRewardPublicDetails;
};

const RARITY_LABEL: Record<string, string> = {
  common: 'Обычная',
  rare: 'Редкая',
  epic: 'Эпическая',
  legend: 'Легендарная',
  legendary: 'Легендарная',
  mythic: 'Мифическая',
};

const RARITY_ORDER = ['common', 'rare', 'epic', 'legend'] as const;
const COSMETIC_RARITY_ORDER = ['rare', 'epic', 'legendary', 'mythic'] as const;

function trim240(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= 240 ? t : t.slice(0, 237).trimEnd() + '...';
}

function diceLabel(tier: DiceTier): string {
  return DICE_TIER_LABEL[tier] ?? tier;
}

function diceRange(tier: DiceTier): string {
  const sides = DICE_SIDES[tier];
  return `1–${sides}`;
}

function tacticalLabel(item: TacticalItem): string {
  return (TACTICAL_ITEMS as Record<string, { label: string }>)[item]?.label ?? item;
}

function tacticalDesc(item: TacticalItem): string {
  return (TACTICAL_ITEMS as Record<string, { description: string }>)[item]?.description ?? '';
}

function collectionLabel(col: CollectionChoice): string {
  return col === 'club' ? 'Клубы' : 'Сборные';
}

function caseOutcomeLabel(outcome: string): string {
  switch (outcome) {
    case 'unlucky': return 'Неудачный исход';
    case 'lucky': return 'Удачный исход';
    case 'big_win': return 'Крупный выигрыш';
    case 'jackpot': return 'Джекпот';
    default: return outcome;
  }
}

function formatCaseContent(c: { kind: string; tier?: DiceTier; count?: number; level?: TriumphChestLevel }): TriumphRewardDetailItem {
  if (c.kind === 'dice' && c.tier) {
    return { text: `${diceLabel(c.tier)} кубик (${diceRange(c.tier)})`, imageKey: `dice/${c.tier}`, quantity: c.count ?? 1 };
  }
  if (c.kind === 'ordinary_pack') {
    return { text: 'Обычный футбольный пак', imageKey: 'pack/ordinary', quantity: c.count ?? 1 };
  }
  if (c.kind === 'promotion_pack') {
    return { text: `Пак повышения${c.level ? ` уровня ${CHEST_LEVEL_LABEL[c.level]}` : ''}`, imageKey: 'pack/promotion', quantity: c.count ?? 1 };
  }
  if (c.kind === 'tactical') {
    return { text: 'Тактический предмет', imageKey: 'tactical/random', quantity: c.count ?? 1 };
  }
  return { text: 'Награда', quantity: c.count ?? 1 };
}

export function buildTriumphRewardSummary(args: {
  family: TriumphChestFamily;
  level: TriumphChestLevel;
  allowedCollections?: CollectionChoice[];
  draftPoolCounts?: Partial<Record<CollectionChoice, number>>;
}): TriumphRewardPublicSummary {
  const level = args.level;
  const division = divisionByLevel(level);
  const cfg = TRIUMPH_CHEST_CONFIG.divisions[division];

  if (args.family === 'promotion_pack') {
    const cards = cfg.promotionPack.cards;
    const allowed = args.allowedCollections?.length ? args.allowedCollections : (['club', 'national'] as CollectionChoice[]);
    const allowedText = allowed.map(collectionLabel).join(' или ');
    const rarities = RARITY_ORDER.map((r) => ({ text: RARITY_LABEL[r] ?? r, imageKey: `rarity/${r}`, rarity: r as TriumphRewardDetailItem['rarity'] }));
    const publicContents = trim240(`Пак повышения: ${cards} ${cards === 1 ? 'карта' : 'карты'}. Доступные коллекции: ${allowedText}. Внутри только карты, которых у вас ещё нет в этой коллекции.`);
    return {
      publicContents,
      publicDetails: {
        version: 'triumph-reward-details-v1',
        family: args.family,
        level,
        guaranteed: [
          { text: `Закрытый пак повышения: ${cards} ${cards === 1 ? 'карта' : 'карты'}`, imageKey: 'pack/promotion', quantity: cards },
          { text: `Коллекция на выбор: ${allowedText}`, imageKey: 'collection/choice' },
        ],
        possible: rarities,
        conditions: [
          { text: 'В пак попадают только карты, которых у вас ещё нет в выбранной коллекции.', imageKey: 'rule/no-duplicates' },
          { text: 'Доступность коллекции зависит от наличия подходящих карт для вашего профиля.', imageKey: 'rule/availability' },
        ],
        steps: [
          { text: 'Выберите коллекцию и подтвердите получение.', imageKey: 'step/choose' },
          { text: 'Пак появится в разделе «Коллекция». Открывается отдельно.', imageKey: 'step/open-later' },
        ],
      },
    };
  }

  if (args.family === 'tactical_set') {
    const count = cfg.tacticalItems;
    const possible = TACTICAL_ITEM_IDS.map((id) => ({
      text: `${tacticalLabel(id as TacticalItem)} — ${tacticalDesc(id as TacticalItem)}`,
      imageKey: `tactical/${id}`,
    }));
    const publicContents = trim240(`Тактический набор: ${count} ${count === 1 ? 'предмет' : count < 5 ? 'предмета' : 'предметов'}. Какие именно предметы выпадут — станет ясно после получения.`);
    return {
      publicContents,
      publicDetails: {
        version: 'triumph-reward-details-v1',
        family: args.family,
        level,
        guaranteed: [
          { text: `Вы получите ${count} ${count === 1 ? 'тактический предмет' : count < 5 ? 'тактических предмета' : 'тактических предметов'}.`, imageKey: 'tactical/set', quantity: count },
        ],
        possible,
        conditions: [
          { text: `В инвентаре хранится до ${TACTICAL_INVENTORY_CAPACITY} тактических предметов.`, imageKey: 'rule/inventory-limit' },
          { text: 'Если свободных слотов не хватает, остальные предметы ждут в очереди.', imageKey: 'rule/overflow' },
        ],
        steps: [
          { text: 'Подтвердите получение набора.', imageKey: 'step/confirm' },
          { text: 'Предметы сразу попадут в тактический инвентарь при наличии свободных слотов.', imageKey: 'step/inventory' },
        ],
      },
    };
  }

  if (args.family === 'scout_draft') {
    const picks = cfg.draft.picks;
    const optionsCount = cfg.draft.options;
    const allowed = args.allowedCollections?.length ? args.allowedCollections : (['club', 'national'] as CollectionChoice[]);
    const allowedText = allowed.map(collectionLabel).join(' или ');
    const poolHints: TriumphRewardDetailItem[] = [];
    for (const col of allowed) {
      const n = args.draftPoolCounts?.[col];
      if (typeof n === 'number' && n >= picks) {
        // Do not reveal exact full pool beyond safe "до N" cap; show available up to optionsCount.
        const shown = Math.min(n, optionsCount);
        poolHints.push({ text: `${collectionLabel(col)}: до ${shown} досье на выбор`, imageKey: `scout/${col}`, quantityMax: shown });
      } else {
        poolHints.push({ text: `${collectionLabel(col)}: доступный пул зависит от вашей коллекции`, imageKey: `scout/${col}` });
      }
    }
    const publicContents = trim240(`Скаутский драфт: выберите ${picks} ${picks === 1 ? 'карту' : 'карты'} из предложенных досье (до ${optionsCount}). Коллекция: ${allowedText}. Без дублей по правилам.`);
    return {
      publicContents,
      publicDetails: {
        version: 'triumph-reward-details-v1',
        family: args.family,
        level,
        guaranteed: [
          { text: `Вы выберете ${picks} ${picks === 1 ? 'карту' : 'карты'} и получите только выбранное.`, imageKey: 'scout/pick', quantity: picks },
          { text: `Вариантов на выбор: до ${optionsCount} досье.`, imageKey: 'scout/options', quantityMax: optionsCount },
        ],
        possible: poolHints.length ? poolHints : [{ text: `Коллекция на выбор: ${allowedText}`, imageKey: 'collection/choice' }],
        conditions: [
          { text: 'До подтверждения показываются только допустимые подсказки без имени, рейтинга, редкости и портрета.', imageKey: 'rule/hidden-identity' },
          { text: 'В драфт не попадают карты, которые уже есть в вашей коллекции этого сезона.', imageKey: 'rule/no-duplicates' },
          { text: 'Если доступных карт меньше обычного, пул может быть сокращён, но выбор сохраняется при достаточном числе карт.', imageKey: 'rule/short-pool' },
        ],
        steps: [
          { text: 'Выберите коллекцию (клубы или сборные).', imageKey: 'step/choose-collection' },
          { text: 'Изучите досье и подтвердите выбор.', imageKey: 'step/confirm-pick' },
        ],
      },
    };
  }

  if (args.family === 'mystery_case') {
    const defs = TRIUMPH_CHEST_CONFIG.caseContents[level];
    const possible: TriumphRewardDetailItem[] = [];
    for (const def of defs) {
      const label = caseOutcomeLabel(def.outcome);
      if (def.contents.length === 0) {
        possible.push({ text: `${label}: без игрового содержимого.`, imageKey: `case/${def.outcome}` });
        continue;
      }
      const parts = def.contents.map((c) => {
        const item = formatCaseContent(c as { kind: string; tier?: DiceTier; count?: number; level?: TriumphChestLevel });
        const qty = item.quantity && item.quantity > 1 ? ` ×${item.quantity}` : '';
        return `${item.text}${qty}`;
      });
      possible.push({ text: `${label}: ${parts.join(', ')}.`, imageKey: `case/${def.outcome}` });
    }
    const publicContents = trim240('Таинственный чемодан: один случайный исход. Возможны кубики, обычные паки, тактические предметы и пак повышения по правилам уровня.');
    return {
      publicContents,
      publicDetails: {
        version: 'triumph-reward-details-v1',
        family: args.family,
        level,
        guaranteed: [
          { text: 'Вы получите один случайный исход из возможных для этого уровня.', imageKey: 'case/random' },
        ],
        possible,
        conditions: [
          { text: 'Показанные группы — это альтернативные исходы, а не совместная выдача.', imageKey: 'rule/alternatives' },
          { text: 'Состав внутри исхода выдаётся вместе только в рамках выпавшего исхода.', imageKey: 'rule/outcome-bundle' },
        ],
        steps: [
          { text: 'Подтвердите открытие чемодана.', imageKey: 'step/confirm' },
          { text: 'После раскрытия увидите фактический итог и получите его содержимое.', imageKey: 'step/reveal' },
        ],
      },
    };
  }

  if (args.family === 'individuality_set') {
    const rarities = COSMETIC_RARITY_ORDER.map((r) => ({ text: RARITY_LABEL[r] ?? r, imageKey: `rarity/${r}`, rarity: r as TriumphRewardDetailItem['rarity'] }));
    const slots: TriumphRewardDetailItem[] = [
      { text: 'Фишка', imageKey: 'cosmetic/token' },
      { text: 'Кубик', imageKey: 'cosmetic/dice_skin' },
      { text: 'След', imageKey: 'cosmetic/frame' },
      { text: 'Аура', imageKey: 'cosmetic/aura' },
    ];
    const publicContents = trim240('Набор индивидуальности: один новый предмет оформления при наличии доступного. Без дублей. При полной коллекции добровольный выбор недоступен.');
    return {
      publicContents,
      publicDetails: {
        version: 'triumph-reward-details-v1',
        family: args.family,
        level,
        guaranteed: [
          { text: 'Один новый предмет индивидуальности, которого у вас ещё нет.', imageKey: 'cosmetic/new-item', quantity: 1 },
        ],
        possible: [...slots, ...rarities],
        conditions: [
          { text: 'Предмет выбирается только из тех, которых ещё нет в вашей коллекции.', imageKey: 'rule/no-duplicates' },
          { text: 'Если собраны все 24 обычных предмета, добровольный выбор этого набора недоступен.', imageKey: 'rule/complete-collection' },
          { text: 'Компенсация применяется только к обязательному бонусу, а не к добровольному выбору.', imageKey: 'rule/compensation-scope' },
        ],
        steps: [
          { text: 'Получите предмет и при желании экипируйте его отдельным действием.', imageKey: 'step/equip' },
        ],
      },
    };
  }

  // racer_pack
  const dice = cfg.racerDice as Partial<Record<DiceTier, number>>;
  const diceItems: TriumphRewardDetailItem[] = (['bronze', 'silver', 'gold'] as DiceTier[])
    .filter((t) => (dice[t] ?? 0) > 0)
    .map((t) => ({ text: `${diceLabel(t)} кубик: бросок ${diceRange(t)}`, imageKey: `dice/${t}`, quantity: dice[t] ?? 0 }));
  const total = diceItems.reduce((n, i) => n + (i.quantity ?? 0), 0);
  const publicContents = trim240(`Набор гонщика: ${total} ${total === 1 ? 'кубик' : total < 5 ? 'кубика' : 'кубиков'} для гонки. Точный состав и диапазоны броска — в подробностях.`);
  return {
    publicContents,
    publicDetails: {
      version: 'triumph-reward-details-v1',
      family: args.family,
      level,
      guaranteed: diceItems,
      possible: [],
      conditions: [
        { text: 'Каждый кубик даёт случайный результат в своём диапазоне. Конкретный ход заранее не гарантируется.', imageKey: 'rule/random-roll' },
      ],
      steps: [
        { text: 'Подтвердите получение набора кубиков.', imageKey: 'step/confirm' },
      ],
    },
  };
}
