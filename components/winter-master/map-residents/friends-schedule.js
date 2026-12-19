/** Shared UTC slots: no queued events and nothing persisted on a device. */
export const DEFAULT_MEETING_PERIOD_MS = 30 * 60_000;
const DEMO_SEED = 'footballrace:winter-city:friends-schedule:v1';
const mod = (n, d) => ((n % d) + d) % d;
const canonical = (ids) => [...new Set(ids.filter(id => typeof id === 'string' && id.length > 0))].sort();
const hash = (value) => {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++)
        h = Math.imul(h ^ value.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return (h ^ (h >>> 16)) >>> 0;
};
const bounded = (n, size) => Math.min(size - 1, Math.max(0, Number.isFinite(n) ? Math.floor(n * size) : 0));
const shuffle = (a, rng) => {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) {
        const j = bounded(rng(), i + 1);
        [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
};
const seedRandom = (input) => {
    let n = hash(input);
    return () => {
        n = (n + 0x9e3779b9) >>> 0;
        let x = n;
        x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
        x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
        return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
    };
};
/** Exact random-access selection. Catalogs of >=11 have independently shuffled bags.
 * The final five items of each raw bag are immutable; the next bag reorders its
 * first n−5 entries to respect that known tail. For 6–10 IDs, six disjoint lanes
 * allow the same invariant without any unbounded backward replay. */
export function meetingAtSlot(ids, slot, seed = DEMO_SEED) {
    const list = canonical(ids);
    if (!list.length || !Number.isSafeInteger(slot))
        return null;
    const n = list.length;
    if (n < 11) {
        const lanes = Math.min(n, 6), index = mod(slot, lanes);
        const lane = shuffle(list, seedRandom(seed + '|lane')).filter((_, i) => i % lanes === index);
        return lane[bounded(seedRandom(seed + '|slot|' + slot)(), lane.length)] ?? null;
    }
    const block = Math.floor(slot / n), index = mod(slot, n), head = n - 5;
    const raw = (k) => shuffle(list, seedRandom(seed + '|deck|' + k));
    const current = raw(block);
    if (index >= head)
        return current[index]; // The tail is invariant under boundary repair.
    const previous = raw(block - 1);
    const last = previous.slice(-5);
    // Repair using only first n−5, preserving the tail needed by random access.
    // At step i, > 5−i candidates remain unless n<11 (handled above).
    for (let i = 0; i < 5; i++) {
        const forbidden = new Set(last.slice(i));
        // Perform repairs in swaps; positions >= 5 may be affected, unlike the immutable tail.
        let j = i;
        for (; j < head && forbidden.has(current[j]); j++) { }
        if (j < head)
            [current[i], current[j]] = [current[j], current[i]];
    }
    return current[index];
}
export function createShuffleBag(ids, rng = Math.random) {
    const list = canonical(ids);
    let bag = [], cursor = 0, last = null;
    return {
        next() {
            if (!list.length)
                return null;
            if (cursor >= bag.length) {
                bag = shuffle(list, rng);
                cursor = 0;
                if (bag.length > 1 && bag[0] === last) {
                    const n = 1 + bounded(rng(), bag.length - 1);
                    [bag[0], bag[n]] = [bag[n], bag[0]];
                }
            }
            return last = bag[cursor++];
        },
        reset() { bag = []; cursor = 0; last = null; },
    };
}
export function createMeetingSchedule(options) {
    const now = options.now ?? Date.now, ids = canonical(options.ids);
    const period = Number.isFinite(options.periodMs) ? Math.max(1_000, Math.floor(options.periodMs)) : DEFAULT_MEETING_PERIOD_MS;
    const grace = Number.isFinite(options.graceMs) ? Math.max(1, Math.min(period - 1, Math.floor(options.graceMs))) : Math.min(1_250, Math.max(200, Math.floor(period * .18)));
    const time = (ms) => Number.isFinite(ms) ? Math.floor(ms) : 0;
    let previousAt = time(now()), seen = Math.floor(previousAt / period), priorEligible = null;
    const skipTo = (at = now()) => {
        const ms = time(at);
        seen = Math.max(seen, Math.floor(ms / period));
        previousAt = Math.max(previousAt, ms);
        priorEligible = null;
    };
    return {
        tick(at, state) {
            if (!Number.isFinite(at) || at < previousAt)
                return null;
            const ms = time(at), slot = Math.floor(ms / period), boundary = slot * period;
            const prev = previousAt, before = priorEligible;
            const eligible = state.enabled && state.visible && !state.busy;
            previousAt = ms;
            priorEligible = eligible;
            if (slot <= seen)
                return null;
            const crossed = seen + 1 === slot && prev < boundary;
            seen = slot; // eligible or not: acknowledge this slot once, never wait for unblocking.
            if (!crossed || ms - boundary > grace || ms - prev > grace * 2)
                return null;
            if (!eligible || before === false)
                return null;
            return meetingAtSlot(ids, slot, options.seed);
        },
        countdown(at = now()) {
            const ms = Math.max(previousAt, time(at));
            return (Math.floor(ms / period) + 1) * period - ms;
        },
        skipTo,
    };
}
