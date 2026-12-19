import {describe, expect, it} from 'vitest';
import { publishedUpdates } from '../../lib/game/update-release-state';
import { gameUpdates, winterCapitalUpdate } from '../../lib/game/update-releases';
import { journalStationAt, nextLetterStep } from '../../components/game-updates/journal-view';

describe('winter journal draft', () => {
  it('is never eligible for ordinary game publication', () => {
    expect(winterCapitalUpdate.publication).toBe('draft');
    expect(winterCapitalUpdate.publishedAt).toBeNull();
    expect(publishedUpdates(gameUpdates, Date.UTC(2099, 0, 1))).toEqual([]);
  });

  it('provides eight editorial spreads with distinctly arranged reading sections', () => {
    const sections = winterCapitalUpdate.sections;
    expect(sections.map(section => section.id)).toEqual([
      'welcome', 'city', 'travel', 'rewards', 'identity', 'secrets', 'goals', 'play',
    ]);
    expect(new Set(sections.map(section => section.layout)).size).toBe(8);
  });

  it('does not ship individual cosmetic posters, models or names in editorial data', () => {
    expect(winterCapitalUpdate.sections.find(section => section.id === 'identity')?.media).toBeUndefined();
    expect(winterCapitalUpdate.sections.find(section => section.id === 'secrets')?.media).toBeUndefined();
    expect(JSON.stringify(winterCapitalUpdate)).not.toMatch(/\/art\/cosmetics\/|\/trials\/|Похититель Рождества|Ледяной чемпион|Абсолютный ноль/iu);
  });
});

describe('interactive journal states', () => {
  const sections = [{id:'welcome', top:700},{id:'travel', top:1300},{id:'play',top:2500}];
  it('moves the active station according to the real scroll viewport, clamping the last page', () => {
    expect(journalStationAt(sections, 0, 620, 2500)).toBe('cover');
    expect(journalStationAt(sections, 510, 620, 1900)).toBe('welcome');
    expect(journalStationAt(sections, 1230, 620, 1270)).toBe('travel');
    expect(journalStationAt(sections, 2000, 620, 0)).toBe('play');
  });
  it('processes the seal exactly once and supports immediately readable reduced motion', () => {
    expect(nextLetterStep('sealed', false)).toBe('held');
    expect(nextLetterStep('held', false)).toBe('unfolding');
    expect(nextLetterStep('unfolding', false)).toBe('unfolding');
    expect(nextLetterStep('held', true)).toBe('read');
    expect(nextLetterStep('read', true)).toBe('sealed');
  });
  it('uses only explicitly public, closed reward exhibits in the journal', () => {
    const models = winterCapitalUpdate.sections.flatMap(section => (section.media ?? []).flatMap(item => item.model ?? []));
    expect(models).toEqual(['/assets/packs/3d/professional.glb', '/assets/cases/3d/professional-case.glb']);
  });
});
