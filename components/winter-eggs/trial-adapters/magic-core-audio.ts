'use client';

import type { TrialAudioHost } from '@/components/winter-master/map-audio/CityAudioMixer';
import { isPackAudioHeld, subscribePackAudio } from '@/lib/ui/pack-audio-ownership';
import { isRewardCinematicActive, subscribeRewardCinematic } from '@/lib/audio';

export type MagicCoreAudioPhase = 1 | 2 | 3 | 4;
export type MagicCoreCue = 'hit' | 'perfect' | 'error' | 'parry' | 'overdrive' | 'pulse' | 'glitch' | 'transition' | 'win' | 'lose' | 'perfect-win' | 'cooldown-lose';
export const MAGIC_CORE_VOICE = {
  1: 'Кубокрут, ядро проснулось. Лови ритм!',
  2: 'Кольца хитрят. Не путай настоящие метки с пустышками.',
  3: 'Перегрузка! Отражай разряды вовремя.',
  4: 'Ещё три точных удара подряд, кубокрут. Соберись!',
  win: 'Так держать, кубокрут! Ядро снова спокойно.',
  lose: 'Не сдавайся, кубокрут. Ядро ещё дождётся тебя.',
  'cooldown-lose': 'Ну всё, кубокрут, ядро выдохлось. Дай ему четыре часа, а потом попробуй снова',
  perfect: 'Так… А ты точно кубокрут? Или тебя из другой игры занесло?',
} as const;

type Ports = NonNullable<ReturnType<TrialAudioHost['getAudioPorts']>>;
type LoopName = 'score' | 'ring' | 'heart';
type Sound = { source: AudioBufferSourceNode; gain: GainNode };
const ASSET = '/audio/magic-core/';
const MAX_BYTES = 380_000; // Every encoded clip below this hard cap.
const COOLDOWN: Record<MagicCoreCue, number> = { hit: .10, perfect: .12, error: .17, parry: .22, overdrive: .9, pulse: .25, glitch: .35, transition: .7, win: 20, lose: 20, 'perfect-win': 20, 'cooldown-lose': 20 };
const SFX_LEVEL: Record<MagicCoreCue, number> = { hit: .40, perfect: .47, error: .44, parry: .52, overdrive: .46, pulse: .45, glitch: .30, transition: .39, win: .74, lose: .62, 'perfect-win': .76, 'cooldown-lose': .62 };
const endCues = new Set<MagicCoreCue>(['win', 'lose', 'perfect-win', 'cooldown-lose']);

function ramp(param: AudioParam, next: number, when: number, delay = .04) {
  // Safari supports cancelScheduledValues but older WebKit lacks cancelAndHoldAtTime.
  const value = param.value;
  try { param.cancelAndHoldAtTime(when); }
  catch { param.cancelScheduledValues(when); param.setValueAtTime(value, when); }
  param.setTargetAtTime(next, when, Math.max(.005, delay));
}

/** A short-lived child of the *existing* city audio mixer. It never owns/starts
 * an independent AudioContext. All assets are original/locally generated and
 * lazily fetched only on explicit trial activation; failure cannot block play.
 * `start()` must be called within the click/key/touch activation handler. */
export class MagicCoreAudio {
  private host: TrialAudioHost | null = null;
  private ports: Ports | null = null;
  private score?: GainNode;
  private sfx?: GainNode;
  private voice?: GainNode;
  private phase: MagicCoreAudioPhase = 1;
  private started = false;
  private dead = false;
  private hidden = false;
  private muted = false;
  private terminal = false;
  private phaseRevision = 0;
  private sceneRevision = 0;
  private voiceRevision = 0;
  private leases: (() => void)[] = [];
  private releaseDuck: (() => void) | null = null;
  private abort = new AbortController();
  private cache = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | null>>();
  private format: 'ogg' | 'm4a' = 'ogg';
  private missing = new Set<string>();
  private loops = new Map<LoopName, { clip: string; sound: Sound }>();
  private desiredLoops = new Map<LoopName, string>();
  private nodes = new Set<Sound>();
  private voiceNode: Sound | null = null;
  private voiceTimer: ReturnType<typeof setTimeout> | null = null;
  private warmRunning = false;
  private cooldown = new Map<MagicCoreCue, number>();
  private startPromise?: Promise<boolean>;

  constructor(private readonly getHost?: () => TrialAudioHost | null) {}

  private allowed() {
    return this.started && !this.dead && !this.hidden && !this.muted && !isPackAudioHeld() && !isRewardCinematicActive() && this.ports?.context.state === 'running';
  }
  private now() { return this.ports?.context.currentTime ?? 0; }

  async start(): Promise<boolean> {
    if (this.dead) return false;
    if (this.ports && this.started) {
      if (this.ports.context.state === 'suspended') { try { await this.ports.context.resume(); } catch { /* Optional audio. */ } }
      this.refresh();
      return this.ports.context.state === 'running';
    }
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.unlock().finally(() => { this.startPromise = undefined; });
    return this.startPromise;
  }

  private async unlock() {
    try {
      this.host = this.getHost?.() ?? null;
      if (!this.host || !await this.host.unlock() || this.dead) return false;
      const p = this.host.getAudioPorts(); if (!p || this.dead) return false;
      this.ports = p;
      try {
        const probe = new Audio();
        if (!probe.canPlayType('audio/ogg; codecs="vorbis"') && probe.canPlayType('audio/mp4; codecs="mp4a.40.2"')) this.format = 'm4a';
      } catch { /* Default Ogg, with AAC decoding fallback below. */ }
      this.score = p.context.createGain(); this.score.gain.value = .38; this.score.connect(p.music);
      this.sfx = p.context.createGain(); this.sfx.gain.value = .82; this.sfx.connect(p.sfx);
      this.voice = p.context.createGain(); this.voice.gain.value = .85; this.voice.connect(p.voice);
      this.leases.push(this.host.subscribeMusicEnabled(() => this.refresh()), subscribePackAudio(() => this.refresh()), subscribeRewardCinematic(() => this.refresh()));
      const stateChange = () => this.refresh();
      p.context.addEventListener('statechange', stateChange);
      this.leases.push(() => p.context.removeEventListener('statechange', stateChange));
      this.started = true;
      this.refresh();
      this.warm();
      if (!this.terminal) this.speak(`voice-${this.phase}`, this.phaseRevision, .35);
      return true;
    } catch { return false; }
  }

  private async load(clip: string): Promise<AudioBuffer | null> {
    if (this.dead || this.missing.has(clip)) return null;
    const cached = this.cache.get(clip); if (cached) return cached;
    const pending = this.pending.get(clip); if (pending) return pending;
    const p = this.ports; if (!p) return null;
    const task = (async () => {
      try {
        const read = async (extension: 'ogg' | 'm4a') => {
          const response = await fetch(`${ASSET}${clip}.${extension}`, { signal: this.abort.signal, cache: 'force-cache' });
          if (!response.ok || Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('size');
          const raw = await response.arrayBuffer();
          if (this.dead || raw.byteLength > MAX_BYTES) throw new Error('stale');
          return p.context.decodeAudioData(raw);
        };
        let audio: AudioBuffer;
        const firstFormat = this.format;
        try { audio = await read(firstFormat); }
        catch (error) {
          // Older WebKit cannot decode Vorbis. Ship a compact local AAC variant;
          // no parallel downloads, ever. Abort on teardown instead of fallback.
          if (this.dead || this.abort.signal.aborted || firstFormat === 'm4a') throw error;
          audio = await read('m4a');
          this.format = 'm4a';
        }
        if (this.dead) return null;
        if (audio.duration > 30 || audio.numberOfChannels > 2) throw new Error('duration');
        if (!clip.startsWith('phase-') || Number(clip.slice(6)) >= this.phase) this.cache.set(clip, audio);
        return audio;
      } catch {
        if (!this.dead) this.missing.add(clip); // Avoid a request storm from a missing optional asset.
        return null;
      } finally { this.pending.delete(clip); }
    })();
    this.pending.set(clip, task); return task;
  }

  private warm() {
    if (this.warmRunning || !this.allowed() || this.terminal || !this.ports) return;
    this.warmRunning = true;
    // Prioritize immediate HUD feedback. Remaining low-size cues + phase loops
    // use two workers and share in-flight fetches with actual playback.
    const next = Math.min(4, this.phase + 1);
    const queue = ['hit', 'perfect', 'error', `voice-${this.phase}`, 'transition', 'lose', 'voice-lose', 'voice-cooldown-lose', 'parry', 'overdrive', 'pulse', 'glitch', `voice-${next}`];
    if (this.phase < 4) queue.unshift('ring-bed');
    if (this.host?.getMusicEnabled() && this.phase <= 3) { queue.unshift(`phase-${this.phase}`); if (next <= 3) queue.push(`phase-${next}`); }
    if (next === 4) queue.push('heartbeat', 'win', 'perfect-win', 'voice-win', 'voice-perfect');
    const worker = async () => { while (this.allowed() && !this.terminal && queue.length) await this.load(queue.shift()!); };
    void Promise.all([worker(), worker()]).finally(() => { this.warmRunning = false; });
  }

  private play(buffer: AudioBuffer, port: GainNode, level: number, loop = false, offset = 0): Sound | null {
    if (!this.allowed() || !this.ports) return null;
    const ctx = this.ports.context;
    let owned: Sound | undefined;
    try {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer; source.loop = loop;
      gain.gain.value = loop ? 0 : level;
      source.connect(gain); gain.connect(port);
      const sound = { source, gain }; owned = sound; this.nodes.add(sound);
      source.onended = () => this.detach(sound);
      source.start(0, Math.max(0, offset % buffer.duration));
      if (loop) ramp(gain.gain, level, ctx.currentTime, .14);
      return sound;
    } catch { if (owned) this.detach(owned); return null; }
  }

  private detach(sound: Sound) {
    this.nodes.delete(sound);
    if (this.voiceNode === sound) { this.voiceNode = null; this.adjustScore(); }
    sound.source.onended = null;
    try { sound.source.disconnect(); sound.gain.disconnect(); } catch { /* Already released. */ }
  }
  private stop(sound: Sound, fade = false) {
    try {
      if (fade) { ramp(sound.gain.gain, 0, this.now(), .055); sound.source.stop(this.now()+.28); }
      else { sound.source.stop(); this.detach(sound); }
    } catch { this.detach(sound); }
  }
  private adjustScore() {
    if (!this.score) return;
    ramp(this.score.gain, this.voiceNode ? .105 : .38, this.now(), this.voiceNode ? .045 : .13);
    if (this.sfx) ramp(this.sfx.gain, this.voiceNode ? .60 : .82, this.now(), .055);
  }
  private stopVoice() {
    this.voiceRevision++;
    if (this.voiceTimer !== null) clearTimeout(this.voiceTimer);
    this.voiceTimer = null;
    const old = this.voiceNode; this.voiceNode = null;
    if (old) this.stop(old);
    this.adjustScore();
  }
  private stopLoops(immediate = false) {
    this.desiredLoops.clear();
    for (const { sound } of this.loops.values()) this.stop(sound, !immediate);
    this.loops.clear();
  }
  private loop(name: LoopName, clip: string | null, level: number, port?: GainNode) {
    const old = this.loops.get(name);
    if (old?.clip === clip || (clip && this.desiredLoops.get(name) === clip)) return;
    if (!clip || !port) {
      this.desiredLoops.delete(name);
      if (old) { this.stop(old.sound, true); this.loops.delete(name); }
      return;
    }
    this.desiredLoops.set(name, clip);
    void this.load(clip).then(buffer => {
      if (this.desiredLoops.get(name) !== clip || !buffer || !this.allowed()) return;
      const previous = this.loops.get(name);
      if (previous?.clip === clip) return;
      if (previous) this.stop(previous.sound, true);
      const s = this.play(buffer, port, level, true);
      if (s) {
        this.loops.set(name, { clip, sound: s });
        this.adjustRing();
      }
      else this.desiredLoops.delete(name);
    });
  }

  private adjustRing() {
    const ring = this.loops.get('ring')?.sound;
    if (!ring?.source.playbackRate || this.phase > 3) return;
    // The local loop breathes faster as more rings engage, no game timing input.
    ramp(ring.source.playbackRate, this.phase === 1 ? 1 : this.phase === 2 ? 1.12 : 1.28, this.now(), .16);
  }

  private refresh() {
    if (!this.allowed()) {
      this.sceneRevision++;
      this.stopVoice(); this.stopLoops(true);
      for (const sound of this.nodes) this.stop(sound);
      this.releaseDuck?.(); this.releaseDuck = null;
      return;
    }
    if (!this.terminal && !this.releaseDuck) this.releaseDuck = this.host?.acquireCityDuck(.22) ?? null;
    if (this.terminal) return;
    this.loop('score', this.phase <= 3 && this.host?.getMusicEnabled() ? `phase-${this.phase}` : null, .73, this.score);
    this.loop('ring', this.phase < 4 ? 'ring-bed' : null, .12, this.sfx);
    this.loop('heart', this.phase === 4 ? 'heartbeat' : null, .46, this.sfx);
    this.adjustRing();
    this.warm();
  }

  setPhase(phase: MagicCoreAudioPhase) {
    if (this.dead || this.terminal || this.phase === phase || phase < 1 || phase > 4) return;
    const prior = this.phase;
    this.phase = phase; this.phaseRevision++;
    if (phase > prior) for (let i=prior; i<phase; i++) this.cache.delete(`phase-${i}`);
    this.stopVoice(); this.refresh();
    if (this.allowed()) { this.cue('transition'); this.speak(`voice-${phase}`, this.phaseRevision, .42); }
  }

  private speak(clip: string, revision: number, delaySeconds: number) {
    this.stopVoice(); if (!this.allowed() || !this.voice) return;
    const voiceVersion = this.voiceRevision;
    const sceneVersion = this.sceneRevision;
    const started = this.now();
    void this.load(clip).then(buffer => {
      if (!buffer || this.voiceRevision !== voiceVersion || this.sceneRevision !== sceneVersion || revision !== this.phaseRevision || !this.allowed() || !this.voice) return;
      const delay = Math.max(0, delaySeconds - (this.now() - started));
      this.voiceTimer = setTimeout(() => {
        this.voiceTimer = null;
        if (this.voiceRevision !== voiceVersion || this.sceneRevision !== sceneVersion || revision !== this.phaseRevision || !this.allowed() || !this.voice) return;
        this.voiceNode = this.play(buffer, this.voice, .72);
        this.adjustScore();
      }, delay*1000);
    });
  }

  cue(kind: MagicCoreCue) {
    if (this.dead || this.terminal) return;
    const terminal = endCues.has(kind);
    if (terminal) {
      this.terminal = true; this.phaseRevision++;
      this.stopVoice(); this.stopLoops();
    }
    if (!this.allowed() || !this.sfx) return;
    const t = this.now(), previous = this.cooldown.get(kind) ?? -Infinity;
    if (t - previous < COOLDOWN[kind]) return;
    this.cooldown.set(kind, t);
    const revision = this.sceneRevision, phaseRevision = this.phaseRevision;
    // The third defeat reuses the already-approved loss stinger, with distinct voice.
    const clip = kind === 'cooldown-lose' ? 'lose' : kind;
    void this.load(clip).then(buffer => {
      if (!buffer || !this.allowed() || !this.sfx || this.sceneRevision !== revision || this.phaseRevision !== phaseRevision || this.now() - t > (terminal ? 2 : .43)) return;
      this.play(buffer, this.sfx, SFX_LEVEL[kind]);
    });
    if (terminal) this.speak(kind === 'perfect-win' ? 'voice-perfect' : `voice-${kind}`, this.phaseRevision, 1.1);
  }

  setMuted(muted: boolean) { if (this.muted !== muted) { this.muted = muted; this.refresh(); } }
  setHidden(hidden: boolean) {
    if (this.hidden === hidden) return;
    this.hidden = hidden; this.refresh();
    if (!hidden && !this.muted && !this.dead && this.ports?.context.state === 'suspended') void this.ports.context.resume().catch(() => undefined);
  }
  dispose() {
    if (this.dead) return;
    this.dead = true; this.sceneRevision++;
    this.abort.abort(); this.stopVoice(); this.stopLoops(true);
    for (const sound of this.nodes) this.stop(sound);
    this.releaseDuck?.(); this.releaseDuck = null;
    this.leases.splice(0).forEach(release => release());
    for (const port of [this.score, this.sfx, this.voice]) try { port?.disconnect(); } catch { /* Already released. */ }
    this.cache.clear(); this.pending.clear(); this.missing.clear(); this.ports = null;
    this.started = false;
  }
}
