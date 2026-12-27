import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { TrialAudioHost } from '@/components/winter-master/map-audio/CityAudioMixer';
const owners = vi.hoisted(() => ({ pack: false, reward: false, packListeners: new Set<() => void>(), rewardListeners: new Set<() => void>() }));
vi.mock('@/lib/ui/pack-audio-ownership', () => ({ isPackAudioHeld: () => owners.pack, subscribePackAudio: (listener: () => void) => { owners.packListeners.add(listener); return () => owners.packListeners.delete(listener); } }));
vi.mock('@/lib/audio', () => ({ isRewardCinematicActive: () => owners.reward, subscribeRewardCinematic: (listener: () => void) => { owners.rewardListeners.add(listener); return () => owners.rewardListeners.delete(listener); } }));
import { MagicCoreAudio, MAGIC_CORE_VOICE } from '@/components/winter-eggs/trial-adapters/magic-core-audio';

const flush = async (count = 40) => { for (let i=0;i<count;i++) await Promise.resolve(); };
function makeHost(musicEnabled = true) {
  const connections: unknown[] = [], sources: FakeSource[] = [], decoded: string[] = [];
  const musicListeners = new Set<() => void>(); const ctxListeners = new Set<() => void>();
  class FakeParam {
    value = 0;
    cancelAndHoldAtTime() {} cancelScheduledValues() {}
    setValueAtTime(value: number) { this.value = value; } setTargetAtTime(value: number) { this.value = value; }
  }
  class FakeGain { gain = new FakeParam(); connect(to: unknown) { connections.push(to); } disconnect() {} }
  class FakeSource {
    buffer?: { clip: string; duration: number }; loop = false; stopped = false; onended: (() => void) | null = null;
    start() { sources.push(this); } stop() { this.stopped = true; this.onended?.(); } connect() {} disconnect() {}
  }
  const context = {
    state: 'running', currentTime: 0, createGain: () => new FakeGain(), createBufferSource: () => new FakeSource(),
    resume: vi.fn(async () => { context.state = 'running'; }),
    addEventListener(_key: string, handler: () => void) { ctxListeners.add(handler); }, removeEventListener(_key: string, handler: () => void) { ctxListeners.delete(handler); },
    async decodeAudioData(bytes: ArrayBuffer) { const clip = new TextDecoder().decode(bytes); decoded.push(clip); return { clip, duration: 5, numberOfChannels: 2 }; },
  };
  const music = new FakeGain(), sfx = new FakeGain(), voice = new FakeGain(), ui = new FakeGain();
  let duckLeases=0;
  const host = { unlock: vi.fn(async ()=> true), getAudioPorts: () => ({ context, music, sfx, voice, ui }), getMusicEnabled: () => musicEnabled, subscribeMusicEnabled: (fn: () => void) => { musicListeners.add(fn); return () => musicListeners.delete(fn); }, acquireCityDuck: () => { duckLeases++; return () => { duckLeases--; }; } };
  return { host: host as unknown as TrialAudioHost, rawHost: host, sources, decoded, musicListeners, ctxListeners, context, connections, music, sfx, voice, duckCount: () => duckLeases, setMusic(on:boolean) { musicEnabled=on; for(const fn of musicListeners)fn(); }, playing:()=>sources.filter(s=>!s.stopped).map(s=>s.buffer?.clip) };
}

describe('ART-11 shared-host audio', () => {
  let requests: string[];
  beforeEach(() => {
    vi.useFakeTimers(); owners.pack=false;owners.reward=false;owners.packListeners.clear();owners.rewardListeners.clear(); requests=[];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { const clip=url.split('/').pop()!.replace('.ogg','');requests.push(clip); return { ok:true, headers:{ get:()=>null }, arrayBuffer: async()=>new TextEncoder().encode(clip).buffer }; }));
  });
  afterEach(() => {vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();});
  it('no host, silent, no network or new AudioContext', async () => { const a=new MagicCoreAudio(()=>null); expect(await a.start()).toBe(false); expect(requests).toEqual([]); a.dispose(); });
  it('one host lease, routes all categories to shared graph, cancels and cleans up', async () => {
    const h=makeHost();const a=new MagicCoreAudio(()=>h.host);
    expect(await Promise.all([a.start(),a.start()])).toEqual([true,true]);await flush();
    expect(h.rawHost.unlock).toHaveBeenCalledTimes(1);expect(h.connections).toContain(h.music);expect(h.connections).toContain(h.sfx);expect(h.connections).toContain(h.voice);expect(h.playing()).toContain('phase-1');expect(h.duckCount()).toBe(1);
    a.dispose();await flush();expect(h.playing()).toEqual([]);expect(h.duckCount()).toBe(0);expect(h.musicListeners.size).toBe(0);expect(h.ctxListeners.size).toBe(0);expect(owners.packListeners.size).toBe(0);expect(owners.rewardListeners.size).toBe(0);
  });
  it('music mute leaves diegetic sounds; phase IV replaces music with heart',async()=>{
    const h=makeHost(false);const a=new MagicCoreAudio(()=>h.host);await a.start();await flush();expect(requests.filter(x=>x.startsWith('phase-'))).toEqual([]);expect(h.playing()).toContain('ring-bed');
    h.setMusic(true);await flush();expect(h.playing()).toContain('phase-1');a.setPhase(2);await flush();expect(h.playing()).toContain('phase-2');a.setPhase(3);await flush();expect(h.playing()).toContain('phase-3');a.setPhase(4);await flush();expect(h.playing()).toContain('heartbeat');expect(h.playing()).not.toContain('phase-3');a.dispose();
  });
  it('pack/award and hidden/mute suppress playback; no stale cue on release',async()=>{
    const h=makeHost();const a=new MagicCoreAudio(()=>h.host);await a.start();await flush();a.cue('hit');await flush();
    owners.pack=true;for(const listener of owners.packListeners)listener();expect(h.playing()).toEqual([]);expect(h.duckCount()).toBe(0);a.cue('perfect');owners.pack=false;for(const l of owners.packListeners)l();await flush();expect(h.playing()).toContain('phase-1');expect(h.playing()).not.toContain('perfect');
    owners.reward=true;for(const l of owners.rewardListeners)l();expect(h.playing()).toEqual([]);owners.reward=false;for(const l of owners.rewardListeners)l();await flush();
    a.setHidden(true);expect(h.playing()).toEqual([]);a.setHidden(false);await flush();expect(h.playing()).toContain('phase-1');a.setMuted(true);expect(h.playing()).toEqual([]);a.dispose();
  });
  it('spam guard, exact secret voice scheduled once, no loop restart after win',async()=>{
    const h=makeHost();const a=new MagicCoreAudio(()=>h.host);await a.start();await flush();a.cue('hit');a.cue('hit');await flush();expect(h.sources.filter(s=>s.buffer?.clip==='hit')).toHaveLength(1);
    a.cue('perfect-win');a.cue('perfect-win');await flush();vi.advanceTimersByTime(1200);await flush();expect(h.sources.filter(s=>s.buffer?.clip==='voice-perfect')).toHaveLength(1);expect(h.playing()).not.toContain('phase-1');expect(MAGIC_CORE_VOICE.perfect).toBe('Так… А ты точно кубокрут? Или тебя из другой игры занесло?');
    a.setHidden(true);a.setHidden(false);await flush();expect(h.playing()).toEqual([]);a.dispose();
  });
  it('mute before activation prevents media requests', async()=> {const h=makeHost();const a=new MagicCoreAudio(()=>h.host);a.setMuted(true);expect(await a.start()).toBe(true);await flush();expect(requests).toEqual([]);a.dispose();});
  it('dispose during async host unlock prevents late sounds', async()=> {const h=makeHost();let done!:(yes:boolean)=>void;h.rawHost.unlock.mockImplementation(()=>new Promise(resolve=>{done=resolve}));const a=new MagicCoreAudio(()=>h.host);const p=a.start();a.dispose();done(true);expect(await p).toBe(false);await flush();expect(requests).toEqual([]);});
  it('uses AAC when Vorbis decoding fails, without parallel versions',async()=> {
    const h=makeHost();const decode=h.context.decodeAudioData.bind(h.context);
    h.context.decodeAudioData=async(bytes:ArrayBuffer)=> {const name=new TextDecoder().decode(bytes); if(!name.endsWith('.m4a')) throw Error('Vorbis');return decode(bytes);};
    const a=new MagicCoreAudio(()=>h.host);await a.start();await flush(160);expect(h.playing()).toContain('phase-1.m4a');expect(h.playing()).toContain('ring-bed.m4a');expect(requests).toContain('phase-1');expect(requests).toContain('phase-1.m4a');
    a.setPhase(2);await flush(120);expect(h.playing()).toContain('phase-2.m4a');a.dispose();
  });

  it('third confirmed defeat reuses existing loss cue and plays distinct Kubych line once',async()=> {
    const h=makeHost();const a=new MagicCoreAudio(()=>h.host);await a.start();await flush(160);
    a.cue('cooldown-lose');a.cue('cooldown-lose');a.cue('lose');await flush();vi.advanceTimersByTime(1200);await flush();
    expect(h.sources.filter(s=>s.buffer?.clip==='lose')).toHaveLength(1);
    expect(h.sources.filter(s=>s.buffer?.clip==='voice-cooldown-lose')).toHaveLength(1);
    expect(h.sources.filter(s=>s.buffer?.clip==='voice-lose')).toHaveLength(0);
    expect(MAGIC_CORE_VOICE['cooldown-lose']).toBe('Ну всё, кубокрут, ядро выдохлось. Дай ему четыре часа, а потом попробуй снова');
    expect(h.playing()).not.toContain('phase-1');a.setHidden(true);a.setHidden(false);await flush();expect(h.playing()).toEqual([]);a.dispose();expect(h.duckCount()).toBe(0);
  });
  it('third defeat voice cannot leak through pack ownership or disposal before deferred start',async()=> {
    const h=makeHost();const a=new MagicCoreAudio(()=>h.host);await a.start();await flush(160);
    a.cue('cooldown-lose');await flush();owners.pack=true;for(const listener of owners.packListeners)listener();vi.advanceTimersByTime(1500);await flush();
    expect(h.sources.filter(s=>s.buffer?.clip==='voice-cooldown-lose')).toHaveLength(0);
    owners.pack=false;for(const listener of owners.packListeners)listener();vi.advanceTimersByTime(1500);await flush();expect(h.playing()).toEqual([]);a.dispose();
    const next=new MagicCoreAudio(()=>h.host);await next.start();await flush(160);next.cue('cooldown-lose');next.dispose();vi.advanceTimersByTime(1500);await flush();expect(h.playing()).toEqual([]);expect(h.duckCount()).toBe(0);
  });

});
