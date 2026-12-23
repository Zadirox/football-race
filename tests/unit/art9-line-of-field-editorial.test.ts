import { describe, expect, it } from 'vitest';
import { LINE_AWARDS, LINE_CHAPTERS, LINE_COMPENSATION, LINE_BADGES, LINE_VISUALS } from '../../components/game-updates/line-of-field-data';
import { gameUpdates } from '../../lib/game/update-releases';

describe('ART-9: редакционные примеры «Линии поля»', () => {
  it('сохраняет семь самостоятельных глав и их порядок', () => {
    expect(LINE_CHAPTERS.map(c => c.id)).toEqual(['performance','compensation','analytics','matches','ratings','team','badges']);
  });
  it('отделяет готовые учебные исходы от предварительных состояний', () => {
    expect(LINE_AWARDS.slice(0,3).map(a => a.total)).toEqual(['+10','+15','+20']);
    expect(LINE_AWARDS.slice(3).every(a => a.total === '—' && !('asset' in a))).toBe(true);
    expect(LINE_COMPENSATION.map(c => c.result)).toEqual(['1 серебряный кубик','Кубик не выдаётся','Нового кубика нет']);
  });
  it('не требует публикации черновика для редакционных примеров', () => {
    const update = gameUpdates.find(r => r.id === 'line-of-field-2026-b8');
    expect(update?.publication).toBe('draft');
    expect(update?.publishedAt).toBeNull();
  });
  it('сохраняет ссылки на нативные экраны и обычную коллекцию не заменяет', () => {
    expect(LINE_VISUALS.analytics.links.map(([, url]) => url)).toContain('/analytics?tab=scouting');
    expect(LINE_VISUALS.team.links[0][1]).toBe('/analytics?tab=totw');
    expect(LINE_VISUALS.ratings.links.map(([, url]) => url)).toContain('/ratings?mode=collector');
    expect(LINE_BADGES).toHaveLength(8);
  });
});
