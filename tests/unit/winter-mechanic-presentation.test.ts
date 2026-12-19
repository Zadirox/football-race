import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  isMechanicSuccessor, isWinterMechanicCode, mechanicIntent, validMechanicMaze,
  WINTER_MECHANIC_CODES, WINTER_MECHANIC_CUES, WINTER_MECHANIC_PRESENTATION,
} from '@/lib/game/winter-mechanic-presentation';
import { createWinterMechanicPreviewTransport, winterMechanicFixture } from '@/app/winter-master-qa/mechanics/mechanic-fixtures';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';

afterEach(() => vi.unstubAllGlobals());

describe('winter mechanic presentation', () => {
  it('covers exactly 38–54, with original art and isolated fixtures', () => {
    expect(WINTER_MECHANIC_CODES).toEqual(Array.from({ length: 17 }, (_, i) => String(38 + i)));
    for (const mechanic of WINTER_MECHANIC_CODES) {
      expect(WINTER_MECHANIC_PRESENTATION[mechanic].lead).not.toBe('');
      expect(winterMechanicFixture(mechanic, 'normal', 'sys')).toMatchObject({ mechanic, source:'local-preview', revision:0 });
      expect(readFileSync(`public/art/mechanics/${mechanic}.png`).subarray(1,4).toString()).toBe('PNG');
    }
    const cues = [...new Set(Object.values(WINTER_MECHANIC_CUES))];
    expect(cues).toHaveLength(14);
    for (const cue of cues) expect(readFileSync(`public/soundscape/gameplay/${cue}.ogg`).subarray(0,4).toString()).toBe('OggS');
    expect(isWinterMechanicCode('secret')).toBe(false);
    expect(isWinterMechanicCode('55')).toBe(false);
    expect(isWinterMechanicCode(38)).toBe(false);
  });

  it('requires an offered choice, rejects unknown and disabled targets, and never attaches an option to decline', () => {
    const metro = winterMechanicFixture('38', 'normal', 'metro');
    expect(mechanicIntent(metro, 'preview:continue')).toBeNull();
    expect(mechanicIntent(metro, 'preview:continue', 'preview:option:far')).toMatchObject({ option:'preview:option:far' });
    expect(mechanicIntent(metro, 'preview:continue', 'unknown')).toBeNull();
    expect(mechanicIntent(metro, 'preview:decline', 'preview:option:far')).toBeNull();
    expect(mechanicIntent(metro, 'preview:decline')).not.toHaveProperty('option');
    expect(mechanicIntent(winterMechanicFixture('50','normal','targets'), 'preview:continue', 'preview:option:out')).toBeNull();
    expect(mechanicIntent(winterMechanicFixture('45','empty','empty'), 'preview:continue', 'preview:option:shield')).toBeNull();
  });

  it('does not replace a server-confirmed projection with preview, stale, cross-event or cross-mechanic data', () => {
    const first = winterMechanicFixture('51','normal','one');
    const next = { ...first, revision:1 };
    expect(isMechanicSuccessor(first,next)).toBe(true);
    expect(isMechanicSuccessor(first,{ ...next, source:'server-confirmed' })).toBe(false);
    expect(isMechanicSuccessor(first,{ ...next, eventId:'other' })).toBe(false);
    expect(isMechanicSuccessor(first,{ ...next, mechanic:'54' })).toBe(false);
    expect(isMechanicSuccessor(next,first)).toBe(false);
    expect(isMechanicSuccessor(first,{ ...next, revision:Infinity })).toBe(false);
  });

  it('checks maze geometry and exposes only projected movement commands', () => {
    const view = winterMechanicFixture('52', 'normal', 'ice');
    if (view.phase.kind !== 'maze') throw new Error('expected maze');
    expect(validMechanicMaze(view.phase)).toBe(true);
    expect(validMechanicMaze({ ...view.phase, actor:36 })).toBe(false);
    expect(validMechanicMaze({ ...view.phase, lives:3 })).toBe(false);
    expect(mechanicIntent(view, 'preview:move:left')).toBeNull();
    expect(mechanicIntent(view, 'preview:move:right')).toMatchObject({ mechanic:'52' });
  });

  it('preview waiting and result do not claim state changes or manufacture an award', async () => {
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    const first = winterMechanicFixture('50','normal','wait');
    const begin = mechanicIntent(first,'preview:continue','preview:option:north');
    if (!begin) throw new Error('missing fixture action');
    const transport = createWinterMechanicPreviewTransport(first,'normal');
    const signal = new AbortController().signal;
    const second = await transport(begin,signal);
    expect(second.phase).toMatchObject({ kind:'waiting', title:'Ожидание согласия' });
    await expect(transport(begin,signal)).rejects.toThrow('incompatible preview command');
    const refresh = mechanicIntent(second,'preview:refresh');
    if (!refresh) throw new Error('missing fixture refresh');
    const result = await transport(refresh,signal);
    expect(result.phase).toMatchObject({ kind:'receipt', title:'Образец квитанции',
      facts:expect.arrayContaining([{label:'Игровой результат',value:'Не рассчитан'}]) });
  });

  it('uses shared opt-in guard which refuses non-loopback DB/Auth and production Vercel', () => {
    expect(winterPresentationEnabled({})).toBe(false);
    expect(winterPresentationEnabled({FOOTBALLRACE_VISUAL_QA:'1', VERCEL_ENV:'production'})).toBe(false);
    expect(winterPresentationEnabled({FOOTBALLRACE_VISUAL_QA:'1', DATABASE_URL:'postgresql://test.invalid/db'})).toBe(false);
    expect(winterPresentationEnabled({FOOTBALLRACE_VISUAL_QA:'1', DATABASE_URL:'postgresql://127.0.0.1/db'})).toBe(true);
  });
});
