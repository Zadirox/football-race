import { eggComfort } from '../map-audio/CityComfort';
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// Match the old SFX→master level at canonical defaults, after separating dialogue.
const REFERENCE_GAIN = .8 * .62 * .55;
// Speech trim for the standalone (no shared host) fallback only.
// Shared host: voice routes through the mixer voice bus (master+voice sliders),
// so we must not bake an extra SFX/master reduction into it.
const SPEECH_TRIM = .45 / .65;
const SHARED_VOICE_GAIN = 0.82;
// Emergency peak guard: unity below −3.1 dBFS, soft knee, bounded at 0.9 per sample.
// The cue trims do daily gain staging; this does not globally turn down speech or music.
export function eggPeakCurve() {
    const curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) {
        const x = i / (curve.length - 1) * 2 - 1, m = Math.abs(x);
        curve[i] = Math.sign(x) * (m <= .70 ? m : .70 + .20 * Math.tanh((m - .70) / .20));
    }
    return curve;
}
export class EggAudio {
    onDuck;
    output;
    ctx;
    graphs;
    shared;
    ownsContext = false;
    decode;
    inFlight = new Map();
    cache = new Map();
    cacheBytes = 0;
    static maxCacheBytes = 24 * 1024 * 1024;
    queued = [];
    wip = 0;
    voices = new Set();
    previewVoices = new Set();
    previewGeneration = 0;
    generation = 0;
    baseDuck = 1;
    appliedDuck = 1;
    speech = new Set();
    applyDuck(fade) {
        // ~-10 dB duck during speech (0.32 linear) for clarity over music.
        const next = Math.min(this.baseDuck, this.speech.size ? 0.32 : 1);
        if (next === this.appliedDuck)
            return;
        this.appliedDuck = next;
        try {
            if (this.shared?.acquireDuck) {
                if (next < 1) {
                    const release = this.shared.acquireDuck(next);
                    const prev = this._duckRelease;
                    this._duckRelease = release;
                    if (prev) prev();
                } else if (this._duckRelease) {
                    const release = this._duckRelease;
                    this._duckRelease = undefined;
                    release();
                }
            } else if (this.onDuck) {
                this.onDuck(next, fade);
            } else if (this.shared?.duck) {
                this.shared.duck(next, fade);
            }
        } catch { /* Optional host bus. */ }
    }
    closed = false;
    abort = new AbortController();
    volume = .36;
    master = .8;
    /** Optional host music hook. The demo has no always-on music. */
    constructor(onDuck, output) {
        this.onDuck = onDuck;
        this.output = output;
    }
    get(url) {
        const found = this.cache.get(url);
        if (found) {
            this.cache.delete(url);
            this.cache.set(url, found);
            return Promise.resolve(found);
        }
        const pending = this.inFlight.get(url);
        if (pending)
            return pending;
        const p = fetch(url, { signal: this.abort.signal }).then(response => {
            if (!response.ok)
                throw Error('Missing local audio');
            return response.arrayBuffer();
        }).then(data => {
            if (this.closed)
                throw Error('Audio closed');
            this.decode ??= new OfflineAudioContext(2, 1, 32000);
            return this.decode.decodeAudioData(data);
        }).then(buffer => {
            const bytes = buffer.length * buffer.numberOfChannels * 4;
            if (!this.closed && bytes <= EggAudio.maxCacheBytes) {
                this.cache.set(url, buffer);
                this.cacheBytes += bytes;
                while (this.cache.size > 64 || this.cacheBytes > EggAudio.maxCacheBytes) {
                    const key = this.cache.keys().next().value;
                    const old = this.cache.get(key);
                    this.cache.delete(key);
                    this.cacheBytes -= old.length * old.numberOfChannels * 4;
                }
            }
            return buffer;
        }).finally(() => { this.inFlight.delete(url); });
        this.inFlight.set(url, p);
        return p;
    }
    /** No audible context or playback until a trusted user gesture. */
    prewarm(urls) {
        if (this.closed)
            return;
        this.queued = [...new Set([...this.queued, ...urls])].filter(u => !this.cache.has(u) && !this.inFlight.has(u)).slice(0, 68);
        this.pump();
    }
    pump() {
        while (!this.closed && this.wip < 2 && this.queued.length) {
            const u = this.queued.shift();
            this.wip++;
            void this.get(u).catch(() => { }).finally(() => {
                this.wip--;
                setTimeout(() => this.pump(), 15);
            });
        }
    }
    setLevels(master, volume) {
        this.master = clamp(master, 0, 1);
        this.volume = clamp(volume, 0, 1);
        if (this.graphs && this.ctx) {
            // A shared host applies category and master once; no local multiplier from sliders.
            for (const [kind, graph] of Object.entries(this.graphs)) {
                const gain = this.shared ? (kind === 'voice' ? SHARED_VOICE_GAIN : REFERENCE_GAIN) : this.master * this.volume * .55;
                graph.gain.gain.setTargetAtTime(gain, this.ctx.currentTime, .062);
            }
        }
    }
    setup() {
        if (this.ctx)
            return this.ctx;
        const shared = this.output?.() ?? undefined;
        // When the host advertises a graph, failing to initialize it is not permission
        // to route audio around its controls / output limiter.
        if (this.output && !shared)
            return undefined;
        this.shared = shared;
        const ctx = this.ctx = shared?.context ?? new AudioContext();
        this.ownsContext = !shared;
        const chain = (dest, kind = 'egg') => {
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -16;
            compressor.knee.value = 12;
            compressor.ratio.value = 12;
            compressor.attack.value = .004;
            compressor.release.value = .15;
            const input = ctx.createGain(), gain = ctx.createGain(), peak = ctx.createWaveShaper();
            gain.gain.value = shared ? (kind === 'voice' ? SHARED_VOICE_GAIN : REFERENCE_GAIN) : this.master * this.volume * .55;
            gain.channelCountMode = 'max';
            peak.curve = eggPeakCurve();
            input.connect(compressor);
            compressor.connect(peak);
            peak.connect(gain);
            gain.connect(dest);
            return { input, compressor, peak, gain };
        };
        this.graphs = {
            egg: chain(shared?.destination ?? ctx.destination, 'egg'),
            voice: chain(shared?.voiceDestination ?? ctx.destination, 'voice'),
        };
        return ctx;
    }
    fade(voices) {
        const ctx = this.ctx;
        if (ctx)
            for (const v of voices) {
                try {
                    const t = ctx.currentTime;
                    const g = v.gain.gain;
                    if (typeof g.cancelAndHoldAtTime === 'function')
                        g.cancelAndHoldAtTime(t);
                    else {
                        g.cancelScheduledValues(t);
                        g.setValueAtTime(g.value, t);
                    }
                    g.linearRampToValueAtTime(0, t + .09);
                    v.node.stop(t + .10);
                }
                catch { /* Already ended. */ }
            }
    }
    stopPreview() { this.previewGeneration++; this.fade(this.previewVoices); }
    stop() {
        this.generation++;
        this.stopPreview();
        this.fade(this.voices);
        for (const v of this.voices)
            clearTimeout(v.speechTimer);
        this.speech.clear();
        this.baseDuck = 1;
        this.applyDuck(.45);
    }
    preview(cues, indexTime, length) {
        // Chrome/Safari may block pointer-hover audio before a trusted page gesture.
        // Never queue a pending preview that would burst once a later click unlocks sound.
        if (!this.ctx && navigator.userActivation?.hasBeenActive !== true)
            return;
        this.play(cues, indexTime, length, false, true);
    }
    play(cues, indexTime, sceneLength, duck = false, isPreview = false) {
        if (this.closed || !cues.length || !this.master || !this.volume)
            return;
        if (isPreview) {
            if (this.voices.size)
                return;
            this.stopPreview();
        }
        else
            this.stop();
        const generation = isPreview ? this.previewGeneration : this.generation;
        const voices = isPreview ? this.previewVoices : this.voices;
        try {
            const outputContext = this.setup();
            if (!outputContext)
                return;
            const ctx = outputContext;
            if (duck && this.shared?.eggIsAudible?.() !== false) {
                this.baseDuck = .42;
                this.applyDuck(.20);
            }
            void ctx.resume().then(() => {
                const anchor = ctx.currentTime - Math.max(0, performance.now() / 1000 - indexTime);
                for (const cue of cues.slice(0, 12)) {
                    const ready = this.cache.get(cue.url);
                    if (ready)
                        launch.call(this, ready, cue);
                    else
                        void this.get(cue.url).then(b => launch.call(this, b, cue)).catch(() => { });
                }
                function launch(buf, cue) {
                    if (generation !== (isPreview ? this.previewGeneration : this.generation) || ctx.state !== 'running' || voices.size >= (isPreview ? 3 : 12))
                        return;
                    const ideal = anchor + cue.at, begin = Math.max(ctx.currentTime + .008, ideal);
                    const skip = Math.max(0, begin - ideal), remain = Math.min(buf.duration, cue.length ?? Infinity, sceneLength - cue.at) - skip;
                    if (remain < .06)
                        return; // An unavailable clip cannot reset the visual clock or play behind the gag.
                    const node = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
                    const profile = eggComfort(cue.url, isPreview);
                    node.buffer = buf;
                    pan.pan.value = clamp(cue.pan * profile.pan, -1, 1);
                    const filter = profile.hz ? ctx.createBiquadFilter() : undefined;
                    if (filter) {
                        filter.type = 'lowpass';
                        filter.frequency.value = profile.hz;
                        filter.Q.value = .49;
                        node.connect(filter);
                        filter.connect(gain);
                    }
                    else
                        node.connect(gain);
                    const lvl = clamp(cue.gain, 0, 1.3) * profile.gain, end = begin + remain, fade = Math.min(profile.tail, remain * .3);
                    gain.gain.setValueAtTime(0, begin);
                    gain.gain.linearRampToValueAtTime(lvl, begin + Math.min(profile.attack, remain * .25));
                    gain.gain.setValueAtTime(lvl, end - fade);
                    gain.gain.linearRampToValueAtTime(0, end);
                    gain.connect(pan);
                    pan.connect(this.graphs[profile.voice ? 'voice' : 'egg'].input);
                    const voice = { node, gain, pan, filter };
                    voices.add(voice);
                    node.onended = () => {
                        clearTimeout(voice.speechTimer);
                        node.disconnect();
                        gain.disconnect();
                        pan.disconnect();
                        filter?.disconnect();
                        voices.delete(voice);
                        if (this.speech.delete(voice))
                            this.applyDuck(.55);
                    };
                    try {
                        node.start(begin, skip, remain);
                    }
                    catch {
                        node.onended(new Event('ended'));
                        return;
                    }
                    if (profile.voice && !isPreview) {
                        // Do not duck at predecode / scheduling: take a short lead on actual
                        // audible start; release on the source's native ending or scene cancel.
                        const activateSpeech = () => {
                            if (this.generation !== generation || !voices.has(voice) || ctx.state !== 'running' || this.shared?.voiceIsAudible?.() === false)
                                return;
                            this.speech.add(voice);
                            this.applyDuck(.12);
                        };
                        const leadMs = (begin - ctx.currentTime - .10) * 1000;
                        if (leadMs > 0)
                            voice.speechTimer = setTimeout(activateSpeech, leadMs);
                        else
                            activateSpeech();
                    }
                }
            }).catch(() => { });
        }
        catch { /* An unavailable audio device never blocks the Easter scene. */ }
    }
    dispose() {
        this.stop();
        this.closed = true;
        this.abort.abort();
        this.queued.length = 0;
        for (const v of [...this.voices, ...this.previewVoices]) {
            v.node.disconnect();
            v.gain.disconnect();
            v.pan.disconnect();
            v.filter?.disconnect();
        }
        this.voices.clear();
        this.previewVoices.clear();
        if (this.graphs)
            for (const { input, compressor, peak, gain } of Object.values(this.graphs)) {
                input.disconnect();
                compressor.disconnect();
                peak.disconnect();
                gain.disconnect();
            }
        this.graphs = undefined;
        this.shared = undefined;
        if (this.ownsContext)
            void this.ctx?.close().catch(() => { });
        this.cache.clear();
        this.cacheBytes = 0;
        this.decode = undefined;
    }
}
