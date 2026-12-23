import { describe, expect, it } from 'vitest';
import { claimEnergyIds, observeEnergyEvents, energyAssets, freshAfterMount, labelFor, strongestEnergy, validEnergyEvent, type EliteEnergyEvent } from '../../components/effects/elite-energy-policy';

const now = Date.parse('2026-12-22T13:00:00Z');
const event = (key = 'confirmed', level: EliteEnergyEvent['level'] = 'x1', awardedAt: string | null = new Date(now).toISOString()): EliteEnergyEvent => ({ key, level, awardedAt });

describe('ART-9 ELITE ENERGY: политика визуального акцента', () => {
  it('использует только канонические уровни и стабильный ID', () => {
    expect(validEnergyEvent(event())).toBe(true);
    expect(validEnergyEvent(event(''))).toBe(false);
    expect(validEnergyEvent({ ...event(), level: 'x0' as EliteEnergyEvent['level'] })).toBe(false);
    expect(validEnergyEvent({ ...event(), level: 'toString' as EliteEnergyEvent['level'] })).toBe(false);
  });
  it('пропускает свежее подтверждение после открытия маршрута', () => {
    expect(freshAfterMount(event(), now - 1000, now)).toBe(true);
    expect(freshAfterMount(event('later','x2',new Date(now+10000).toISOString()), now, now)).toBe(true);
  });
  it('не играет историю, отсутствующее время или далеко будущую метку', () => {
    expect(freshAfterMount(event('old','x1',new Date(now - 60000).toISOString()), now, now)).toBe(false);
    expect(freshAfterMount(event('unknown','x1',null), now, now)).toBe(false);
    expect(freshAfterMount(event('malformed','x1','bad'), now, now)).toBe(false);
    expect(freshAfterMount(event('future','x1',new Date(now + 60001).toISOString()), now, now)).toBe(false);
  });
  it('выбирает одну кульминацию для короткой пачки событий', () => {
    expect(strongestEnergy([event('a'), event('b','x2'), event('c','x1_5')])?.key).toBe('b');
    expect(strongestEnergy([])).toBe(null);
  });
  it('не подменяет уровень и ресурсы при выборе качества', () => {
    expect(labelFor('x1_5')).toBe('×1,5');
    expect(energyAssets('x2', true).mp4).toBe('/assets/art4/elite-energy/ee3-l.mp4');
    expect(energyAssets('x1', false).webm).toBe('/assets/art4/elite-energy/ee1-h.webm');
  });
});

describe('ART-9 ELITE ENERGY: дедупликация маршрута и хранилища', () => {
  it('первый snapshot на любом входе только маркирует историю', () => {
    const first = observeEnergyEvents(null, [event('historical'),event('historical')]);
    expect(first.baseline).toBe(true);
    expect(first.fresh).toEqual([]);
    const update = observeEnergyEvents(first.known, [event('historical'),event('new'),event('new')]);
    expect(update.fresh.map(x=>x.key)).toEqual(['new']);
    expect(observeEnergyEvents(null, [event('new')]).fresh).toEqual([]);
  });
  it('точный стабильный ID переживает refresh, новый визуальный уровень не воспроизводит начисление ещё раз', () => {
    const first = claimEnergyIds(null, [event('ee:42','x1'),event('ee:42','x2')]);
    expect(first.fresh.map(x=>x.key)).toEqual(['ee:42']);
    const second = claimEnergyIds(first.next, [event('ee:42','x2'),event('ee:44','x1_5')]);
    expect(second.fresh.map(x=>x.key)).toEqual(['ee:44']);
    expect(claimEnergyIds(second.next,[event('ee:44','x2')]).fresh).toEqual([]);
  });
  it('уважает старые сохраненные ключи B8.2', () => {
    expect(claimEnergyIds('["ee:old:x1_5"]',[event('ee:old','x2')]).fresh).toEqual([]);
  });
  it('повреждённое хранилище не разрешает незаметно повторить старое начисление', () => {
    expect(()=>claimEnergyIds('{bad json}',[event()])).toThrow();
    expect(()=>claimEnergyIds('{"old":true}',[event()])).toThrow();
    expect(()=>claimEnergyIds('[123]',[event()])).toThrow();
  });
  it('не повторяет свежую историю, поступившую до открытия маршрута', () => {
    expect(freshAfterMount(event('recent','x2',new Date(now-1).toISOString()), now, now)).toBe(false);
  });
});
