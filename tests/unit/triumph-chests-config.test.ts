import { describe, expect, it } from 'vitest';
import { DICE_SIDES } from '@/lib/game/dice';
import { PROMOTION_REWARD_RULES } from '@/lib/game/winter-promotion-rules';
import {
  TRIUMPH_CHEST_CONFIG,
  TRIUMPH_CHEST_RULES_VERSION,
  assertTriumphChestConfig,
  assertTriumphChestConfigBase,
  assertTriumphChestIndividualityCatalog,
  promotionLevelForChapter,
  racerDiceForLevel,
} from '@/lib/game/triumph-chests';
import {
  WINTER_COSMETIC_CATALOG_VERSION,
  WINTER_ORDINARY_COSMETIC_CATALOG,
  validateWinterOrdinaryCosmeticCatalog,
} from '@/lib/game/winter-cosmetic-catalog';

describe('triumph chest config', () => {
  it('is internally valid and has no racer-dice drift from promotion rules', () => {
    expect(() => assertTriumphChestConfig(TRIUMPH_CHEST_CONFIG)).not.toThrow();
    expect(TRIUMPH_CHEST_CONFIG.version).toBe(TRIUMPH_CHEST_RULES_VERSION);

    for (const division of ['professional', 'master', 'elite', 'legend'] as const) {
      expect(TRIUMPH_CHEST_CONFIG.divisions[division].racerDice).toEqual(PROMOTION_REWARD_RULES.divisions[division].racerDice);
    }
  });

  it('maps promotion chapters to levels without drift', () => {
    expect(promotionLevelForChapter(2)).toBe(1);
    expect(promotionLevelForChapter(3)).toBe(2);
    expect(promotionLevelForChapter(4)).toBe(3);
    expect(promotionLevelForChapter(5)).toBe(4);
    expect(promotionLevelForChapter(1)).toBeNull();
  });

  it('keeps racer dice counts reproducible after config version exists', () => {
    expect(racerDiceForLevel(1)).toEqual({ gold: 1 });
    expect(racerDiceForLevel(2)).toEqual({ gold: 1, silver: 1 });
    expect(racerDiceForLevel(3)).toEqual({ gold: 2 });
    expect(racerDiceForLevel(4)).toEqual({ gold: 2, silver: 1 });
    for (const tier of Object.keys(racerDiceForLevel(4)) as Array<keyof typeof DICE_SIDES>) {
      expect(DICE_SIDES[tier]).toBeGreaterThan(0);
    }
  });

  it('rejects invalid upgrade weights', () => {
    const bad = structuredClone(TRIUMPH_CHEST_CONFIG);
    (bad.extraChestUpgradeWeightsBp[1] as any)[1] = 8499;
    expect(() => assertTriumphChestConfig(bad)).toThrow(/10000/);
  });

  it('has valid case/tactical/individuality tables for all 4 levels', () => {
    for (const level of [1,2,3,4] as const) {
      const d = TRIUMPH_CHEST_CONFIG.divisions[( {1:'professional',2:'master',3:'elite',4:'legend'} as const)[level]];
      expect(d.promotionPack.cards).toBe(level <= 2 ? 1 : 2);
      expect(d.tacticalItems).toBe([1,2,2,3][level-1]);
      expect(d.draft).toEqual([{picks:1,options:3},{picks:1,options:4},{picks:1,options:5},{picks:2,options:5}][level-1]);
      const caseSum = d.caseWeightsBp.unlucky + d.caseWeightsBp.lucky + d.caseWeightsBp.big_win + d.caseWeightsBp.jackpot;
      expect(caseSum).toBe(10000);
      expect(d.caseWeightsBp).toEqual({ unlucky: 3000, lucky: 4500, big_win: 2000, jackpot: 500 });
      const idSum = d.individualityWeightsBp.rare + d.individualityWeightsBp.epic + d.individualityWeightsBp.legendary + d.individualityWeightsBp.mythic;
      expect(idSum).toBe(10000);
      const defs = TRIUMPH_CHEST_CONFIG.caseContents[level];
      expect(defs.map(x=>x.outcome).sort()).toEqual(['big_win','jackpot','lucky','unlucky']);
    }
    expect(Object.values(TRIUMPH_CHEST_CONFIG.tacticalWeightsBp).reduce((a,b)=>a+b,0)).toBe(10000);
    expect(TRIUMPH_CHEST_CONFIG.individualityCatalog).toHaveLength(24);
  });

  it('uses approved Stage 04.2.3 ordinary cosmetic catalog (ids/names/rarities) with no placeholder/env guard dependency', () => {
    const prev = process.env.WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG;
    delete process.env.WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG;
    try {
      expect(() => assertTriumphChestConfig(TRIUMPH_CHEST_CONFIG)).not.toThrow();
      expect(() => assertTriumphChestConfigBase(TRIUMPH_CHEST_CONFIG)).not.toThrow();
      expect(() => assertTriumphChestIndividualityCatalog(TRIUMPH_CHEST_CONFIG)).not.toThrow();
    } finally {
      if (prev === undefined) delete process.env.WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG;
      else process.env.WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG = prev;
    }

    expect(WINTER_COSMETIC_CATALOG_VERSION).toBe('winter-cosmetics-v1');
    expect(validateWinterOrdinaryCosmeticCatalog(WINTER_ORDINARY_COSMETIC_CATALOG)).toEqual({ ok: true });
    expect(WINTER_ORDINARY_COSMETIC_CATALOG).toEqual([
      { id: 'token-01', slot: 'token', rarity: 'epic', nameRu: 'Ледяной чемпион' },
      { id: 'token-02', slot: 'token', rarity: 'epic', nameRu: 'Золотой бутс' },
      { id: 'token-03', slot: 'token', rarity: 'rare', nameRu: 'Снежный ультрас' },
      { id: 'token-04', slot: 'token', rarity: 'legendary', nameRu: 'Обсидиановый форвард' },
      { id: 'token-05', slot: 'token', rarity: 'rare', nameRu: 'Киберфутболист' },
      { id: 'token-06', slot: 'token', rarity: 'mythic', nameRu: 'Король футбола' },
      { id: 'dice-absolute-zero', slot: 'dice', rarity: 'epic', nameRu: 'Абсолютный ноль' },
      { id: 'dice-magma', slot: 'dice', rarity: 'epic', nameRu: 'Магма' },
      { id: 'dice-emperor', slot: 'dice', rarity: 'legendary', nameRu: 'Император' },
      { id: 'dice-matrix', slot: 'dice', rarity: 'rare', nameRu: 'Матрица' },
      { id: 'dice-christmas', slot: 'dice', rarity: 'rare', nameRu: 'Рождественский' },
      { id: 'dice-singularity', slot: 'dice', rarity: 'mythic', nameRu: 'Сингулярность' },
      { id: 'trail-01', slot: 'trail', rarity: 'rare', nameRu: 'Метель' },
      { id: 'trail-02', slot: 'trail', rarity: 'rare', nameRu: 'Огненный рывок' },
      { id: 'trail-03', slot: 'trail', rarity: 'epic', nameRu: 'Неоновая трасса' },
      { id: 'trail-04', slot: 'trail', rarity: 'legendary', nameRu: 'Золотая лихорадка' },
      { id: 'trail-05', slot: 'trail', rarity: 'epic', nameRu: 'Призрачный шаг' },
      { id: 'trail-06', slot: 'trail', rarity: 'mythic', nameRu: 'Разлом пространства' },
      { id: 'aura-01', slot: 'aura', rarity: 'rare', nameRu: 'Полярное сияние' },
      { id: 'aura-02', slot: 'aura', rarity: 'rare', nameRu: 'Снежный барьер' },
      { id: 'aura-03', slot: 'aura', rarity: 'epic', nameRu: 'Аура чемпиона' },
      { id: 'aura-04', slot: 'aura', rarity: 'epic', nameRu: 'Грозовой фронт' },
      { id: 'aura-05', slot: 'aura', rarity: 'legendary', nameRu: 'Тёмная материя' },
      { id: 'aura-06', slot: 'aura', rarity: 'mythic', nameRu: 'Божественное превосходство' },
    ]);

    const bySlot = { token: [] as string[], dice: [] as string[], trail: [] as string[], aura: [] as string[] };
    for (const e of WINTER_ORDINARY_COSMETIC_CATALOG) bySlot[e.slot].push(e.rarity);
    for (const slot of ['token','dice','trail','aura'] as const) {
      expect(bySlot[slot].sort()).toEqual(['epic','epic','legendary','mythic','rare','rare']);
    }
    expect(WINTER_ORDINARY_COSMETIC_CATALOG.some((e) => (e.id as string) === 'christmas-thief')).toBe(false);
  });
});
