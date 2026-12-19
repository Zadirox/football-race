import { EGG_KINDS } from './types';
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const num = (x, f, lo, hi) => typeof x === 'number' && Number.isFinite(x) ? clamp(x, lo, hi) : f;
const str = (x, n = 180) => typeof x === 'string' ? x.slice(0, n).trim() : '';
const asset = (x) => { const s = str(x, 220); return /^(?:[\w-]+\/)*[\w.-]+\.(?:webp|png|jpe?g|svg|glb|mp3|wav|ogg)$/i.test(s) && !s.split('/').includes('..') ? s : undefined; };
const audioAsset = (x) => { const a = asset(x); return a && /\.(?:mp3|wav|ogg)$/i.test(a) ? a : undefined; };
const cues = (x) => Array.isArray(x) ? x.slice(0, 12).flatMap(c => {
    if (!c || typeof c !== 'object')
        return [];
    const file = audioAsset(c.file);
    if (!file)
        return [];
    return [{ file, at: num(c.at, 0, 0, 15), gain: num(c.gain, 1, 0, 1.3), pan: num(c.pan, 0, -1, 1), length: c.length === undefined ? undefined : num(c.length, 4, .065, 15) }];
}) : undefined;
const media = (x) => { const a = x && typeof x === 'object' ? x : {}; const key = str(a.variantId, 60); return { variantId: /^[a-z0-9][a-z0-9-]*$/.test(key) ? key : undefined, text: str(a.text, 240) || undefined, photo: asset(a.photo), sound: audioAsset(a.sound), cues: cues(a.cues) }; };
export function normalizeEggs(raw) {
    if (!raw || typeof raw !== 'object' || !('eggs' in raw) || !Array.isArray(raw.eggs))
        return [];
    const ids = new Set();
    return raw.eggs.slice(0, 20).flatMap((q) => {
        if (!q || typeof q !== 'object')
            return [];
        const id = str(q.id, 35);
        if (!/^[a-z][a-zA-Z0-9-]*$/.test(id) || ids.has(id) || !EGG_KINDS.includes(q.animation))
            return [];
        if (typeof q.u !== 'number' || typeof q.v !== 'number' || !Number.isFinite(q.u) || !Number.isFinite(q.v) || q.u <= .01 || q.u >= .99 || q.v <= .01 || q.v >= .99)
            return [];
        ids.add(id);
        const base = media(q);
        return [{ id, name: str(q.name, 75) || id, u: q.u, v: q.v, size: num(q.size, .38, .16, .96), hit: num(q.hit, .30, .12, .54),
                animation: q.animation, enabled: q.enabled !== false, model: asset(q.model), sprite: asset(q.sprite),
                spriteColumns: Math.floor(num(q.spriteColumns, 1, 1, 16)), spriteRows: Math.floor(num(q.spriteRows, 1, 1, 16)), spriteFPS: num(q.spriteFPS, 10, 1, 30), ...base, hoverCues: cues(q.hoverCues), team: str(q.team, 70) || undefined, chant: str(q.chant, 160) || undefined, volume: num(q.volume, .45, 0, 1),
                duration: num(q.duration, 3.8, 1.3, 15), cooldown: num(q.cooldown, 9, 2, 60),
                condition: q.condition === 'motionless' || q.condition === 'found-other' ? q.condition : 'always',
                media: Array.isArray(q.media) ? q.media.slice(0, 40).map(media) : undefined }];
    });
}
const dist = (u, v, x, y) => Math.hypot((u - x) * 20, (v - y) * 10);
export function routeClearance(u, v, cells, route) {
    let d = Infinity;
    for (const c of cells)
        d = Math.min(d, dist(u, v, c.x, c.y));
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i], dx = (b.x - a.x) * 20, dy = (b.y - a.y) * 10;
        const x = (u - a.x) * 20, y = (v - a.y) * 10, l = dx * dx + dy * dy;
        const t = l > 1e-10 ? clamp((x * dx + y * dy) / l, 0, 1) : 0;
        d = Math.min(d, Math.hypot(x - dx * t, y - dy * t));
    }
    return d;
}
export function safeEggs(defs, cells, route) {
    return defs.filter(d => d.enabled && routeClearance(d.u, d.v, cells, route) > Math.max(d.hit, d.size * .82) + .23);
}
export function eggMedia(def, amount = 0) {
    const options = def.media;
    const roll = options?.length ? options[Math.max(0, amount) % options.length] : undefined;
    return { variantId: roll?.variantId, text: roll?.text ?? def.text ?? def.chant, photo: roll?.photo ?? def.photo, sound: roll?.sound ?? def.sound, cues: roll?.cues ?? (roll?.sound ? undefined : def.cues) };
}
export const canActivate = (d, ctx) => d.enabled && ctx.enabled && !ctx.active && ctx.now >= ctx.until && (d.condition !== 'motionless' || !ctx.isMoving) && (d.condition !== 'found-other' || ctx.found > 0);
export function localEggURL(prefix, path) { return path ? prefix + path : undefined; }
