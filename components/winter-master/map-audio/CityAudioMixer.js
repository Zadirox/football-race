import { samplePortraitVoice } from '../visual-v61/portraits/motion';
import { residentPreload, residentTracks, residentVoiceDuration, residentVoicePlan } from './ResidentAudio';
import { CITY_COMFORT as comfort } from './CityComfort';
import { CITY_DETAIL_MIN_GAP, WINTER_ACCENTS, WINTER_DISTRICTS, districtDelay } from './WinterDistricts';
import { voiceAssetRevisionQuery } from './VoiceAssetRevision';
const buses = ['music', 'ambience', 'sfx', 'voice'];
const defaults = { master: 1, music: .70, ambience: .68, sfx: .82, voice: .92 };
const clamp = (x, a = 0, b = 1) => Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : a;
const ZONES = [
    { id: 'station', u: .266, v: .218, gain: .21 },
    { id: 'stadium', u: .793, v: .201, gain: .19 },
    { id: 'rink', u: .844, v: .725, gain: .17 },
    { id: 'market', u: .769, v: .584, gain: .17 },
    { id: 'plaza', u: .515, v: .451, gain: .16 },
    { id: 'river', u: .528, v: .839, gain: .19 },
];
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ambientDelay = (kind, fraction) => (kind === 'bell' ? 180 + 180 * clamp(fraction) : 145 + 135 * clamp(fraction)) * 1000;
export function spatialZoneMix(u, v, zoom) {
    const focus = ramp(1.13, 2.85, zoom), scale = 1.36;
    return ZONES.map((z, i) => {
        const d = Math.hypot((z.u - u) * scale, z.v - v);
        const near = 1 / (1 + (d / (.176 - focus * .074)) ** 4);
        return { id: z.id, gain: focus * z.gain * near, pan: clamp((z.u - u) * (1.36 + focus * 1.46) + (i % 2 ? .02 : -.02), -.66, .66), filter: 740 + near * 2350 };
    }).sort((a, b) => b.gain - a.gain);
}
/** Candidate for a finite localized event, not an instruction to start a continuous bed. */
export function spatialBedMix(u, v, zoom) {
    if (zoom <= 2.15)
        return [];
    return spatialZoneMix(u, v, zoom).filter(z => z.gain > .042).slice(0, 1);
}
const systemClock = { now: () => performance.now(), schedule: (fn, delay) => setTimeout(fn, delay), cancel: timer => clearTimeout(timer), random: () => Math.random() };
const fireworkFile = (phase, variant) => 'events/polish-fireworks/' + phase + '-' + (variant + 1) + '.mp3';
const smooth = (a, value, time, fade) => {
    let held = false;
    try {
        if (typeof a.cancelAndHoldAtTime === 'function') {
            a.cancelAndHoldAtTime(time);
            held = true;
        }
    }
    catch { }
    if (!held) {
        const current = a.value;
        a.cancelScheduledValues(time);
        a.setValueAtTime(current, time);
    }
    a.setTargetAtTime(value, time, Math.max(.012, fade * .27));
};
export class CityAudioMixer {
    base;
    clock;
    voiceObserver;
    levels = { ...defaults };
    sceneLevels = { eggs: .45, automaticDialogue: 1 };
    active = true;
    musicMuted = false;
    musicListeners = new Set();
    disposed = false;
    manuallyUnlocked = false;
    ctx;
    graph;
    u = .5;
    v = .5;
    zoom = 1;
    loaded = new Map();
    clipBytes = 0;
    static maxClipBytes = 24 * 1024 * 1024;
    inflight = new Map();
    abort;
    localVoice;
    ambientAccent;
    fireworkOwners = new Map();
    fireworkPlayed = new Map();
    fireworkLoads = 0;
    fireworkLaunchWarm = false;
    localPending = false;
    localVariants = {};
    localStarts = 0;
    localScheduledZone;
    localLastStart = -Infinity;
    localLastByZone = {};
    processingPool = [];
    shots = new Map();
    pending = 0;
    mixTimer;
    duckValue = 1;
    externalDuck = 1;
    trialDuck = 1;
    trialDuckLeases = new Map();
    trialHost = {
        unlock: () => this.unlock(),
        getAudioPorts: () => {
            if (!this.init() || !this.ctx || !this.graph)
                return null;
            return { context: this.ctx, music: this.graph.trialMusic, sfx: this.graph.trialSfx, voice: this.graph.trialVoice, ui: this.graph.ui };
        },
        getMusicEnabled: () => this.active && !this.musicMuted && this.levels.master > 0 && this.levels.music > 0,
        subscribeMusicEnabled: fn => { this.musicListeners.add(fn); return () => { this.musicListeners.delete(fn); }; },
        acquireCityDuck: level => this.acquireTrialDuck(level),
    };
    extraLevels = { ui: .25, cinematics: .45 };
    sceneDucks = new Set();
    lastPlayed = new Map();
    leases = new Map();
    failures = new Map();
    speaking;
    portraitSpeech;
    cueTimers = new Map();
    epochs = new Map();
    hidden = false;
    visibility;
    ambientTimer;
    ambientEpoch = 0;
    ambientLoading = false;
    lastAmbient = -Infinity;
    lastTrain = -Infinity;
    lastTrainCycle;
    lastFestive = -Infinity;
    constructor(base = './audio/city-v4/', clock = systemClock, voiceObserver) {
        this.base = base;
        this.clock = clock;
        this.voiceObserver = voiceObserver;
    }
    getLevels() { return { ...this.levels }; }
    getOutputLevels() {
        const g = this.graph;
        return { master: g?.master.gain.value ?? 0, music: g?.bus.music.gain.value ?? 0, ambience: g?.bus.ambience.gain.value ?? 0, sfx: g?.bus.sfx.gain.value ?? 0, voice: g?.bus.voice.gain.value ?? 0, eggs: g?.eggPort.gain.value ?? 0, ui: g?.ui.gain.value ?? 0, cinematics: g?.cinematics.gain.value ?? 0, trialMusic: g?.trialMusic.gain.value ?? 0, trialVoice: g?.trialVoice.gain.value ?? 0 };
    }
    setMusicMuted(on) {
        if (this.musicMuted === on)
            return;
        this.musicMuted = on;
        this.setLevel('music', this.levels.music);
    }
    getSceneLevels() { return { ...this.sceneLevels }; }
    setSceneLevel(bus, level) {
        this.sceneLevels[bus] = clamp(level);
        const { ctx, graph } = this;
        if (!ctx || !graph)
            return;
        if (bus === 'automaticDialogue' && this.sceneLevels.automaticDialogue === 0) {
            for (const [key, lease] of this.leases)
                if (lease.automatic)
                    this.endScene(key);
        }
        if (bus === 'eggs')
            smooth(graph.eggPort.gain, this.sceneLevels.eggs, ctx.currentTime, .25);
        else
            for (const node of Object.values(graph.auto))
                smooth(node.gain, this.sceneLevels.automaticDialogue, ctx.currentTime, .25);
    }
    stats() { return { initialized: !!this.ctx, state: this.ctx?.state ?? 'locked', enabled: this.active, decoded: this.loaded.size, decodedBytes: this.clipBytes, loading: this.inflight.size, loops: 0, localAmbient: this.localVoice ? 1 : 0, localAmbientStarts: this.localStarts, oneShots: this.shots.size, pending: this.pending, pool: this.processingPool.length, sceneLevels: this.getSceneLevels(), trialDucks: this.trialDuckLeases.size, duckGain: this.duckValue, trialDuckGain: this.trialDuck }; }
    setLevel(bus, level) {
        this.levels[bus] = clamp(level);
        const { ctx, graph } = this;
        if ((bus === 'master' || bus === 'voice') && this.levels[bus] === 0)
            this.speaking?.finish('cancelled');
        if ((bus === 'master' || bus === 'ambience') && this.levels[bus] === 0)
            this.resetAmbient();
        else if (bus === 'master' || bus === 'ambience')
            this.armAmbient();
        if (ctx && graph) {
            const value = (bus === 'master' && !this.active || bus === 'music' && this.musicMuted) ? 0 : this.levels[bus];
            smooth(bus === 'master' ? graph.master.gain : graph.bus[bus].gain, value * (bus === 'sfx' || bus === 'voice' ? this.trialDuck : 1), ctx.currentTime, .25);
            if (bus === 'music' || bus === 'sfx' || bus === 'voice')
                smooth((bus === 'music' ? graph.trialMusic : bus === 'voice' ? graph.trialVoice : graph.trialSfx).gain, value, ctx.currentTime, .25);
        }
        if (bus === 'master' || bus === 'music')
            for (const listener of this.musicListeners)
                listener();
    }
    setEnabled(on) {
        if (this.active === on)
            return;
        this.active = on;
        this.setLevel('master', this.levels.master);
        if (on) {
            this.queueMix();
            this.armAmbient();
            return;
        }
        this.resetAmbient();
        for (const key of [...new Set([...this.cueTimers.keys(), ...this.leases.keys()])])
            this.endScene(key);
        for (const shot of this.shots.values())
            this.endShot(shot, .22);
    }
    init() {
        if (this.disposed)
            return false;
        if (this.ctx)
            return true;
        const C = typeof window !== 'undefined' ? (window.AudioContext ?? window.webkitAudioContext) : undefined;
        if (!C)
            return false;
        try {
            const ctx = this.ctx = new C(), master = ctx.createGain(), input = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
            limiter.threshold.value = -10;
            limiter.knee.value = 12;
            limiter.ratio.value = 7;
            limiter.attack.value = .004;
            limiter.release.value = .24;
            input.connect(limiter);
            limiter.connect(master);
            master.connect(ctx.destination);
            master.gain.value = this.active ? this.levels.master : 0;
            const bus = Object.fromEntries(buses.map(id => [id, ctx.createGain()]));
            const duckMusic = ctx.createGain(), duckAmbience = ctx.createGain();
            const trialMusic = ctx.createGain(), trialSfx = ctx.createGain(), trialVoice = ctx.createGain(), eggPort = ctx.createGain(), eggVoice = ctx.createGain(), rewardPort = ctx.createGain(), sceneScorePort = ctx.createGain(), ui = ctx.createGain(), cinematics = ctx.createGain();
            const auto = Object.fromEntries(['music', 'sfx', 'voice'].map(key => {
                const node = ctx.createGain();
                node.gain.value = this.sceneLevels.automaticDialogue;
                node.connect(key === 'music' ? sceneScorePort : bus[key]);
                return [key, node];
            }));
            eggPort.gain.value = this.sceneLevels.eggs;
            eggPort.connect(input);
            eggVoice.connect(bus.voice);
            rewardPort.gain.value = .68 / (.70 * .45);
            rewardPort.connect(cinematics);
            sceneScorePort.gain.value = (.30 / .45) * (this.sceneDucks.size ? .46 : 1);
            sceneScorePort.connect(cinematics);
            trialMusic.gain.value = this.musicMuted ? 0 : this.levels.music;
            trialSfx.gain.value = this.levels.sfx;
            trialVoice.gain.value = this.levels.voice;
            ui.gain.value = this.extraLevels.ui;
            cinematics.gain.value = this.extraLevels.cinematics;
            duckMusic.gain.value = this.duckValue;
            duckAmbience.gain.value = this.duckValue;
            bus.music.connect(duckMusic);
            bus.ambience.connect(duckAmbience);
            duckMusic.connect(input);
            duckAmbience.connect(input);
            // Existing city SFX/voice run at unity unless a real trial owns a duck lease.
            bus.sfx.connect(input);
            bus.voice.connect(input);
            // Trial score/effects are post-duck, pre-limiter and obey existing categories/master.
            trialMusic.connect(input);
            trialSfx.connect(input);
            trialVoice.connect(input);
            ui.connect(input);
            cinematics.connect(input);
            for (const name of buses)
                bus[name].gain.value = (name === 'music' && this.musicMuted ? 0 : this.levels[name]) * (name === 'sfx' || name === 'voice' ? this.trialDuck : 1);
            this.graph = { master, input, bus, duckMusic, duckAmbience, trialMusic, trialSfx, trialVoice, eggPort, eggVoice, rewardPort, sceneScorePort, ui, cinematics, auto, limiter };
            this.abort = new AbortController();
            return true;
        }
        catch {
            if (this.ctx)
                void this.ctx.close().catch(() => { });
            this.ctx = undefined;
            this.graph = undefined;
            return false;
        }
    }
    async unlock() {
        if (!this.init() || !this.ctx)
            return false;
        this.manuallyUnlocked = true;
        if (!this.visibility && typeof document !== 'undefined') {
            this.visibility = () => {
                this.hidden = document.hidden;
                if (this.hidden) {
                    this.resetAmbient();
                    for (const shot of this.shots.values())
                        this.endShot(shot, .11);
                    for (const key of [...new Set([...this.cueTimers.keys(), ...this.leases.keys()])])
                        this.endScene(key);
                }
                else if (this.ctx && this.ctx.state === 'running') {
                    this.queueMix();
                    this.armAmbient();
                }
            };
            document.addEventListener('visibilitychange', this.visibility);
            this.hidden = document.hidden;
        }
        try {
            if (this.ctx.state !== 'running')
                await this.ctx.resume();
        }
        catch {
            return false;
        }
        if (this.ctx.state !== 'running')
            return false;
        this.queueMix();
        this.armAmbient();
        void this.warmResident();
        if (!this.fireworkLaunchWarm && this.active && !this.hidden && this.levels.master > 0 && this.levels.ambience > 0) {
            // Three ~5KB quiet launch clips after explicit audio unlock only. The first
            // visual launch happens at 80ms; its fuller tail clips stay scene-lazy.
            this.fireworkLaunchWarm = true;
            for (let i = 0; i < 3; i++)
                void this.fetchClip(fireworkFile('launch', i));
        }
        return true;
    }
    getEggAudioOutput() {
        if (!this.init() || !this.ctx || !this.graph)
            return null;
        return { context: this.ctx, destination: this.graph.eggPort, voiceDestination: this.graph.eggVoice, voiceIsAudible: () => this.active && this.levels.master > 0 && this.levels.voice > 0 && this.ctx?.state === 'running', eggIsAudible: () => this.active && this.levels.master > 0 && this.sceneLevels.eggs > 0, duck: (gain = 1, fadeSeconds = .25) => this.duck(gain, fadeSeconds), acquireDuck: (gain = 0.32) => this.acquireTrialDuck(gain) };
    }
    getCinematicAudioOutput() {
        if (!this.ctx || !this.graph || this.ctx.state !== 'running')
            return null;
        return { context: this.ctx, destination: this.graph.rewardPort };
    }
    getSoundscapePorts() {
        if (!this.ctx || !this.graph || this.ctx.state !== 'running')
            return null;
        return { context: this.ctx, music: this.graph.bus.music, gameplay: this.graph.bus.sfx, ui: this.graph.ui, cinematics: this.graph.cinematics, voice: this.graph.bus.voice, ambience: this.graph.bus.ambience };
    }
    setSoundscapeLevel(bus, value) {
        this.extraLevels[bus] = clamp(value);
        if (this.ctx && this.graph)
            smooth(this.graph[bus].gain, this.extraLevels[bus], this.ctx.currentTime, .25);
    }
    getTrialAudioHost() { return this.trialHost; }
    acquireTrialDuck(level) {
        if (this.disposed)
            return () => { };
        const token = Symbol();
        this.trialDuckLeases.set(token, Number.isFinite(level) ? clamp(level, .15, 1) : 1);
        this.applyDuck(.20);
        // Restores other overlays and resident ducks, not an unconditional 100%.
        return () => { if (this.trialDuckLeases.delete(token) && !this.disposed)
            this.applyDuck(.55); };
    }
    duck(gain = 1, fadeSeconds = .62) { this.externalDuck = clamp(gain, .15, 1); this.applyDuck(fadeSeconds); }
    applyDuck(fadeSeconds) {
        let trial = 1;
        for (const lease of this.trialDuckLeases.values())
            trial = Math.min(lease, trial);
        const priorTrial = this.trialDuck;
        this.trialDuck = trial;
        const g = Math.min(this.externalDuck, this.sceneDucks.size ? .46 : 1, trial);
        this.duckValue = g;
        if (this.ctx && this.graph) {
            smooth(this.graph.duckMusic.gain, g, this.ctx.currentTime, fadeSeconds);
            smooth(this.graph.duckAmbience.gain, g, this.ctx.currentTime, fadeSeconds);
            smooth(this.graph.sceneScorePort.gain, (.30 / .45) * (this.sceneDucks.size ? .46 : 1), this.ctx.currentTime, fadeSeconds);
            if (trial !== priorTrial) {
                smooth(this.graph.bus.sfx.gain, this.levels.sfx * trial, this.ctx.currentTime, fadeSeconds);
                smooth(this.graph.bus.voice.gain, this.levels.voice * trial, this.ctx.currentTime, fadeSeconds);
            }
            if (g < .76) {
                this.retireLocal(.38);
                this.retireAccent(.46);
            }
        }
    }
    setCamera(u, v, zoom) {
        if (Math.abs(this.u - u) + Math.abs(this.v - v) < .002 && Math.abs(this.zoom - zoom) < .015)
            return;
        this.u = clamp(u);
        this.v = clamp(v);
        this.zoom = clamp(zoom, 1, 6);
        this.queueMix();
    }
    queueMix() {
        if (this.mixTimer || !this.manuallyUnlocked || this.disposed)
            return;
        this.mixTimer = this.clock.schedule(() => { this.mixTimer = undefined; this.updateLoops(); }, 65);
    }
    async fetchClip(file) {
        const b = this.loaded.get(file);
        if (b) {
            this.loaded.delete(file);
            this.loaded.set(file, b);
            return b;
        }
        const job = this.inflight.get(file);
        if (job)
            return job;
        if (!this.ctx || this.disposed)
            return;
        const ctx = this.ctx;
        const load = (async () => {
            try {
                let response;
                try {
                    response = await fetch(this.base + file + voiceAssetRevisionQuery(file), { signal: this.abort?.signal });
                }
                catch {
                    this.noteFailure(file, 'network');
                    return;
                }
                if (!response.ok) {
                    this.noteFailure(file, 'http-' + response.status);
                    return;
                }
                if (this.disposed)
                    return;
                const bytes = await response.arrayBuffer();
                let result;
                try {
                    result = await ctx.decodeAudioData(bytes);
                }
                catch {
                    this.noteFailure(file, 'decode');
                    return;
                }
                this.failures.delete(file);
                if (this.disposed || ctx !== this.ctx)
                    return;
                const pcmBytes = result.length * result.numberOfChannels * 4;
                if (pcmBytes <= CityAudioMixer.maxClipBytes) {
                    this.loaded.set(file, result);
                    this.clipBytes += pcmBytes;
                    while (this.loaded.size > 32 || this.clipBytes > CityAudioMixer.maxClipBytes) {
                        const first = this.loaded.keys().next().value;
                        if (first === undefined)
                            break;
                        const old = this.loaded.get(first);
                        this.clipBytes -= old.length * old.numberOfChannels * 4;
                        this.loaded.delete(first);
                    }
                }
                return result;
            }
            catch {
                return;
            }
        })();
        this.inflight.set(file, load);
        void load.finally(() => this.inflight.delete(file));
        return load;
    }
    noteFailure(file, reason) {
        this.failures.set(file, reason);
        if (this.failures.size > 48)
            this.failures.delete(this.failures.keys().next().value);
    }
    voiceEvent(e) {
        try {
            this.voiceObserver?.({ ...e, atMs: this.clock.now() });
        }
        catch { /* telemetry must not interrupt playback */ }
    }
    warmedStarters = false;
    async warmResident() {
        if (this.warmedStarters || this.disposed || this.hidden || !this.active)
            return;
        this.warmedStarters = true;
        // Warm the actual configured first spoken line, rather than a neutral file that may
        // have been replaced by a consented take. This is serialized to leave room for beds.
        const first = ['malder-meta', 'klyk-consult', 'fazzy-iq', 'proxy-workout', 'serge-rank']
            .map(key => residentPreload(key).find(file => file.startsWith('voice')))
            .filter((file) => !!file);
        const target = [...new Set([...first, 'sfx/phone.mp3'])];
        for (const file of target) {
            if (this.disposed || this.hidden || !this.active) {
                this.warmedStarters = false;
                return;
            }
            await this.fetchClip(file);
        }
    }
    /** Optional upcoming scheduled scene prep; never starts audio or resumes a context. */
    async preloadResidentScene(key) {
        if (this.disposed || this.hidden || !this.active || !this.ctx || this.sceneLevels.automaticDialogue <= 0)
            return false;
        const files = residentPreload(key);
        const leads = [...files.filter(x => x.startsWith('voice')).slice(0, 2), ...files.filter(x => !x.startsWith('voice')).slice(0, 1)];
        if (!leads.length)
            return false;
        for (const file of leads) {
            if (this.disposed || this.hidden || !this.active)
                return false;
            await this.fetchClip(file);
        }
        return leads.every(file => this.loaded.has(file));
    }
    newShell(buffer, bus, key, automatic = false) {
        if (!this.ctx || !this.graph)
            return;
        const { ctx } = this;
        const shell = this.processingPool.pop() ?? { g: ctx.createGain(), p: ctx.createStereoPanner(), f: ctx.createBiquadFilter() };
        const { g, p, f } = shell, src = ctx.createBufferSource();
        src.buffer = buffer;
        f.type = 'lowpass';
        const time = ctx.currentTime;
        g.gain.cancelScheduledValues(time);
        g.gain.setValueAtTime(0, time);
        p.pan.cancelScheduledValues(time);
        p.pan.setValueAtTime(0, time);
        f.frequency.cancelScheduledValues(time);
        f.frequency.setValueAtTime(18500, time);
        src.connect(f);
        f.connect(p);
        p.connect(g);
        g.connect(automatic && bus !== 'ambience' ? this.graph.auto[bus] : bus === 'music' ? this.graph.sceneScorePort : this.graph.bus[bus]);
        return { g, p, f, src, bus, key };
    }
    disconnect(s) {
        if (s.released)
            return;
        s.released = true;
        try {
            s.src.disconnect();
            s.g.disconnect();
            s.p.disconnect();
            s.f.disconnect();
        }
        catch { }
        if (this.disposed || this.processingPool.length >= 8 || !this.ctx)
            return;
        const time = this.ctx.currentTime;
        for (const p of [s.g.gain, s.p.pan, s.f.frequency])
            p.cancelScheduledValues(time);
        this.processingPool.push({ g: s.g, p: s.p, f: s.f });
    }
    ambientAvailable() {
        return !!this.ctx && this.ctx.state === 'running' && this.manuallyUnlocked && this.active && !this.hidden && !this.disposed;
    }
    resetAmbient() {
        this.ambientEpoch++;
        if (this.ambientTimer !== undefined)
            this.clock.cancel(this.ambientTimer);
        this.ambientTimer = undefined;
        this.localScheduledZone = undefined;
        this.retireLocal(.65);
        this.retireAccent(.46);
        for (const entry of this.fireworkOwners.values())
            this.endFirework(entry);
    }
    canScheduleLocal() {
        return this.ambientAvailable() && this.levels.master > 0 && this.levels.ambience > 0 && this.zoom > 2.15;
    }
    armAmbient() {
        if (!this.canScheduleLocal() || this.ambientTimer !== undefined)
            return;
        const zone = spatialBedMix(this.u, this.v, this.zoom)[0];
        if (!zone)
            return;
        this.localScheduledZone = zone.id;
        const prior = this.localLastByZone[zone.id], now = this.clock.now();
        const wait = Math.max(districtDelay(zone.id, this.clock.random(), prior === undefined), (prior ?? -Infinity) + districtDelay(zone.id, 0) - now, this.localLastStart + CITY_DETAIL_MIN_GAP - now);
        this.ambientTimer = this.clock.schedule(() => {
            this.ambientTimer = undefined;
            this.localScheduledZone = undefined;
            if (!this.canScheduleLocal())
                return;
            const focused = spatialBedMix(this.u, this.v, this.zoom)[0];
            if (focused?.id === zone.id && this.canSoundDistrict())
                void this.startLocal(focused);
            // Busy slots are skipped; no queued noise follows a dialog or tab change.
            this.armAmbient();
        }, wait);
    }
    canSoundDistrict() {
        return !this.localPending && !this.localVoice && !this.ambientLoading && !this.sceneDucks.size && this.duckValue >= .76 &&
            !this.pending && !this.shots.size && this.clock.now() - Math.max(this.lastAmbient, this.localLastStart) >= CITY_DETAIL_MIN_GAP;
    }
    localMix(id) {
        // Pan and occlusion remain tied to the source as the listener moves.
        const z = spatialZoneMix(this.u, this.v, this.zoom).find(q => q.id === id);
        return { ...z, gain: ramp(.027, .155, z.gain) * ramp(2.15, 3.55, this.zoom) };
    }
    async startLocal(zone) {
        const profile = WINTER_DISTRICTS[zone.id], variants = profile.files, previous = this.localVariants[zone.id];
        const ix = previous === undefined ? Math.floor(Math.min(.999, clamp(this.clock.random())) * variants.length) :
            (previous + 1 + Math.floor(Math.min(.999, clamp(this.clock.random())) * (variants.length - 1))) % variants.length;
        const file = variants[ix], epoch = this.ambientEpoch;
        this.localPending = true;
        try {
            const clip = await this.fetchClip(file);
            if (!clip || epoch !== this.ambientEpoch || !this.canScheduleLocal() || this.ambientLoading || this.sceneDucks.size || this.duckValue < .76 || this.pending || this.shots.size || this.clock.now() - Math.max(this.lastAmbient, this.localLastStart) < CITY_DETAIL_MIN_GAP)
                return;
            const current = spatialBedMix(this.u, this.v, this.zoom)[0];
            if (current?.id !== zone.id)
                return;
            const c = this.ctx, tim = c.currentTime;
            const duration = Math.min(4.5, clip.duration);
            if (duration < .4)
                return;
            const shell = this.newShell(clip, 'ambience', 'city-local:' + zone.id);
            if (!shell)
                return;
            const level = profile.gain;
            const v = { shell, zone: zone.id, started: tim, duration, level };
            this.localVoice = v;
            const mix = this.localMix(zone.id);
            shell.p.pan.setValueAtTime(mix.pan, tim);
            shell.f.frequency.setValueAtTime(mix.filter, tim);
            this.setLocalEnvelope(v, mix.gain);
            shell.src.onended = () => {
                if (this.localVoice === v)
                    this.localVoice = undefined;
                this.disconnect(shell);
            };
            try {
                shell.src.start(tim, 0, duration);
                this.localStarts++;
                this.localVariants[zone.id] = ix;
                this.localLastStart = this.clock.now();
                this.localLastByZone[zone.id] = this.localLastStart;
                if (this.ambientTimer !== undefined) {
                    this.clock.cancel(this.ambientTimer);
                    this.ambientTimer = undefined;
                    this.localScheduledZone = undefined;
                }
                this.armAmbient();
            }
            catch {
                this.localVoice = undefined;
                this.disconnect(shell);
            }
        }
        finally {
            this.localPending = false;
        }
    }
    setLocalEnvelope(v, gain) {
        const time = this.ctx.currentTime, remaining = v.started + v.duration - time;
        if (remaining <= .46)
            return;
        smooth(v.shell.g.gain, v.level * gain, time, .67);
        v.shell.g.gain.setTargetAtTime(0, time + Math.max(.03, remaining - .61), .129);
    }
    retireLocal(fade) {
        if (this.localVoice && !this.localVoice.retiring) {
            this.localVoice.retiring = true;
            this.endShot(this.localVoice.shell, fade);
        }
    }
    /** Called at an actual visual departure; not a station-bed loop or a pan-triggered horn. */
    trainDeparture(cycle, u = .306, v = .217) {
        if (!Number.isFinite(cycle) || cycle === this.lastTrainCycle)
            return;
        this.lastTrainCycle = cycle;
        const now = this.clock.now();
        if (this.zoom < 2.1 || Math.hypot((u - this.u) * 1.32, v - this.v) > .23 || now - this.lastTrain < WINTER_ACCENTS.station.gapMs)
            return;
        if (this.ambientShot(WINTER_ACCENTS.station.file, u, v, WINTER_ACCENTS.station.gain))
            this.lastTrain = now;
    }
    /** One soft harmonic detail for an explicitly triggered city show, never an ambient bell loop. */
    festiveBell() {
        const now = this.clock.now();
        if (now - this.lastFestive < WINTER_ACCENTS.plaza.gapMs)
            return;
        if (this.ambientShot(WINTER_ACCENTS.plaza.file, .515, .451, WINTER_ACCENTS.plaza.gain))
            this.lastFestive = now;
    }
    ambientShot(file, u, v, nominal) {
        const now = this.clock.now();
        if (!this.ambientAvailable() || this.levels.master <= 0 || this.levels.ambience <= 0 || this.ambientLoading || this.sceneDucks.size || this.duckValue < .76 || this.pending || this.shots.size || now - Math.max(this.lastAmbient, this.localLastStart) < 13000)
            return false;
        this.retireLocal(.65);
        this.ambientLoading = true;
        const epoch = this.ambientEpoch;
        void this.fetchClip(file).then(clip => {
            if (!clip || epoch !== this.ambientEpoch || !this.ambientAvailable() || this.sceneDucks.size || this.duckValue < .76 || this.shots.size || this.localVoice || this.pending)
                return;
            const c = this.ctx;
            const s = this.newShell(clip, 'ambience', 'city-accent');
            if (!s)
                return;
            this.ambientAccent = { shot: s, u, v, nominal, ends: c.currentTime + clip.duration };
            this.updateAccent(true);
            this.lastAmbient = this.clock.now();
            this.shots.set(s.src, s);
            s.src.onended = () => { if (this.ambientAccent?.shot === s)
                this.ambientAccent = undefined; this.shots.delete(s.src); this.disconnect(s); };
            try {
                s.src.start();
            }
            catch {
                this.ambientAccent = undefined;
                this.shots.delete(s.src);
                this.disconnect(s);
            }
        }).catch(() => { }).finally(() => { this.ambientLoading = false; });
        return true;
    }
    /** Sound events are submitted only by the visible world-layer renderer. */
    fireworkSound(cue) {
        if (!this.fireworkAvailable())
            return;
        const variant = ((cue.variant + cue.shell) % 3 + 3) % 3;
        const mix = this.fireworkMix(cue);
        if (mix.volume < .035)
            return;
        if (cue.phase === 'prepare') {
            if (cue.site === 'roof')
                void this.fetchClip(fireworkFile('launch', variant));
            void this.fetchClip(fireworkFile('burst', variant));
            return;
        }
        if (this.fireworkPlayed.has(cue.id) || this.fireworkLoads >= 3 || cue.lag > .108)
            return;
        const now = this.clock.now(), epoch = this.ambientEpoch;
        this.fireworkPlayed.set(cue.id, now);
        while (this.fireworkPlayed.size > 44)
            this.fireworkPlayed.delete(this.fireworkPlayed.keys().next().value);
        this.fireworkLoads++;
        const file = fireworkFile(cue.phase, variant);
        void this.fetchClip(file).then(buffer => {
            const late = cue.lag + (this.clock.now() - now) / 1000;
            if (!buffer || late > .162 || epoch !== this.ambientEpoch || !this.fireworkAvailable())
                return;
            if (this.fireworkMix(cue).volume < .035)
                return;
            const c = this.ctx, duration = buffer.duration - late;
            if (duration < .13)
                return;
            const live = [...this.fireworkOwners.values()].filter(x => !x.retiring);
            if (live.length >= 3)
                this.endFirework(live[0]);
            if (this.fireworkOwners.size >= 4)
                return;
            this.retireLocal(.34);
            this.retireAccent(.30);
            const source = this.newShell(buffer, 'ambience', 'visible-firework');
            if (!source)
                return;
            const token = { source, spec: cue, end: c.currentTime + duration, nominal: (cue.phase === 'launch' ? .47 : .74) * (cue.site === 'plaza' ? .72 : 1), started: c.currentTime };
            this.fireworkOwners.set(source.src, token);
            this.shots.set(source.src, source);
            this.updateFirework(token, true);
            source.src.onended = () => {
                this.fireworkOwners.delete(source.src);
                this.shots.delete(source.src);
                this.disconnect(source);
            };
            try {
                source.src.start(c.currentTime, late, duration);
            }
            catch {
                this.fireworkOwners.delete(source.src);
                this.shots.delete(source.src);
                this.disconnect(source);
            }
        }).catch(() => { }).finally(() => { this.fireworkLoads--; });
    }
    fireworkAvailable() {
        return this.ambientAvailable() && this.levels.master > 0 && this.levels.ambience > 0 && this.trialDuck > .76;
    }
    fireworkMix(cue) {
        const d = Math.hypot((cue.u - this.u) * 1.34, cue.v - this.v), focus = ramp(1.05, 3.8, this.zoom);
        const close = 1 / (1 + (d / .22) ** 3.6), distance = (1 - focus) * (.37 + .05 * close) + focus * close;
        const voice = (this.speaking || this.sceneDucks.size) ? .42 : 1;
        return { volume: distance * voice, pan: clamp((cue.u - this.u) * (1.3 + focus), -.52, .52), filter: 510 + close * (1200 + 900 * focus) };
    }
    endFirework(entry) {
        if (entry.retiring)
            return;
        entry.retiring = true;
        this.endShot(entry.source, .14);
    }
    updateFirework(entry, initial = false) {
        if (!this.ctx || entry.retiring || entry.source.released || this.ctx.currentTime >= entry.end - .16)
            return;
        if (!this.fireworkAvailable()) {
            this.endFirework(entry);
            return;
        }
        const { volume, pan, filter } = this.fireworkMix(entry.spec), s = entry.source, time = this.ctx.currentTime;
        if (initial) {
            s.p.pan.setValueAtTime(pan, time);
            s.f.frequency.setValueAtTime(filter, time);
            s.g.gain.setTargetAtTime(entry.nominal * volume, time, .028);
        }
        else {
            smooth(s.g.gain, entry.nominal * volume, time, .38);
            smooth(s.p.pan, pan, time, .48);
            smooth(s.f.frequency, filter, time, .60);
        }
        s.g.gain.setTargetAtTime(0, entry.end - .11, .042);
    }
    retireAccent(fade) {
        const cue = this.ambientAccent;
        if (!cue)
            return;
        this.ambientAccent = undefined;
        this.endShot(cue.shot, fade);
    }
    updateAccent(initial = false) {
        const cue = this.ambientAccent, c = this.ctx;
        if (!cue || !c || cue.shot.released || c.currentTime >= cue.ends - .37)
            return;
        const { shot, u, v, nominal, ends } = cue, time = c.currentTime;
        const d = Math.hypot((u - this.u) * 1.3, v - this.v), focus = ramp(1.16, 2.9, this.zoom);
        const loudness = (1 - focus) * .23 + focus * (.07 + .93 / (1 + (d / .155) ** 3));
        const gain = nominal * loudness, pan = clamp((u - this.u) * (1.1 + focus), -.52, .52);
        const lowpass = comfort.accentFilterFloor + comfort.accentFilterRange / (1 + (d / .16) ** 3);
        if (initial) {
            shot.g.gain.setTargetAtTime(gain, time, comfort.accentAttack);
            shot.p.pan.setValueAtTime(pan, time);
            shot.f.frequency.setValueAtTime(lowpass, time);
        }
        else {
            smooth(shot.g.gain, gain, time, .62);
            smooth(shot.p.pan, pan, time, .57);
            smooth(shot.f.frequency, lowpass, time, .72);
        }
        shot.g.gain.setTargetAtTime(0, ends - .36, .065);
    }
    updateLoops() {
        for (const entry of this.fireworkOwners.values())
            this.updateFirework(entry);
        if (!this.hidden && this.active && this.levels.master > 0 && this.levels.ambience > 0 && this.duckValue >= .76)
            this.updateAccent();
        if (!this.canScheduleLocal()) {
            if (this.ambientTimer !== undefined || this.localVoice || this.localPending)
                this.resetAmbient();
            return;
        }
        const focus = spatialBedMix(this.u, this.v, this.zoom)[0], v = this.localVoice;
        if (v && !v.retiring && !v.shell.released && !this.ambientLoading && this.duckValue >= .76) {
            if (focus?.id !== v.zone)
                this.retireLocal(.65);
            else {
                const mix = this.localMix(v.zone), time = this.ctx.currentTime;
                this.setLocalEnvelope(v, mix.gain);
                smooth(v.shell.p.pan, mix.pan, time, .57);
                smooth(v.shell.f.frequency, mix.filter, time, .72);
            }
        }
        // A hover-pan cannot carry an old district's scheduler over to a new district.
        if (this.ambientTimer !== undefined && focus?.id !== this.localScheduledZone) {
            this.clock.cancel(this.ambientTimer);
            this.ambientTimer = undefined;
            this.localScheduledZone = undefined;
        }
        this.armAmbient();
    }
    endShot(shot, fade = .17) {
        if (!this.ctx)
            return;
        smooth(shot.g.gain, 0, this.ctx.currentTime, fade);
        try {
            shot.src.stop(this.ctx.currentTime + fade);
        }
        catch { }
    }
    endScene(key) {
        const lease = this.leases.get(key);
        this.leases.delete(key);
        lease?.cancelPrep?.();
        lease?.voice?.finish('cancelled');
        lease?.clips.clear();
        const timers = this.cueTimers.get(key);
        if (timers)
            for (const t of timers)
                clearTimeout(t);
        this.cueTimers.delete(key);
        this.epochs.set(key, (this.epochs.get(key) ?? 0) + 1);
        if (this.sceneDucks.delete(key))
            this.applyDuck(.68);
        for (const shot of this.shots.values())
            if (shot.key === key)
                this.endShot(shot);
    }
    voiceAvailable(automatic) {
        return !this.disposed && !this.hidden && this.active && this.levels.master > 0 && this.levels.voice > 0 && (!automatic || this.sceneLevels.automaticDialogue > 0);
    }
    /** Pin only the current scene's small group of decoded buffers; the city retains
     * its ordinary bounded LRU. These requests never consume the decorative pool. */
    prepareResidentSpeech(key, automatic = false) {
        const active = this.leases.get(key);
        if (active?.ready)
            return active.ready;
        if (this.disposed || this.hidden || !this.active || (automatic && this.sceneLevels.automaticDialogue <= 0))
            return Promise.resolve();
        this.endScene(key);
        const plan = residentVoicePlan(key), lease = { key, automatic, clips: new Map() };
        this.leases.set(key, lease);
        const voiceSeconds = plan.tracks.reduce((acc, x) => acc + x.seconds, 0);
        const prepLimitMs = Math.min(9000, Math.max(5200, 4000 + plan.tracks.length * 580));
        const guardianMs = prepLimitMs + 1000 * (Math.max(plan.scriptSeconds, voiceSeconds) + plan.tracks.length * 4 + 10);
        const timers = new Set();
        this.cueTimers.set(key, timers);
        timers.add(setTimeout(() => {
            if (this.leases.get(key) !== lease)
                return;
            this.voiceEvent({ kind: 'error', scene: key, reason: 'scene-watchdog' });
            this.endScene(key);
        }, guardianMs));
        this.sceneDucks.add(key);
        this.applyDuck(.32);
        this.voiceEvent({ kind: 'prepare', scene: key, durationMs: guardianMs });
        let started = true;
        let prepTimer;
        lease.ready = Promise.race([
            new Promise(resolve => {
                lease.cancelPrep = () => { started = false; clearTimeout(prepTimer); resolve(); };
                prepTimer = setTimeout(() => {
                    if (this.leases.get(key) === lease)
                        this.voiceEvent({ kind: 'error', scene: key, reason: 'predecode-timeout' });
                    resolve();
                }, prepLimitMs);
            }),
            (async () => {
                if (!this.voiceAvailable(automatic))
                    return;
                if (!await this.unlock() || this.leases.get(key) !== lease)
                    return;
                const files = [...new Set(plan.tracks.map(e => e.file))];
                let cursor = 0;
                await Promise.all(Array.from({ length: Math.min(3, files.length) }, async () => {
                    while (started && this.leases.get(key) === lease && cursor < files.length) {
                        const file = files[cursor++], clip = await this.fetchClip(file);
                        if (!started || this.leases.get(key) !== lease)
                            return;
                        if (clip)
                            lease.clips.set(file, clip);
                        else
                            this.voiceEvent({ kind: 'error', scene: key, file, reason: this.failures.get(file) ?? 'unavailable' });
                    }
                }));
            })().catch(() => this.voiceEvent({ kind: 'error', scene: key, reason: 'predecode' })),
        ]).finally(() => { started = false; clearTimeout(prepTimer); lease.cancelPrep = undefined; });
        return lease.ready;
    }
    // Optional visual observation only. Native onended still owns completion.
    getResidentVoiceMotion(id) {
        const face = this.portraitSpeech, context = this.ctx;
        if (!face || face.id !== id || this.speaking?.key !== face.key || context?.state !== 'running' || !this.voiceAvailable(face.automatic))
            return null;
        return samplePortraitVoice(face.clip.getChannelData(0), face.clip.sampleRate, context.currentTime - face.started);
    }
    /** Same observation as V6.1, with source identity for optional viseme lookup. */
    getResidentVoiceMotionV62(id) {
        const face = this.portraitSpeech;
        const motion = this.getResidentVoiceMotion(id);
        return motion && face ? { ...motion, file: face.file, duration: face.clip.duration } : null;
    }
    playResidentSpeech(cue) {
        const fallback = (reason, duration = residentVoiceDuration(cue)) => {
            this.voiceEvent({ kind: 'fallback', scene: cue.scene, beat: cue.beat, file: track?.file, durationMs: duration * 1000, reason });
            return { duration };
        };
        const track = residentTracks(cue).find(x => x.bus === 'voice');
        if (!track)
            return { duration: 0 };
        const lease = this.leases.get(cue.scene), ctx = this.ctx;
        if (!this.voiceAvailable(cue.automatic === true))
            return fallback('muted-or-hidden');
        if (!ctx || ctx.state !== 'running' || !lease)
            return fallback('audio-unavailable');
        const clip = lease.clips.get(track.file);
        if (!clip)
            return fallback(this.failures.get(track.file) ?? 'not-predecoded');
        if (this.speaking)
            return fallback('unexpected-parallel-owner');
        const s = this.newShell(clip, 'voice', cue.scene, cue.automatic === true);
        if (!s)
            return fallback('graph-unavailable');
        this.spatialShot(s, track, cue);
        this.shots.set(s.src, s);
        let resolve;
        const finished = new Promise(r => { resolve = r; });
        let done = false;
        const durationMs = clip.duration * 1000;
        let timer;
        const finish = (outcome) => {
            if (done)
                return;
            done = true;
            clearTimeout(timer);
            s.src.onended = null;
            if (outcome !== 'natural') {
                try {
                    s.src.stop();
                }
                catch { }
            }
            this.shots.delete(s.src);
            this.disconnect(s);
            if (this.speaking === owner) {
                this.speaking = undefined;
                this.portraitSpeech = undefined;
                try { this._residentDuckRelease?.(); this._residentDuckRelease = undefined; } catch {}
            }
            if (lease.voice === owner)
                lease.voice = undefined;
            this.voiceEvent({ kind: outcome === 'natural' ? 'ended' : outcome === 'cancelled' ? 'cancel' : 'error', scene: cue.scene, beat: cue.beat, file: track.file, durationMs, reason: outcome });
            resolve(outcome);
        };
        const owner = { key: cue.scene, finish };
        this.speaking = owner;
        lease.voice = owner;
        s.src.onended = () => finish('natural');
        try {
            const voiceStart = ctx.currentTime;
            s.src.start();
            this.portraitSpeech = { id: cue.id, key: cue.scene, clip, started: voiceStart, automatic: cue.automatic === true, file: track.file };
            // Smooth duck for speech intelligibility (-10 dB target, fast attack).
            try { this._residentDuckRelease?.(); this._residentDuckRelease = this.acquireTrialDuck(0.32); } catch {}
            timer = setTimeout(() => finish('timeout'), durationMs + 2600);
            this.voiceEvent({ kind: 'start', scene: cue.scene, beat: cue.beat, file: track.file, durationMs });
        }
        catch {
            finish('error');
            return fallback('source-start', clip.duration);
        }
        return { duration: clip.duration, finished };
    }
    residentAudio(cue, standalone = true) {
        const key = cue.scene;
        if (cue.phase === 'end') {
            this.endScene(key);
            this.voiceEvent({ kind: 'scene-end', scene: key, reason: cue.reason ?? 'cancelled' });
            return;
        }
        if (this.disposed || this.hidden || !this.active || (cue.automatic && this.sceneLevels.automaticDialogue <= 0))
            return;
        if (cue.phase === 'start') {
            if (standalone)
                void this.prepareResidentSpeech(key, cue.automatic === true);
            return;
        }
        for (const track of residentTracks(cue)) {
            if (track.bus === 'voice') {
                if (standalone) {
                    const lease = this.leases.get(key);
                    const now = this.clock.now(), dedupe = key + '/' + track.file;
                    if (!lease || now - (this.lastPlayed.get(dedupe) ?? -Infinity) < 680)
                        continue;
                    this.lastPlayed.set(dedupe, now);
                    if (this.lastPlayed.size > 96)
                        this.lastPlayed.delete(this.lastPlayed.keys().next().value);
                    void lease.ready?.then(() => { if (this.leases.get(key) === lease && !this.speaking)
                        this.playResidentSpeech(cue); });
                }
                continue;
            }
            void this.play(track, cue, key);
        }
    }
    spatialShot(s, track, cue) {
        const time = this.ctx.currentTime;
        const distance = Math.hypot(cue.u - this.u, cue.v - this.v) * Math.max(1, this.zoom) * 1.6;
        const spatial = .45 + .55 / (1 + distance);
        // Keep active dialogue intelligible: do not let spatial distance bury speech.
        const factor = track.bus === 'voice' ? Math.max(.72, spatial) : spatial;
        const gain = (track.gain ?? .39) * factor;
        if (track.bus === 'voice')
            s.g.gain.setValueAtTime(gain, time);
        else {
            const music = track.bus === 'music';
            s.g.gain.setValueAtTime(0, time);
            s.g.gain.setTargetAtTime(gain * (music ? comfort.musicGain : comfort.effectGain), time, music ? .10 : .032);
            s.f.frequency.setValueAtTime(music ? comfort.musicFilter : comfort.effectFilter, time);
            const duration = s.src.buffer?.duration ?? 0;
            if (duration > .28)
                s.g.gain.setTargetAtTime(0, time + Math.max(.13, duration - (music ? .28 : .14)), music ? .07 : .038);
        }
        s.p.pan.setValueAtTime(clamp((cue.u - this.u) * (1.4 + this.zoom * .08), -.6, .6), time);
    }
    async play(track, cue, key) {
        if (!this.active || this.hidden || this.disposed || !this.ctx || this.pending >= 4 || (cue.automatic && this.sceneLevels.automaticDialogue <= 0))
            return;
        const time = this.clock.now();
        const voiceKey = key + '/' + track.file;
        if (time - (this.lastPlayed.get(voiceKey) ?? -Infinity) < 680)
            return;
        this.lastPlayed.set(voiceKey, time);
        if (this.lastPlayed.size > 96)
            this.lastPlayed.delete(this.lastPlayed.keys().next().value);
        const epoch = this.epochs.get(key) ?? 0;
        this.pending++;
        const clip = await this.fetchClip(track.file);
        this.pending--;
        if (!clip || this.disposed || this.hidden || !this.active || (cue.automatic && this.sceneLevels.automaticDialogue <= 0) || this.ctx.state !== 'running' || (this.epochs.get(key) ?? 0) !== epoch)
            return;
        if (this.shots.size >= 5)
            return;
        const s = this.newShell(clip, track.bus, key, cue.automatic === true);
        if (!s)
            return;
        this.spatialShot(s, track, cue);
        this.shots.set(s.src, s);
        s.src.onended = () => { this.shots.delete(s.src); this.disconnect(s); };
        try {
            s.src.start();
        }
        catch {
            this.shots.delete(s.src);
            this.disconnect(s);
        }
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        if (this.mixTimer !== undefined)
            this.clock.cancel(this.mixTimer);
        this.resetAmbient();
        if (this.visibility && typeof document !== 'undefined')
            document.removeEventListener('visibilitychange', this.visibility);
        this.abort?.abort();
        for (const timers of this.cueTimers.values())
            for (const t of timers)
                clearTimeout(t);
        this.cueTimers.clear();
        for (const key of this.leases.keys())
            this.endScene(key);
        this.failures.clear();
        this.sceneDucks.clear();
        this.trialDuckLeases.clear();
        this.trialDuck = 1;
        this.duckValue = 1;
        this.graph?.trialMusic.disconnect();
        this.graph?.trialSfx.disconnect();
        this.graph?.trialVoice.disconnect();
        this.graph?.ui.disconnect();
        this.graph?.cinematics.disconnect();
        this.graph?.eggPort.disconnect();
        this.graph?.eggVoice.disconnect();
        this.graph?.rewardPort.disconnect();
        this.graph?.sceneScorePort.disconnect();
        this.musicListeners.clear();
        for (const node of Object.values(this.graph?.auto ?? {}))
            node.disconnect();
        this.epochs.clear();
        for (const s of this.shots.values()) {
            s.src.onended = null;
            try {
                s.src.stop();
            }
            catch { }
            this.disconnect(s);
        }
        if (this.localVoice) {
            const { shell } = this.localVoice;
            this.localVoice = undefined;
            shell.src.onended = null;
            try {
                shell.src.stop();
            }
            catch { }
            this.disconnect(shell);
        }
        this.shots.clear();
        this.fireworkOwners.clear();
        this.fireworkPlayed.clear();
        this.processingPool.length = 0;
        this.loaded.clear();
        this.clipBytes = 0;
        this.inflight.clear();
        this.lastPlayed.clear();
        if (this.ctx && this.ctx.state !== 'closed')
            void this.ctx.close().catch(() => { });
        this.graph = undefined;
    }
}
