import { describe, expect, it } from 'vitest';
import { cellCardContent } from '@/lib/ui/cell-card-content';

const flavor = { title: 'Тики-така', line: 'Три паса назад — и вперёд' };

describe('cellCardContent', () => {
  it('describes all 17 winter mechanics without promising unimplemented grants', () => {
    for (let i = 38; i <= 54; i++) {
      const card = cellCardContent({ idx: 134, kind: 'event', mechanicCode: String(i) }, null);
      expect(card.line.length).toBeGreaterThan(25);
      expect(card.line).not.toBe('Событие пока недоступно.');
      if (i !== 51 && i !== 54) expect(card.note).toContain('недоступно');
    }
  });
  it('never projects winter secret identity or artwork', () => {
    const card = cellCardContent({ idx: 120, kind: 'event', mechanicCode: 'secret' }, null);
    expect(card).toMatchObject({ title: 'Секрет', mechanicCode: null, note: null });
  });
  it('обычная клетка явно называет себя обычной', () => {
    const content = cellCardContent({ idx: 27, kind: 'plain', mechanicCode: null }, flavor);
    expect(content.badge).toBe('Обычная клетка');
    expect(content.tone).toBe('plain');
    expect(content.title).toBe('Тики-така');
    expect(content.line).toBe('Три паса назад — и вперёд');
    expect(content.note).toBeNull();
    expect(content.mechanicCode).toBeNull();
  });

  it('без флейвора остаётся честной заглушкой', () => {
    const content = cellCardContent({ idx: 27, kind: 'plain', mechanicCode: null }, null);
    expect(content.badge).toBe('Обычная клетка');
    expect(content.title).toBe('Обычная клетка');
    expect(content.line).toBe('Здесь ничего не происходит — просто шаг по пути.');
  });

  it('событийная клетка показывает механику и полярность', () => {
    const content = cellCardContent({ idx: 5, kind: 'event', mechanicCode: '01' }, null);
    expect(content.badge).toBe('Позитив');
    expect(content.tone).toBe('positive');
    expect(content.title).toBe('Контратака');
    expect(content.line).toBe('+3 клетки вперёд');
    expect(content.note).toBe('Сработает, когда встанешь на клетку');
    expect(content.mechanicCode).toBe('01');
  });

  it('событие на текущей клетке говорит, что игрок уже стоит', () => {
    const content = cellCardContent({ idx: 9, kind: 'event', mechanicCode: '09' }, null, 'current');
    expect(content.note).toBe('Ты стоишь на этой клетке');
  });

  it('событие позади честно предупреждает, что не сработает', () => {
    const content = cellCardContent({ idx: 9, kind: 'event', mechanicCode: '09' }, null, 'passed');
    expect(content.note).toBe('Клетка позади — событие не сработает');
  });

  it('обычная клетка не пугает срабатыванием события', () => {
    const ahead = cellCardContent({ idx: 27, kind: 'plain', mechanicCode: null }, flavor);
    const passed = cellCardContent({ idx: 27, kind: 'plain', mechanicCode: null }, flavor, 'passed');
    expect(ahead.note).toBeNull();
    expect(passed.note).toBeNull();
  });

  it('старт и финиш помечают себя, когда игрок на них', () => {
    const start = cellCardContent({ idx: 1, kind: 'start', mechanicCode: null }, null, 'current');
    const finish = cellCardContent({ idx: 80, kind: 'finish', mechanicCode: null }, null, 'current');
    expect(start.note).toBe('Ты стоишь на этой клетке');
    expect(finish.note).toBe('Ты дошёл до финиша');
  });

  it('ловушка красится отдельно', () => {
    const content = cellCardContent({ idx: 9, kind: 'event', mechanicCode: '09' }, null);
    expect(content.badge).toBe('Ловушка');
    expect(content.tone).toBe('trap');
  });

  it('событие без известной механики не роняет карточку', () => {
    const content = cellCardContent({ idx: 9, kind: 'event', mechanicCode: '99' }, null);
    expect(content.badge).toBe('Событие');
    expect(content.tone).toBe('neutral');
    expect(content.line).toBe('Описание пока не добавлено');
  });

  it('старт и финиш имеют свои тексты', () => {
    const start = cellCardContent({ idx: 1, kind: 'start', mechanicCode: null }, null);
    expect(start.badge).toBe('Старт');
    expect(start.tone).toBe('start');
    expect(start.title).toBe('Старт');

    const finish = cellCardContent({ idx: 80, kind: 'finish', mechanicCode: null }, null);
    expect(finish.badge).toBe('Финиш');
    expect(finish.tone).toBe('finish');
    expect(finish.line).toContain('Кубок');
  });
});
