import { describe, expect, it } from 'vitest';
import { parseWinterPassStart, winterPassDay } from '@/lib/game/winter-pass-calendar';
import { winterStoryPhase } from '@/lib/game/winter-story-phase';

describe('общий московский календарь пропуска', () => {
  const event = '2026-12-30';
  it('переходит ровно в 09:00 МСК, включая смену года', () => {
    expect(winterPassDay(event, new Date('2026-12-30T05:59:59.999Z'))).toBeNull();
    expect(winterPassDay(event, new Date('2026-12-31T05:59:59.999Z'))).toMatchObject({ day: 1, allowance: 3 });
    expect(winterPassDay(event, new Date('2026-12-31T06:00:00.000Z'))).toMatchObject({ day: 2, allowance: 4 });
    expect(winterPassDay(event, new Date('2027-01-01T06:00:00.000Z'))).toMatchObject({ day: 3, allowance: 3 });
  });
  it('соответствует всем восьми дням и завершает событие без переноса лимита', () => {
    const start = Date.parse(`${event}T06:00:00.000Z`);
    expect(Array.from({ length: 9 }, (_, i) => winterPassDay(event, new Date(start + i * 86_400_000))?.allowance)).toEqual([3,4,3,4,4,5,5,null,undefined]);
    expect(parseWinterPassStart('2027-02-29')).toBeUndefined();
    expect(parseWinterPassStart('2028-02-29')).toBeDefined();
    expect(parseWinterPassStart(' 2028-02-29')).toBeUndefined();
  });
  it('не допускает Кубыча впереди прибытия и сундука, а прочитанное не повторяет', () => {
    const base = { active: true, arrival: false, promotion: false, blocked: false, seen: false };
    expect(winterStoryPhase({ ...base, arrival: true, promotion: true })).toBe('arrival');
    expect(winterStoryPhase({ ...base, promotion: true })).toBe('promotion');
    expect(winterStoryPhase({ ...base, blocked: true })).toBe('waiting');
    expect(winterStoryPhase(base)).toBe('kubych');
    expect(winterStoryPhase({ ...base, seen: true })).toBe('free');
    expect(winterStoryPhase({ ...base, active: false })).toBe('off');
  });
});
