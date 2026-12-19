import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectWinterMotionSound, playWinterDiceCue } from '@/components/map/winter-motion-sound';
import { WINTER_COSMETIC_KEYS } from '@/lib/game/winter-cosmetics-map';

afterEach(() => vi.unstubAllGlobals());

describe('equipped cosmetics roll sound', () => {
  it('uses the winter gameplay mixer and all six original distinct cues', async () => {
    const document = { hidden: false, querySelector: vi.fn(() => null), addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal('document', document);
    vi.stubGlobal('location', { origin: 'http://localhost:3000' });
    const mixer = { stats: () => ({ enabled: true }), getSoundscapePorts: () => ({}), unlock: vi.fn(async () => true) };
    const scope = { play: vi.fn(async () => true), warm: vi.fn(async () => {}), flush: vi.fn(), dispose: vi.fn() };
    const createCueBus = vi.fn((_options: Parameters<Parameters<typeof connectWinterMotionSound>[0]['createCueBus']>[0]) => scope);
    const disconnect = connectWinterMotionSound({ createCueBus }, mixer as never);
    const options = createCueBus.mock.calls[0]?.[0];
    if (!options) throw new Error("Missing registered dice cues");
    const diceCues = options.registry.filter(({ id }) => id.startsWith('dice.'));
    expect(diceCues.map(cue => cue.id)).toEqual(WINTER_COSMETIC_KEYS.map(key => `dice.${key}`));
    expect(new Set(diceCues.map(cue => cue.paths[0])).size).toBe(6);
    expect(diceCues.every(cue => cue.bus === 'gameplay' && /^art\/cosmetics\/v6\/audio\/dice\..+\.preview\.ogg$/.test(cue.paths[0]))).toBe(true);
    expect(await playWinterDiceCue(mixer as never, '06')).toBe(true);
    expect(scope.play).toHaveBeenLastCalledWith('dice.06');
    document.hidden = true;
    expect(await playWinterDiceCue(mixer as never, '01')).toBe(false);
    expect(scope.play).toHaveBeenCalledTimes(1);
    disconnect();
  });
});
