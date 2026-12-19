import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  output: vi.fn(),
  muted: vi.fn(() => false),
  mix: vi.fn(() => ({ master: .70, sfx: .45, ui:.25 })),
  fetch: vi.fn(),
}));
vi.mock('@/lib/audio', () => ({ getUiAudioOutput: mocks.output, isMuted: mocks.muted, subscribeMuted: () => () => {} }));
vi.mock('@/components/winter-eggs/winter-mixer-levels', () => ({ readWinterMixer: mocks.mix, winterMixerEvent: 'ui-levels' }));

describe('winter tab transition audio', () => {
  let starts: number[];
  let stops: number[];
  let levels: number[];
  let route: { pathname: string };
  let api: typeof import('@/lib/ui/winter-tab-audio');

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    starts = []; stops = []; levels = [];
    route = { pathname: '/' };
    vi.stubGlobal('window', { location: route });
    vi.stubGlobal('document', { hidden: false });
    vi.stubGlobal('fetch', mocks.fetch);
    mocks.muted.mockReturnValue(false);
    mocks.mix.mockReturnValue({ master:.70, sfx:.45, ui:.25 });
    mocks.fetch.mockImplementation(async () => new Response(new ArrayBuffer(16), { headers: { 'content-type': 'audio/wav' } }));
    const context = {
      currentTime: 1, state:'running',
      decodeAudioData: async () => ({ duration: .172 }),
      createBufferSource: () => ({ context: { currentTime: 1 }, connect() {}, disconnect() {}, start(at: number) { starts.push(at); }, stop(at: number) { stops.push(at); } }),
      createGain: () => ({ gain: { set value(n: number) { levels.push(n); }, setTargetAtTime() {} }, connect() {}, disconnect() {} }),
    };
    mocks.output.mockReturnValue({ context, destination:{} });
    api = await import('@/lib/ui/winter-tab-audio');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('does not request or start audio on an unarmed initial commit or same path', () => {
    api.commitWinterTabAudio('/', '/matches');
    api.armWinterTabAudio('/matches', '/matches');
    api.commitWinterTabAudio('/matches', '/matches');
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(starts).toEqual([]);
  });

  it('opens only once at the confirmed route and closes with the lower asset', async () => {
    api.armWinterTabAudio('/', '/matches');
    expect(starts).toEqual([]);
    route.pathname = '/matches';
    api.commitWinterTabAudio('/', '/matches');
    api.commitWinterTabAudio('/', '/matches');
    await vi.waitFor(() => expect(starts).toEqual([1]));
    api.armWinterTabAudio('/matches', '/');
    route.pathname = '/';
    api.commitWinterTabAudio('/matches', '/');
    await vi.waitFor(() => expect(starts).toHaveLength(2));
    expect(mocks.fetch.mock.calls.map(([url]) => url)).toEqual([
      '/audio/navigation/winter-tab-open.wav',
      '/audio/navigation/winter-tab-close.wav',
    ]);
    expect(stops).toEqual([1.01]);
    expect(starts[1]).toBeGreaterThanOrEqual(stops[0]!);
  });

  it('drops a redirected or replaced route intent and ignores a canceled active tab', async () => {
    api.armWinterTabAudio('/', '/collection');
    route.pathname = '/login';
    api.commitWinterTabAudio('/', '/login');
    api.armWinterTabAudio('/login', '/ratings');
    api.cancelWinterTabAudio();
    route.pathname = '/ratings';
    api.commitWinterTabAudio('/login', '/ratings');
    await new Promise(resolve => setTimeout(resolve,30));
    expect(starts).toEqual([]);
  });

  it('does not unlock in global mute or at zero effects/zero UI', () => {
    mocks.muted.mockReturnValue(true);
    api.armWinterTabAudio('/', '/matches');
    mocks.muted.mockReturnValue(false);
    mocks.mix.mockReturnValue({ master:.70, sfx:0, ui:.25 });
    api.armWinterTabAudio('/', '/matches');
    mocks.mix.mockReturnValue({ master:.70, sfx:.45, ui:0 });
    api.armWinterTabAudio('/', '/matches');
    expect(mocks.output).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('keeps peak gain bounded at full sliders', async () => {
    mocks.mix.mockReturnValue({ master:1, sfx:1, ui:1 });
    api.armWinterTabAudio('/', '/matches');
    route.pathname = '/matches';
    api.commitWinterTabAudio('/', '/matches');
    await vi.waitFor(() => expect(starts).toHaveLength(1));
    expect(levels).toEqual([1]);
  });

  it('uses the trusted primary click and does not take modified or programmatic input', () => {
    const click={ defaultPrevented:false, button:0, metaKey:false, ctrlKey:false, shiftKey:false, altKey:false, nativeEvent:{isTrusted:true} };
    expect(api.isPlainTabInput(click)).toBe(true);
    expect(api.isPlainTabInput({...click, ctrlKey:true})).toBe(false);
    expect(api.isPlainTabInput({...click, nativeEvent:{isTrusted:false}})).toBe(false);
    expect(api.isPlainTabInput({...click, defaultPrevented:true})).toBe(false);
  });
});
