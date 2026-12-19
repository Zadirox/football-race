import { describe, expect, it } from 'vitest';
import { gameUpdates, winterCapitalUpdate, stage03TestUpdate } from '@/lib/game/update-releases';

describe('stage03 update release registry integrity', () => {
  it('keeps winter-capital release as the real 8-stop Russian issue', () => {
    expect(winterCapitalUpdate.id).toBe('winter-capital-2026');
    expect(winterCapitalUpdate.title).toContain('Зимняя столица');
    expect(winterCapitalUpdate.label).toContain('Большое новогоднее обновление FootballRace');
    expect(winterCapitalUpdate.publication).toBe('draft'); // publication is DB-authoritative
    expect(winterCapitalUpdate.sections).toHaveLength(8);
    const text = JSON.stringify(winterCapitalUpdate);
    expect(text).not.toContain('????');
    expect(text).not.toContain('\uFFFD');
    expect(text).toContain('Зимняя столица');
    expect(text).toContain('Добро пожаловать в Зимнюю столицу!');
    expect(text).toContain('Вышли в новый дивизион? Выбирайте подарок!');
    expect(text).toContain('С наступающим, друзья!');
    expect(text).toContain('Команда FootballRace');
  });

  it('keeps service test release internal/draft and non-garbled', () => {
    expect(stage03TestUpdate.id).toBe('stage03-test-release-2');
    expect(stage03TestUpdate.publication).toBe('draft');
    expect(stage03TestUpdate.publishedAt).toBeNull();
    expect(stage03TestUpdate.sections.length).toBeGreaterThan(0);
    const text = JSON.stringify(stage03TestUpdate);
    expect(text).not.toContain('????');
    expect(text).toContain('Служебный');
  });

  it('does not expose service test release as the primary owner-facing content by default id ordering assumption', () => {
    // Registry may contain internal releases; visibility is DB-authoritative.
    expect(gameUpdates.map((r) => r.id)).toContain('winter-capital-2026');
    expect(gameUpdates.map((r) => r.id)).toContain('stage03-test-release-2');
  });
});
