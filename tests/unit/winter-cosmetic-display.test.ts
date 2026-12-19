import { expect, it } from 'vitest';
import { WINTER_MODEL_CATALOG } from '@/components/winter-cosmetics/catalog';
import { WINTER_EFFECT_CATALOG } from '@/components/winter-cosmetics/effects';
import { WINTER_ORDINARY_COSMETIC_CATALOG } from '@/lib/game/winter-cosmetic-catalog';

it('maps the 24 approved ordinary names to original models and effects, excluding the 8/8 bonus', () => {
  const ordinaryLabels = WINTER_ORDINARY_COSMETIC_CATALOG.map((item) => item.nameRu);
  const modelLabels = [...WINTER_MODEL_CATALOG.tokens, ...WINTER_MODEL_CATALOG.dice].map((item) => item.label);
  const effectLabels = [...WINTER_EFFECT_CATALOG.trails, ...WINTER_EFFECT_CATALOG.auras.slice(0, 6)].map((item) => item.label);
  expect([...modelLabels, ...effectLabels]).toEqual(ordinaryLabels);
  expect(new Set(ordinaryLabels).size).toBe(24);
  for (const name of ordinaryLabels) expect(name).toMatch(/^[А-ЯЁа-яё ]+$/u);
  expect(WINTER_MODEL_CATALOG.dice[0].label).toBe('Абсолютный ноль');
  expect(WINTER_EFFECT_CATALOG.auras[6]).toMatchObject({ id: 'christmas-thief', label: 'Похититель Рождества' });
  expect(ordinaryLabels).not.toContain('Похититель Рождества');
});
