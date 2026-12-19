import { ACTING, ACTING_REGISTRY, sampleActing, newActingPose } from './acting';
const ids = ['malder', 'klyk', 'fazzy', 'proxy', 'serge'];
const ranges = { micro: [8, 20], ambient: [30, 90], rare: [180, 420] };
const timers = ['rare', 'ambient', 'micro'];
export const ACTOR_PRIORITY = { SharedScene: 6, Interaction: 5, Walking: 4, Returning: 4, Cooldown: 4, Hover: 3, AmbientAction: 2, Idle: 1 };
const channels = () => ({ focus: false, rise: false, hoverAt: 0, timers: { micro: 0, ambient: 0, rare: 0 }, last: {}, active: null, start: 0, visible: false, pending: null, expires: 0, quiet: 0 });
export class PersonalityDirector {
    enabled = false;
    pace = 1;
    clock = 0;
    rng;
    dancers = Object.fromEntries(ids.map(id => [id, channels()]));
    constructor(seed = 1696263) { this.rng = seed | 0; }
    random() { this.rng = (Math.imul(this.rng, 1664525) + 1013904223) | 0; return (this.rng >>> 0) / 4294967296; }
    setSpeed(value) { const next = Number.isFinite(value) ? Math.min(24, Math.max(1, value)) : 1; for (const id of ids)
        for (const t of timers) {
            const a = this.dancers[id];
            a.timers[t] = this.clock + (a.timers[t] - this.clock) * this.pace / next;
        } this.pace = next; }
    advance(delta) { if (Number.isFinite(delta))
        this.clock += Math.max(0, Math.min(.14, delta)); }
    defer(a, t) { const [lo, hi] = ranges[t]; a.timers[t] = this.clock + (lo + (hi - lo) * this.random()) / this.pace; }
    set(a, clip) {
        a.active = { clip, envelope: newActingPose(), phase: 0 };
        a.last[clip.tier] = clip.id;
        a.start = this.clock;
        if (clip.tier === 'hover')
            a.hoverAt = this.clock + 5 + 5 * this.random();
        return a.active;
    }
    choose(id, a, tier) {
        const all = ACTING_REGISTRY[id][tier], fresh = all.filter(c => a.last[tier] !== c.id), pool = fresh.length ? fresh : all;
        let x = pool.reduce((a, b) => a + b.weight, 0) * this.random();
        for (const c of pool)
            if ((x -= c.weight) <= 0)
                return c;
        return pool.at(-1);
    }
    focus(id, on) {
        const a = this.dancers[id];
        if (on && !a.focus && this.enabled)
            a.rise = true;
        a.focus = on;
        if (!on)
            a.rise = false;
    }
    update(id, visible, priority, reduced) {
        const a = this.dancers[id];
        if (!this.enabled || !visible || reduced) {
            a.active = null;
            a.rise = false;
            a.visible = false;
            if (!this.enabled || reduced || a.expires <= this.clock)
                a.pending = null;
            return;
        }
        if (!a.visible) {
            a.visible = true;
            for (const t of timers)
                this.defer(a, t);
        }
        if (priority >= 4) {
            if (a.active) {
                if (a.active.clip.tier !== 'hover')
                    this.defer(a, a.active.clip.tier);
                a.active = null;
            }
            a.rise = false;
            a.pending = null;
            return;
        }
        if (a.pending) {
            const p = a.pending;
            a.pending = null;
            if (this.clock <= a.expires) {
                this.set(a, p);
                return;
            }
        }
        if (a.active) {
            const t = (this.clock - a.start) / a.active.clip.duration;
            if (t >= 1)
                a.active = null;
            else {
                a.active.phase = t;
                sampleActing(a.active.clip, t, a.active.envelope);
            }
        }
        if (a.rise) {
            a.rise = false;
            if (this.clock >= a.hoverAt) {
                const c = this.choose(id, a, 'hover');
                if (c) {
                    if (a.active && a.active.clip.tier !== 'hover')
                        this.defer(a, a.active.clip.tier);
                    this.set(a, c);
                    return;
                }
            }
        }
        if (a.active || this.clock < a.quiet)
            return;
        for (const t of timers)
            if (this.clock >= a.timers[t]) {
                this.defer(a, t);
                const c = this.choose(id, a, t);
                if (c) {
                    this.set(a, c);
                    return;
                }
            }
    }
    play(id, clipId, priority, reduced) {
        const a = this.dancers[id], c = ACTING.find(c => c.id === clipId && c.resident === id);
        if (!this.enabled || !c || priority >= 4 || reduced)
            return false;
        if (!a.visible) {
            a.visible = true;
            for (const t of timers)
                this.defer(a, t);
        }
        this.set(a, c);
        return true;
    }
    queue(id, clipId, priority, reduced) {
        if (!this.enabled || priority >= 4 || reduced)
            return false;
        const c = ACTING.find(c => c.resident === id && c.id === clipId);
        if (!c)
            return false;
        const a = this.dancers[id];
        a.pending = c;
        a.expires = this.clock + 3.5;
        return true;
    }
    rest(id) { const a = this.dancers[id]; a.pending = null; a.active = null; a.rise = false; a.quiet = this.clock + 8; }
    current(id) { return this.enabled ? this.dancers[id].active : null; }
    clear(id) {
        for (const k of id ? [id] : ids) {
            const a = this.dancers[k];
            a.active = null;
            a.rise = false;
            a.visible = false;
            a.pending = null;
            a.quiet = 0;
        }
    }
}
