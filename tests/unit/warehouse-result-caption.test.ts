import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error The exact browser module is native JS with no emitted declarations.
import warehouse from '../../public/trials/chaos/warehouse.js';

afterEach(() => vi.unstubAllGlobals());

describe('Warehouse terminal Serge reaction', () => {
  it.each([true, false])('uses the premium terminal slot and retains the original voice, won=%s', (won) => {
    const card = { className: '', dataset: { whResultReaction: '' }, style: { cssText: '' }, textContent: '', remove: vi.fn() };
    vi.stubGlobal('document', { createElement: vi.fn(() => card) });
    const before = vi.fn();
    const host = { querySelector: vi.fn((selector: string) => selector.includes('[data-wh-result-actions]') ? { before } : null) };
    const playVoice = vi.fn();
    const dispose = warehouse.resultReaction({ won }, { isMuted: () => false, playVoice }, host);
    expect(before).toHaveBeenCalledOnce();
    expect(before).toHaveBeenCalledWith(card);
    expect(card.dataset.whResultReaction).toBe(won ? 'win' : 'nok');
    expect(card.textContent).toMatch(/^Серж:/);
    expect(playVoice).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(won ? /warehouse-serge-win\.mp3$/ : /warehouse-serge-nok\.mp3$/), { terminal: true });
    dispose();
    expect(card.remove).toHaveBeenCalledOnce();
  });

  it('keeps the existing legacy terminal slot and the caption when muted', () => {
    const card = { className: '', dataset: {}, style: {}, remove: vi.fn() };
    vi.stubGlobal('document', { createElement: vi.fn(() => card) });
    const before = vi.fn(), playVoice = vi.fn();
    const host = { querySelector: (selector: string) => selector.includes('.ft2-actions') ? { before } : null };
    warehouse.resultReaction({ won: false }, { isMuted: () => true, playVoice }, host);
    expect(before).toHaveBeenCalledExactlyOnceWith(card);
    expect(playVoice).not.toHaveBeenCalled();
  });
});
