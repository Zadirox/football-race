'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { projectResident62 } from '../anime-v62/AnimeResident62';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, FileLoader, LinearFilter, Loader, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
const fallbackHierarchy = {
    head: 'torso', hairBack: 'head', hairFront: 'head', coat: 'torso',
    armL: 'torso', armR: 'torso', forearmL: 'armL', forearmR: 'armR', handL: 'forearmL', handR: 'forearmR',
    shinL: 'thighL', shinR: 'thighR', footL: 'shinL', footR: 'shinR',
    blink: 'head', mouthM: 'head', mouthO: 'head', laugh: 'head',
    guitar: 'torso', cigarette: 'forearmR', phone: 'forearmL', bottle: 'forearmL', bowl: 'forearmR', dumbbell: 'forearmL', parcel: 'forearmR',
};
const plannedLayers = ['hairBack', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL', 'armR', 'forearmR', 'handR', 'torso', 'coat', 'head', 'hairFront', 'blink', 'mouthM', 'mouthO', 'laugh', 'armL', 'forearmL', 'handL', 'guitar', 'cigarette', 'phone', 'bottle', 'bowl', 'dumbbell', 'parcel'];
const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const numeric = (x, n) => Array.isArray(x) && x.length === n && x.every(finite);
const noop = () => null;
const GRID = 5;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi));
const l = (a, b, q) => a + (b - a) * q;
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const analyticBlink = (t, offset) => {
    const a = (t + offset) % 4.73, b = (t + offset * 1.3) % 9.37;
    return Math.max(Math.max(0, 1 - Math.abs(a - 3.04) * 13), Math.max(0, 1 - Math.abs(b - 7.03) * 16));
};
export function parseAnimeAtlas(raw) {
    if (!raw || typeof raw !== 'object')
        throw new Error('Anime atlas missing');
    const a = raw;
    if (!numeric(a.atlas, 2) || a.atlas.some(x => x < 32 || x > 4096) || !finite(a.height) || a.height < 48 || a.height > 4096 || !numeric(a.foot, 2) || !Array.isArray(a.parts) || a.parts.length > 36 || a.parts.length < 5)
        throw new Error('Anime atlas dimensions');
    const ids = new Set();
    for (const p of a.parts) {
        if (!p || typeof p.id !== 'string' || !/^[a-zA-Z0-9]{1,24}$/.test(p.id) || ids.has(p.id)
            || !numeric(p.rect, 4) || !numeric(p.at, 2) || !numeric(p.pivot, 2)
            || p.rect[0] < 0 || p.rect[1] < 0 || p.rect[2] <= 2 || p.rect[3] <= 2 || p.rect[0] + p.rect[2] > a.atlas[0] || p.rect[1] + p.rect[3] > a.atlas[1]
            || (p.layer !== undefined && !finite(p.layer)))
            throw new Error('Anime atlas part ' + p?.id);
        ids.add(p.id);
    }
    if (!['torso', 'head'].every(x => ids.has(x)) || ['armL', 'armR', 'thighL', 'thighR', 'forearmL', 'forearmR', 'shinL', 'shinR'].filter(x => ids.has(x)).length < 3)
        throw new Error('Anime atlas does not contain a segmented body');
    return a;
}
class AnimeMetaLoader extends Loader {
    load(url, onLoad, _progress, onError) {
        return new FileLoader(this.manager).setResponseType('json').load(url, x => {
            try {
                onLoad(parseAnimeAtlas(x));
            }
            catch (e) {
                onError?.(e);
            }
        }, _progress, onError);
    }
}
export function makeAnimeGeometry(meta) {
    const slots = meta.parts.map((p, i) => ({ ...p, layerIndex: p.layer ?? (plannedLayers.includes(p.id) ? plannedLayers.indexOf(p.id) : i + 12),
        angle: 0, tx: 0, ty: 0, xs: 1, ys: 1, alpha: heldAction[p.id] || ['blink', 'mouthM', 'mouthO', 'laugh'].includes(p.id) ? 0 : 1, wx: 0, wy: 0, wa: 0, fx: 1, fy: 1 })).sort((a, b) => a.layerIndex - b.layerIndex);
    const by = new Map(slots.map(x => [x.id, x]));
    for (const p of slots)
        p.parentLayer = by.get(p.parent ?? fallbackHierarchy[p.id]);
    const sorted = [], seen = new Set(), active = new Set();
    const visit = (x) => {
        if (seen.has(x))
            return;
        if (active.has(x))
            throw new Error('Anime layer cycle');
        active.add(x);
        if (x.parentLayer)
            visit(x.parentLayer);
        seen.add(x);
        active.delete(x);
        sorted.push(x);
    };
    for (const p of slots)
        visit(p);
    const n = slots.length, grids = new Map();
    let vertexCount = 4 * n;
    for (const x of slots)
        if ((x.id === 'head' && !by.has('hairFront')) || (x.id === 'torso' && !by.has('coat'))) {
            grids.set(x, vertexCount);
            vertexCount += (GRID + 1) * (GRID + 1);
        }
    const pos = new Float32Array(vertexCount * 3), uv = new Float32Array(vertexCount * 2), opacity = new Float32Array(vertexCount), index = [];
    slots.forEach((s, i) => {
        const [x, y, w, h] = s.rect, [aw, ah] = meta.atlas, u0 = (x + .30) / aw, u1 = (x + w - .30) / aw, v0 = 1 - (y + .30) / ah, v1 = 1 - (y + h - .30) / ah;
        uv.set([u0, v0, u1, v0, u0, v1, u1, v1], i * 8);
        const grid = grids.get(s);
        if (grid === undefined) {
            const k = i * 4;
            index.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
        }
        else {
            for (let gy = 0; gy <= GRID; gy++)
                for (let gx = 0; gx <= GRID; gx++) {
                    const j = grid + gy * (GRID + 1) + gx;
                    uv[2 * j] = l(u0, u1, gx / GRID);
                    uv[2 * j + 1] = l(v0, v1, gy / GRID);
                    if (gy < GRID && gx < GRID) {
                        const down = j + GRID + 1;
                        index.push(j, down, j + 1, down, down + 1, j + 1);
                    }
                }
        }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage));
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    geometry.setAttribute('partOpacity', new BufferAttribute(opacity, 1).setUsage(DynamicDrawUsage));
    geometry.setIndex(new BufferAttribute(new Uint16Array(index), 1));
    return { geometry, slots, sorted, pos, opacity, by, grids };
}
export function animeRun(u, v, side) {
    return { u, v, speed: 0, step: 0, elapsed: 0, face: 1, stage: 0, side, lean: 0, energy: 0, line: -1, lineAt: 0, mouth: 0 };
}
const heldAction = {
    guitar: ['Sit', 'SitDown', 'Strum', 'StrumStanding'], cigarette: ['Smoke'], phone: ['Phone'], bottle: ['Eat'], bowl: ['Eat', 'Sit'], dumbbell: ['Lift'], parcel: ['Eat', 'Gesture'],
};
const exclamation = /[!?]|(?:мусор|опять|неправ|не прав|проиграл|какого|бесит)/iu;
const laughter = /(?:ахах|ха-ха|хе-хе|лол|смешно|злорад)/iu;
const worried = /(?:устал|сдался|мог бы лучше|недоступен|отмен|потер|проигр|подожд)/iu;
const idle = { a: 0, dx: 0, dy: 0, sx: 1, sy: 1, alpha: 1 };
function layerPose(id, m, r, h, blink) {
    const t = m.time, age = Math.max(0, t - m.entry), q = m.reduced ? 0 : 1, sw = Math.sin(r.step), cw = Math.cos(r.step);
    const locomotion = smooth(.018, .20, r.speed) * (m.walk || m.action === 'Walk' || m.action === 'Skate' ? 1 : 0);
    const run = smooth(.35, .76, r.speed);
    const sitting = r.stage, sp = m.caption && !m.otherLine, beatAge = Math.max(0, t - r.lineAt);
    const excited = m.caption && exclamation.test(m.caption.text), laughing = (sp && laughter.test(m.caption.text)) || (!m.caption && m.voice > .10 && m.state === 'Interaction' && (m.action === 'Gesture' || m.action === 'Nod'));
    const sad = sp && worried.test(m.caption.text), spoken = sp ? Math.min(1, beatAge * 10) * Math.exp(-beatAge * 1.5) : 0;
    const listen = m.otherLine && m.state === 'SharedScene' ? .06 * Math.sin(Math.min(1, beatAge) * Math.PI) : 0;
    const bounce = Math.abs(cw) * locomotion * (.012 + run * .012), breath = Math.sin(t * 2.7 + m.phaseOffset) * .006;
    const skate = m.role === 'serge' && m.action === 'Skate' ? Math.sin(r.step * .57) * .22 : 0;
    const pick = m.action === 'Strum' || m.action === 'StrumStanding';
    const thrust = m.action === 'Point' || m.action === 'Gesture' || m.action === 'Nod';
    const smoke = m.action === 'Smoke', phone = m.action === 'Phone', eat = m.action === 'Eat', lift = m.action === 'Lift';
    const emph = thrust ? Math.sin(Math.min(age, .85) * Math.PI / .85) : 0;
    const liftWave = lift ? Math.sin(t * 4.6 - .4) * .50 + .66 : 0;
    const eating = eat ? Math.sin(t * 4.3) * .10 + .56 : 0;
    const inhale = smoke ? Math.sin(t * 2.1) * .16 + .63 : 0;
    switch (id) {
        case 'torso': return { ...idle, a: q * (listen + spoken * (excited ? .10 : .040) + Math.sin(t * 15) * .055 * (laughing ? 1 : 0) - skate * .36) + r.lean * .42, dy: h * (sitting * .125 - q * (bounce + breath + (sad ? .012 : 0))), sy: 1 - q * (sad ? .025 : 0) };
        case 'coat': return { ...idle, a: q * (Math.sin(r.step - .7) * locomotion * .09 + Math.sin(t * 3) * .022 + skate * .42), dy: h * .006 * q * Math.sin(r.step - .45) * locomotion };
        case 'hairBack': return { ...idle, a: q * (sw * locomotion * .075 + Math.sin(t * 2.45 - .5) * .046 + skate * .20), dx: h * q * sw * locomotion * .012 };
        case 'hairFront': return { ...idle, a: q * (cw * locomotion * .064 + Math.sin(t * 2.77 - .2) * .035 + skate * .21) };
        case 'head': return { ...idle, a: q * (-r.lean * .34 + listen + (m.action === 'Nod' ? Math.sin(Math.min(1, age) * Math.PI * 2) * .08 : 0) + spoken * (excited ? -.17 : .054) + Math.sin(t * 16) * .085 * (laughing ? 1 : 0) + (sad ? .08 : 0) + breath * 2), dy: -h * q * (excited ? spoken * .016 : Math.abs(breath) * .66), sx: 1 - q * spoken * .016 };
        case 'thighL': return { ...idle, a: q * (-sw * locomotion * (.28 + run * .12) + skate) + sitting * .28, dy: h * sitting * .090, sy: 1 - sitting * .26 };
        case 'thighR': return { ...idle, a: q * (sw * locomotion * (.28 + run * .12) - skate) - sitting * .26, dy: h * sitting * .090, sy: 1 - sitting * .26 };
        case 'shinL': return { ...idle, a: q * (Math.max(0, sw) * locomotion * .38 - skate * .18) - sitting * .36, dy: h * q * Math.min(0, cw) * locomotion * .012 };
        case 'shinR': return { ...idle, a: q * (Math.max(0, -sw) * locomotion * .38 + skate * .18) + sitting * .32, dy: -h * q * Math.max(0, cw) * locomotion * .012 };
        case 'footL':
        case 'footR': return { ...idle, a: q * (cw * locomotion * .08 - skate) };
        case 'armL': return { ...idle, a: q * (sw * locomotion * .28 + (thrust ? emph * .34 : 0) + spoken * .15) + (pick ? .42 : phone ? .22 : lift ? .19 : 0), dx: h * .006 * q * sw * locomotion };
        case 'armR': return { ...idle, a: q * (-sw * locomotion * .28 - (thrust ? emph * .55 : 0) - spoken * (excited ? .36 : .16)) - (pick ? .48 : smoke ? .24 : 0), dx: -h * .005 * q * sw * locomotion };
        case 'forearmL': return { ...idle, a: (phone ? .92 : pick ? .38 : eating * .65 + liftWave * .45) + q * (Math.max(0, sw) * locomotion * .22 + spoken * .16), dy: -h * liftWave * .060 };
        case 'forearmR': return { ...idle, a: (pick ? -.44 : smoke ? -inhale : 0) + q * (pick ? Math.sin(t * 15.3) * .13 : Math.min(0, sw) * locomotion * .22 - spoken * .29), dy: -h * q * (pick ? Math.sin(t * 15.3) * .008 : 0) };
        case 'guitar': return { ...idle, a: q * (pick ? Math.sin(t * 10) * .012 : 0), alpha: heldAction.guitar.includes(m.action) ? 1 : 0 };
        case 'phone':
        case 'bottle':
        case 'bowl':
        case 'dumbbell':
        case 'parcel':
        case 'cigarette': return { ...idle, alpha: heldAction[id].includes(m.action) ? 1 : 0 };
        case 'blink': return { ...idle, alpha: m.reduced || laughing ? 0 : blink };
        case 'laugh': return { ...idle, alpha: q * (laughing ? 1 : 0) * smooth(.08, .28, r.mouth) };
        case 'mouthM': return { ...idle, alpha: laughing ? 0 : smooth(.10, .24, r.mouth) * (1 - smooth(.40, .63, r.mouth)) };
        case 'mouthO': return { ...idle, alpha: laughing ? 0 : smooth(.33, .56, r.mouth) };
        default: return idle;
    }
}
const angleTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
function reattach(x, p) {
    const dx = (x.pivot[0] - p.pivot[0] + x.tx) * p.fx, dy = (x.pivot[1] - p.pivot[1] + x.ty) * p.fy, c = Math.cos(p.wa), s = Math.sin(p.wa);
    x.wx = p.wx + dx * c - dy * s;
    x.wy = p.wy + dx * s + dy * c;
    x.wa = p.wa + x.angle;
    x.fx = p.fx * x.xs;
    x.fy = p.fy * x.ys;
}
function wristTarget(rig, side, rest, gx, gy, q, bendSide = side === 'L' ? -1 : 1) {
    const u = rig.by.get('arm' + side), d = rig.by.get('forearm' + side);
    if (!u || !d)
        return;
    const du = (d.pivot[0] - u.pivot[0] + d.tx) * u.fx, dv = (d.pivot[1] - u.pivot[1] + d.ty) * u.fy;
    const sx = (rest[0] - d.pivot[0]) * d.fx, sy = (rest[1] - d.pivot[1]) * d.fy;
    const radius = Math.max(1, Math.hypot(sx, sy)), upper = Math.max(1, Math.hypot(du, dv));
    const dx = gx - u.wx, dy = gy - u.wy, dist = clamp(Math.hypot(dx, dy), Math.abs(radius - upper) + .7, upper + radius - .7);
    const base = Math.atan2(dy, dx), bend = Math.acos(clamp((dist * dist + upper * upper - radius * radius) / (2 * dist * upper), -1, 1));
    const restA = Math.atan2(dv, du), turn = angleTo(u.wa, base + bendSide * bend - restA);
    u.wa = l(u.wa, turn, q);
    const uc = Math.cos(u.wa), us = Math.sin(u.wa);
    d.wx = u.wx + du * uc - dv * us;
    d.wy = u.wy + du * us + dv * uc;
    d.wa = l(d.wa, angleTo(d.wa, Math.atan2(gy - d.wy, gx - d.wx) - Math.atan2(sy, sx)), q);
    for (const x of rig.sorted)
        if (x.parentLayer === d || x.parentLayer?.parentLayer === d)
            reattach(x, x.parentLayer);
}
function guitarHands(rig, meta, m) {
    const g = rig.by.get('guitar'), p = meta.grips;
    if (!g || !p || !numeric(p.fret, 2) || !numeric(p.pick, 2) || g.alpha < .02)
        return;
    const q = smooth(.03, .93, g.alpha), leftFret = p.fret[0] < p.pick[0], c = Math.cos(g.wa), s = Math.sin(g.wa);
    for (const [side, source, target] of [['L', p.wristL, leftFret ? p.fret : p.pick], ['R', p.wristR, leftFret ? p.pick : p.fret]]) {
        if (!numeric(source, 2) || !numeric(target, 2))
            continue;
        const [tx, ty] = target;
        const strum = (m.action === 'Strum' || m.action === 'StrumStanding') && side === (leftFret ? 'R' : 'L') && !m.reduced ? Math.sin(m.time * 19) * meta.height * .009 : 0;
        const ax = (tx - g.pivot[0]) * g.fx, ay = (ty + strum - g.pivot[1]) * g.fy;
        wristTarget(rig, side, source, g.wx + ax * c - ay * s, g.wy + ax * s + ay * c, q);
    }
}
function telephoneHand(rig) {
    const head = rig.by.get('head'), phone = rig.by.get('phone');
    if (!head || !phone || phone.alpha < .03)
        return;
    // Projection-ready figure looks slightly left. The edge of the cheek stands
    // in for the farther ear without placing the phone over the visible face.
    const srcX = head.at[0] - 4, srcY = head.at[1] + head.rect[3] * .60;
    const dx = (srcX - head.pivot[0]) * head.fx, dy = (srcY - head.pivot[1]) * head.fy;
    const c = Math.cos(head.wa), s = Math.sin(head.wa);
    wristTarget(rig, 'L', phone.pivot, head.wx + dx * c - dy * s, head.wy + dx * s + dy * c, smooth(.06, .97, phone.alpha), -1);
}
export function updateAnimeGeometry(rig, r, meta, m, roleScale) {
    const dt = Math.max(.008, Math.min(.10, m.dt)), dU = (m.u - r.u) * 20, dV = (m.v - r.v) * 10, travel = Math.hypot(dU, dV), hasMotion = travel > .0005 && travel < .28;
    r.u = m.u;
    r.v = m.v;
    const k = 1 - Math.exp(-dt * 13);
    r.speed = l(r.speed, hasMotion ? Math.min(.98, travel / dt) : 0, k);
    if (hasMotion)
        r.step = (r.step + travel * (m.action === 'Skate' ? 30 : 42)) % (Math.PI * 2);
    else
        r.step = (r.step + .13 * smooth(.018, .10, r.speed)) % (Math.PI * 2);
    const moving = m.walk || m.action === 'Walk' || m.action === 'Skate';
    const turn = hasMotion && moving ? dU / travel : Math.sin(m.yaw);
    if (turn > .25)
        r.side = 1;
    else if (turn < -.25)
        r.side = -1;
    r.face = l(r.face, .80 + .20 * Math.abs(turn), k);
    r.lean = l(r.lean, (m.reduced ? 0 : .14) * turn * smooth(.04, .44, r.speed), k);
    r.stage = l(r.stage, !m.standOnly && (m.action === 'Sit' || m.action === 'SitDown' || m.action === 'Strum' || m.action === 'Smoke') ? 1 : 0, 1 - Math.exp(-dt * (m.action === 'Stand' ? 6 : 8)));
    const line = m.caption?.serial ?? -1;
    if (line !== r.line) {
        r.line = line;
        r.lineAt = m.time;
    }
    r.mouth = l(r.mouth, clamp(m.voice), 1 - Math.exp(-dt * (m.voice > r.mouth ? 28 : 20)));
    const blink = analyticBlink(m.time, m.phaseOffset);
    for (const x of rig.sorted) {
        const v = layerPose(x.id, m, r, meta.height, blink);
        x.angle = l(x.angle, v.a, k);
        x.tx = l(x.tx, v.dx, k);
        x.ty = l(x.ty, v.dy, k);
        x.xs = l(x.xs, v.sx, k);
        x.ys = l(x.ys, v.sy, k);
        x.alpha = l(x.alpha, v.alpha, 1 - Math.exp(-dt * 24));
        const p = x.parentLayer;
        if (p) {
            const dx = (x.pivot[0] - p.pivot[0] + x.tx) * p.fx, dy = (x.pivot[1] - p.pivot[1] + x.ty) * p.fy, c = Math.cos(p.wa), s = Math.sin(p.wa);
            x.wx = p.wx + dx * c - dy * s;
            x.wy = p.wy + dx * s + dy * c;
            x.wa = p.wa + x.angle;
            x.fx = p.fx * x.xs;
            x.fy = p.fy * x.ys;
        }
        else {
            x.wx = x.pivot[0] + x.tx;
            x.wy = x.pivot[1] + x.ty;
            x.wa = x.angle;
            x.fx = x.xs;
            x.fy = x.ys;
        }
    }
    if (m.role === 'malder')
        guitarHands(rig, meta, m);
    if (m.role === 'klyk')
        telephoneHand(rig);
    const per = (meta.renderScale && finite(meta.renderScale) ? clamp(meta.renderScale, .35, .87) : .61) * (roleScale / .35) / meta.height;
    const mx = r.side * (meta.facing === -1 ? -1 : 1) * r.face;
    // At his home the seat is north of the path. Compress the overhead
    // projection and lean the sprite over the front edge during the seated pose.
    const bench = m.role === 'malder' && Math.hypot((m.u - 870 / 1774) * 20, (m.v - 753 / 887) * 10) < .16 ? r.stage : 0;
    const seatedZ = (p) => p * (1 - .37 * bench) + .115 * bench;
    const seatedY = (p) => .009 + Math.max(0, -p) * (.24 + .78 * bench) + .021 * bench;
    for (let j = 0; j < rig.slots.length; j++) {
        const a = rig.slots[j], c = Math.cos(a.wa), s = Math.sin(a.wa), f = j * 12;
        for (let v = 0; v < 4; v++) {
            const x = (a.at[0] - a.pivot[0] + (v % 2) * a.rect[2]) * a.fx;
            const y = (a.at[1] - a.pivot[1] + (v > 1 ? a.rect[3] : 0)) * a.fy;
            const px = (a.wx + x * c - y * s - meta.foot[0]) * per * mx;
            const pz = (a.wy + x * s + y * c - meta.foot[1]) * per;
            rig.pos[f + v * 3] = px;
            rig.pos[f + v * 3 + 1] = seatedY(pz) + j * .000032;
            rig.pos[f + v * 3 + 2] = seatedZ(pz);
            rig.opacity[j * 4 + v] = a.alpha * m.visibility;
        }
        const grid = rig.grids.get(a);
        if (grid !== undefined) {
            const h = meta.height, b = m.reduced ? 0 : smooth(.015, .20, r.speed), t = m.time;
            for (let gy = 0; gy <= GRID; gy++)
                for (let gx = 0; gx <= GRID; gx++) {
                    const u = gx / GRID, v = gy / GRID, ix = grid + gy * (GRID + 1) + gx;
                    const outer = smooth(.15, .43, Math.abs(u - .5));
                    const fall = m.reduced ? 0 : a.id === 'head' ? outer * smooth(.42, .93, v) : smooth(.61, .97, v);
                    const phase = r.step * .65 - v * 1.1, twitch = Math.sin(t * 2.7 - v * 2.2) * (.002 + outer * .002) + Math.sin(phase) * b * .007;
                    const xx = (a.at[0] - a.pivot[0] + u * a.rect[2] + h * fall * twitch) * a.fx;
                    const yy = (a.at[1] - a.pivot[1] + v * a.rect[3] + h * fall * (Math.cos(phase) * b * .006 + Math.cos(t * 2.4) * .001)) * a.fy;
                    const pz = (a.wy + xx * s + yy * c - meta.foot[1]) * per;
                    rig.pos[ix * 3] = (a.wx + xx * c - yy * s - meta.foot[0]) * per * mx;
                    rig.pos[ix * 3 + 1] = seatedY(pz) + j * .000032;
                    rig.pos[ix * 3 + 2] = seatedZ(pz);
                    rig.opacity[ix] = a.alpha * m.visibility;
                }
        }
    }
    rig.geometry.attributes.position.needsUpdate = true;
    rig.geometry.attributes.partOpacity.needsUpdate = true;
}
const vertex = `
attribute float partOpacity;
varying vec2 spriteUv;
varying float spriteAlpha;
void main(){
 spriteUv=uv;
 spriteAlpha=partOpacity;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment = `
uniform sampler2D atlas;
varying vec2 spriteUv;
varying float spriteAlpha;
void main(){
 vec4 texel=texture2D(atlas,spriteUv);
 float a=texel.a*spriteAlpha;
 if(a<.018)discard;
 gl_FragColor=vec4(texel.rgb*vec3(.959,.99,1.04),a);
 #include <colorspace_fragment>
}`;
export function AnimeResident({ url, pose, runtime, role, anchor, voice, onBounds, standOnly = false }) {
    const meta = useLoader(AnimeMetaLoader, url + '.json');
    const texture = useLoader(TextureLoader, url + '-atlas.webp');
    const rig = useMemo(() => makeAnimeGeometry(meta), [meta]);
    const art = useMemo(() => {
        texture.colorSpace = SRGBColorSpace;
        texture.generateMipmaps = false;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.needsUpdate = true;
        return new ShaderMaterial({ name: 'Residents / bone-bound atlas', uniforms: { atlas: { value: texture } }, vertexShader: vertex, fragmentShader: fragment,
            transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, toneMapped: false });
    }, [texture]);
    const run = useRef(animeRun(pose.u, pose.v, Math.sin(pose.yaw) < 0 ? -1 : 1)), mesh = useRef(null);
    useEffect(() => () => { rig.geometry.dispose(); }, [rig]);
    useEffect(() => () => art.dispose(), [art]);
    const boundPos = useMemo(() => new Vector3(), []);
    useEffect(() => () => onBounds?.(role.id, null), [onBounds, role.id]);
    useFrame(({ camera }, dt0) => {
        const o = mesh.current, b = o?.parent;
        if (!o || !b?.parent?.visible || !runtime.enabled || document.hidden) {
            onBounds?.(role.id, null);
            return;
        }
        if (runtime.paused)
            return;
        b.rotation.y = -pose.yaw;
        const p = run.current, span = 'top' in camera && 'bottom' in camera ? Number(camera.top) - Number(camera.bottom) : 4;
        p.elapsed += Math.min(.10, dt0);
        if (span > 7 && p.elapsed < 1 / 24)
            return;
        const cue = runtime.getSnapshot().caption;
        updateAnimeGeometry(rig, p, meta, { standOnly, time: runtime.time, dt: p.elapsed, u: pose.u, v: pose.v, yaw: pose.yaw, walk: pose.walk, action: pose.action, state: pose.state,
            entry: pose.entry, visibility: pose.visibility, caption: cue ?? undefined, otherLine: !!cue && cue.id !== role.id, voice: voice?.(role.id)?.level ?? 0,
            reduced: runtime.reduced, role: role.id, phaseOffset: role.scale * 53 }, role.scale);
        p.elapsed = 0;
        if (onBounds) {
            o.updateWorldMatrix(true, false);
            onBounds(role.id, projectResident62(rig, o, camera, role.id, boundPos));
        }
        if (role.id === 'malder' && pose.action === 'Smoke') {
            const i = rig.slots.findIndex(x => x.id === 'cigarette');
            if (i >= 0) {
                const j = i * 12 + 3;
                anchor.current.set(rig.pos[j], rig.pos[j + 1], rig.pos[j + 2]);
                o.localToWorld(anchor.current);
            }
        }
    });
    return _jsx("group", { children: _jsx("mesh", { ref: mesh, name: 'Anime / ' + role.id, geometry: rig.geometry, material: art, raycast: noop, frustumCulled: false, renderOrder: 17 }) });
}
