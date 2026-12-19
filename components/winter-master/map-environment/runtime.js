import { Vector3 } from 'three';
import { CATEGORY } from './types';
import { FULL, WIDTH, HEIGHT, clamp, hash, intersects } from './coords';
export const PLAZA_SHOW_DURATION = 13.2;
export const QUALITY = {
    low: { detail: .32, particles: 230 }, medium: { detail: .56, particles: 460 },
    high: { detail: .80, particles: 780 }, ultra: { detail: 1, particles: 1200 },
};
export const QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];
export const LABELS = { snow: 'Снег и дымка', station: 'Вокзал', stadium: 'Стадион', plaza: 'Площадь', park: 'Аттракционы', market: 'Каток и ярмарка', river: 'Река и мосты', districts: 'Кварталы', traffic: 'Движение', events: 'Фейерверки' };
export function createCityRuntime(initial = {}) {
    const settings = {
        quality: 'high', enabled: Object.fromEntries(CATEGORY.map(k => [k, true])),
        snow: .92, reduced: false, adaptive: true, viewport: FULL, paused: false, automatic: true,
        fireworksTrigger: 0, showTrigger: 0, plazaTrigger: 0, maxParticles: 1200, reservedParticles: 0, ...initial,
    };
    const stats = { fps: 0, particles: 0, drawCalls: 0, quality: settings.quality, visibleLayers: 0, running: true, particleLimit: 0, fireworks: false, lightShow: false, plazaShow: false };
    return { settings, stats, fire() { settings.fireworksTrigger++; }, lightShow() { settings.showTrigger++; }, plazaShow() { settings.plazaTrigger++; } };
}
/** Top-down orthographic viewport in the same normalized UV system as route geometry. */
const corner = new Vector3();
export function visibleBounds(camera) {
    camera.updateMatrixWorld();
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const x of [-1, 1])
        for (const y of [-1, 1]) {
            corner.set(x, y, 0).unproject(camera);
            const u = corner.x / WIDTH + .5, v = corner.z / HEIGHT + .5;
            x0 = Math.min(x0, u);
            x1 = Math.max(x1, u);
            y0 = Math.min(y0, v);
            y1 = Math.max(y1, v);
        }
    return [clamp(x0), clamp(y0), clamp(x1), clamp(y1)];
}
export function allocateLimits(desired, limit, result = []) {
    result.length = desired.length;
    let sum = 0;
    for (let i = 0; i < desired.length; i++) {
        result[i] = desired[i];
        sum += desired[i];
    }
    if (sum <= limit)
        return result;
    let remaining = limit;
    for (let i = 0; i < result.length; i++) {
        const n = result[i], take = sum ? Math.min(n, Math.floor(remaining * n / sum)) : 0;
        result[i] = take;
        sum -= n;
        remaining -= take;
    }
    return result;
}
export class CityLoop {
    runtime;
    layers;
    time = 0;
    switchAfter = 0;
    sampleSec = 0;
    sampleFrames = 0;
    sampleCalls = 0;
    under = 0;
    good = 0;
    cap = 3;
    lastQuality;
    lastFire = 0;
    lastShow = 0;
    fireAt = -Infinity;
    showAt = -Infinity;
    next = 24;
    lastPlaza = 0;
    plazaAt = -Infinity;
    hasStartedPlaza = false;
    seed = 0;
    live = [];
    want = [];
    limits = [];
    frame = { time: 0, dt: 0, quality: 'high', detail: 0, reduced: false, snow: 0, budget: 0,
        viewport: FULL, fireworks: -1, show: -1, pixelHeight: 720 };
    constructor(runtime, layers) {
        this.runtime = runtime;
        this.layers = layers;
        this.lastFire = runtime.settings.fireworksTrigger;
        this.lastShow = runtime.settings.showTrigger;
        this.lastPlaza = runtime.settings.plazaTrigger;
        this.lastQuality = runtime.settings.quality;
        this.cap = QUALITY_ORDER.indexOf(this.lastQuality);
    }
    tick(raw, drawCalls, pixels, foreground = true, mapPixels = pixels * 2, creativeEnvironment = false) {
        const { settings: s, stats: m } = this.runtime;
        const safe = Number.isFinite(raw) ? clamp(raw, 0, .5) : 0;
        if (raw > 0 && raw < .75 && foreground) {
            this.sampleSec += raw;
            this.sampleFrames++;
            this.sampleCalls += drawCalls;
            if (this.sampleSec > .75) {
                const fps = this.sampleFrames / this.sampleSec;
                m.fps = Math.round(fps);
                m.drawCalls = Math.round(this.sampleCalls / this.sampleFrames);
                this.under = fps < 37 ? this.under + this.sampleSec : 0;
                this.good = fps > 56 ? this.good + this.sampleSec : 0;
                if (s.adaptive && !s.paused && this.time > this.switchAfter) {
                    const set = QUALITY_ORDER.indexOf(s.quality);
                    if (this.under > 2.2 && this.cap > 0) {
                        this.cap--;
                        this.switchAfter = this.time + 3.4;
                        this.under = 0;
                    }
                    else if (this.good > 7 && this.cap < set) {
                        this.cap++;
                        this.switchAfter = this.time + 2.6;
                        this.good = 0;
                    }
                }
                this.sampleSec = this.sampleFrames = this.sampleCalls = 0;
            }
        }
        if (s.quality !== this.lastQuality) {
            this.lastQuality = s.quality;
            this.cap = QUALITY_ORDER.indexOf(s.quality);
            this.under = 0;
            this.good = 0;
            this.switchAfter = this.time + 2.5;
        }
        const index = Math.max(0, Math.min(3, QUALITY_ORDER.indexOf(s.quality)));
        const quality = QUALITY_ORDER[s.adaptive ? Math.min(index, this.cap) : index];
        const profile = QUALITY[quality];
        const dt = foreground && !s.paused ? Math.min(.10, safe) * (s.reduced ? .40 : 1) : 0;
        const time = this.time += dt;
        if (s.fireworksTrigger !== this.lastFire) {
            this.lastFire = s.fireworksTrigger;
            this.fireAt = time;
        }
        if (s.showTrigger !== this.lastShow) {
            this.lastShow = s.showTrigger;
            this.showAt = time;
        }
        if (s.plazaTrigger !== this.lastPlaza) {
            this.lastPlaza = s.plazaTrigger;
            this.plazaAt = time;
            this.next = Math.max(this.next, time + PLAZA_SHOW_DURATION + 14);
        }
        const plaza = time - this.plazaAt <= PLAZA_SHOW_DURATION ? time - this.plazaAt : -1;
        if (s.automatic && !s.reduced && dt > 0 && plaza < 0 && time > this.next) {
            const f = hash(++this.seed);
            if (s.enabled.plaza && (!this.hasStartedPlaza || this.seed % 3 === 2)) {
                this.plazaAt = time;
                this.hasStartedPlaza = true;
            }
            else if (this.seed % 3 === 0 && s.enabled.events)
                this.fireAt = time;
            else if (s.enabled.stadium)
                this.showAt = time;
            this.next = time + 32 + f * 33;
        }
        if (time > this.next && !s.automatic)
            this.next = time + 12;
        const plazaAge = time - this.plazaAt <= PLAZA_SHOW_DURATION ? time - this.plazaAt : -1;
        const fire = time - this.fireAt <= 8 ? time - this.fireAt : -1, show = time - this.showAt <= 9 ? time - this.showAt : -1;
        const budget = Math.floor(Math.max(0, Math.min(profile.particles, s.maxParticles) - s.reservedParticles) * (s.reduced ? .64 : 1));
        const live = this.live, want = this.want;
        live.length = 0;
        want.length = 0;
        for (const entry of this.layers) {
            const id = entry.layer.id;
            const visible = s.enabled[id] && intersects(entry.layer.bounds ?? FULL, s.viewport) && (id !== 'events' || fire >= 0);
            entry.group.visible = foreground && visible;
            if (foreground && visible) {
                live.push(entry);
                want.push(Math.ceil((entry.layer.demand ?? 0) * profile.detail * (s.reduced ? .75 : 1)));
            }
        }
        const limits = allocateLimits(want, budget, this.limits), f = this.frame;
        f.time = time;
        f.dt = dt;
        f.quality = quality;
        f.detail = profile.detail;
        f.reduced = s.reduced;
        f.snow = clamp(s.snow, 0, 2);
        f.viewport = s.viewport;
        const smooth = (a, b, n) => { const x = clamp((n - a) / (b - a)); return x * x * (3 - 2 * x); };
        const extent = Math.max(1 / Math.max(.03, s.viewport[2] - s.viewport[0]), 1 / Math.max(.03, s.viewport[3] - s.viewport[1]));
        f.creativeEnvironment = creativeEnvironment;
        f.mapPixels = mapPixels;
        f.overview = 1 - smooth(1.25, 2.45, extent);
        f.closeDetail = smooth(2.35, 4.35, extent) * smooth(1900, 2800, mapPixels);
        f.onTrainDeparture = this.runtime.onTrainDeparture;
        f.onFireworkSound = this.runtime.onFireworkSound;
        f.fireworks = fire;
        f.show = show;
        f.plazaShow = plazaAge;
        f.pixelHeight = pixels;
        let particles = 0;
        if (foreground) {
            for (let i = 0; i < live.length; i++) {
                f.budget = limits[i];
                const value = live[i].layer.update(f) ?? 0;
                particles += Math.max(0, Math.min(f.budget, value));
            }
        }
        Object.assign(m, { particles, visibleLayers: live.length, quality, particleLimit: budget, running: dt > 0, fireworks: fire >= 0, lightShow: show >= 0, plazaShow: plazaAge >= 0 });
    }
}
