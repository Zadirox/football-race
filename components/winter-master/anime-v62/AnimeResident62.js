'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, FileLoader, LinearFilter, Loader, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4 } from 'three';
import { PERSON, WALK, SKATE, clamp, smooth, lerp as l, channel, damp, seatCurve, curl, sip, strum, chant, point, nod, laugh, brake } from './motion';
import { CHANNELS as C, IDLE } from '../anime-v63/acting';
import { faceMarks, grips, resting } from '../anime-v63/staging';
import forearmAtlas from '../anime-v64/forearm-cels.json';
import { animationProbe64 } from '../animation-v64/probe';
const SEAT = [.072, .158, -.109];
const TABLE = [.210, .196, .041];
const SILHOUETTES = { "fazzy": { "torso": { "r": [0.096, 0.045, 0.891, 0.944] }, "head": { "r": [0.091, 0.053, 0.882, 0.938] }, "armL": { "r": [0.048, 0.099, 0.897, 0.953] }, "forearmL": { "r": [0.096, 0.09, 0.925, 0.933] }, "armR": { "r": [0.049, 0.038, 0.844, 0.932] }, "forearmR": { "r": [0.065, 0.058, 0.871, 0.959] }, "thighL": { "r": [0.101, 0.05, 0.86, 0.95] }, "shinL": { "r": [0.108, 0.036, 0.915, 0.971], "boot": [125, 970] }, "thighR": { "r": [0.097, 0.043, 0.897, 0.937] }, "shinR": { "r": [0.083, 0.039, 0.862, 0.97], "boot": [366, 1012] }, "bottle": { "r": [0.071, 0.033, 0.911, 0.967] }, "bowl": { "r": [0.062, 0.043, 0.931, 0.939] } }, "klyk": { "torso": { "r": [0.102, 0.044, 0.904, 0.954] }, "head": { "r": [0.101, 0.054, 0.899, 0.935] }, "armL": { "r": [0.08, 0.068, 0.905, 0.963] }, "forearmL": { "r": [0.087, 0.095, 0.937, 0.94] }, "armR": { "r": [0.092, 0.054, 0.872, 0.955] }, "forearmR": { "r": [0.065, 0.045, 0.882, 0.955] }, "thighL": { "r": [0.04, 0.023, 0.888, 0.934] }, "shinL": { "r": [0.102, 0.029, 0.925, 0.967], "boot": [112, 936.9] }, "thighR": { "r": [0.049, 0.067, 0.869, 0.933] }, "shinR": { "r": [0.083, 0.032, 0.862, 0.968], "boot": [355, 1008] }, "phone": { "r": [0.089, 0.041, 0.893, 0.949] } }, "malder": { "torso": { "r": [0.125, 0.057, 0.914, 0.938] }, "head": { "r": [0.087, 0.056, 0.921, 0.94] }, "armL": { "r": [0.064, 0.095, 0.896, 0.955] }, "forearmL": { "r": [0.096, 0.168, 0.928, 0.933] }, "armR": { "r": [0.075, 0.041, 0.875, 0.945] }, "forearmR": { "r": [0.067, 0.047, 0.874, 0.947] }, "thighL": { "r": [0.087, 0.058, 0.803, 0.958] }, "shinL": { "r": [0.094, 0.036, 0.928, 0.96], "boot": [107, 905] }, "thighR": { "r": [0.117, 0.036, 0.914, 0.941] }, "shinR": { "r": [0.098, 0.026, 0.884, 0.968], "boot": [383, 1006] }, "guitar": { "r": [0.041, 0.059, 0.925, 0.962] }, "cigarette": { "r": [0.07, 0.214, 0.884, 0.714] } }, "proxy": { "torso": { "r": [0.128, 0.046, 0.901, 0.942] }, "head": { "r": [0.114, 0.055, 0.892, 0.956] }, "armL": { "r": [0.098, 0.074, 0.902, 0.943] }, "forearmL": { "r": [0.085, 0.122, 0.928, 0.939] }, "armR": { "r": [0.043, 0.045, 0.863, 0.968] }, "forearmR": { "r": [0.06, 0.082, 0.872, 0.948] }, "thighL": { "r": [0.085, 0.041, 0.845, 0.966] }, "shinL": { "r": [0.117, 0.028, 0.92, 0.966], "boot": [120, 956] }, "thighR": { "r": [0.128, 0.041, 0.893, 0.924] }, "shinR": { "r": [0.157, 0.038, 0.87, 0.969], "boot": [369, 1007] }, "dumbbell": { "r": [0.048, 0.061, 0.945, 0.929] } }, "serge": { "torso": { "r": [0.098, 0.048, 0.91, 0.967] }, "head": { "r": [0.101, 0.068, 0.87, 0.927] }, "armL": { "r": [0.067, 0.057, 0.891, 0.938] }, "forearmL": { "r": [0.105, 0.115, 0.922, 0.927] }, "armR": { "r": [0.104, 0.029, 0.835, 0.957] }, "forearmR": { "r": [0.043, 0.062, 0.877, 0.953] }, "thighL": { "r": [0.042, 0.037, 0.814, 0.944] }, "shinL": { "r": [0.093, 0.029, 0.917, 0.962], "boot": [127, 957.6] }, "thighR": { "r": [0.099, 0.022, 0.901, 0.945] }, "shinR": { "r": [0.117, 0.025, 0.883, 0.952], "boot": [399, 999] }, "parcel": { "r": [0.063, 0.067, 0.908, 0.92] } } };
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
const overlayParts = (id) => {
    const parts = [];
    const add = (id, parent, cell, at, pivot, layer) => {
        const x = cell % 5 * 192, y = Math.floor(cell / 5) * 192;
        // Sprite geometry and source cell are independent: rect remains in atlas pixels,
        // scale factor is initialized by the pose driver below.
        parts.push({ id, parent, extra: 1, rect: [x, y, 192, 192], at, pivot, layer });
    };
    const cfg = {
        fazzy: [['propMap', 'forearmR', 5, [350, 330], [452, 421]], ['propSpoon', 'forearmR', 8, [362, 372], [448, 421]]],
        malder: [['propShirt', 'torso', 6, [143, 205], [240, 291]]],
        proxy: [['propMobile', 'forearmR', 4, [386, 339], [490, 439]]],
        serge: [['propCandy', 'forearmL', 7, [-12, 222], [83, 315]]]
    };
    for (const [name, parent, cell, at, pivot] of cfg[id] ?? [])
        add(name, parent, cell, at, pivot, 32);
    return parts;
};
export function makeAnimeGeometry(meta, role) {
    const source = role ? [...meta.parts.map((p) => {
            if (p.id === 'forearmR')
                return { ...p, layer: 11.2 };
            if (p.id === 'forearmL')
                return { ...p, layer: 11.7 };
            // Right ear is on the character's right side in the authored pose. The
            // phone travels with that hand and draws *behind* the intact head silhouette.
            if (role === 'klyk' && p.id === 'phone')
                return { ...p, parent: 'forearmR', at: [448, 350], pivot: [476, 438], layer: 11.8 };
            return p;
        }), ...overlayParts(role)] : meta.parts;
    const slots = source.map((p, i) => ({ ...p, layerIndex: p.layer ?? (plannedLayers.includes(p.id) ? plannedLayers.indexOf(p.id) : i + 12),
        angle: 0, tx: 0, ty: 0, xs: 1, ys: 1, alpha: p.extra || heldAction[p.id] || ['blink', 'mouthM', 'mouthO', 'laugh'].includes(p.id) ? 0 : 1, wx: 0, wy: 0, wa: 0, fx: 1, fy: 1, ax: 1, ay: 0, squash: 0 })).sort((a, b) => a.layerIndex - b.layerIndex);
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
    const pos = new Float32Array(vertexCount * 3), uv = new Float32Array(vertexCount * 2), opacity = new Float32Array(vertexCount), info = new Float32Array(vertexCount * 2), partUV = new Float32Array(vertexCount * 2), poseUV = new Float32Array(vertexCount * 2), index = [];
    slots.forEach((s, i) => {
        const [x, y, w, h] = s.rect, [aw, ah] = s.extra ? [1024, 1024] : meta.atlas, u0 = (x + .30) / aw, u1 = (x + w - .30) / aw, v0 = 1 - (y + .30) / ah, v1 = 1 - (y + h - .30) / ah;
        uv.set([u0, v0, u1, v0, u0, v1, u1, v1], i * 8);
        const flags = s.extra ? 4 : s.id === 'head' ? 1 : s.id === 'forearmL' ? 2 : s.id === 'forearmR' ? 3 : 0;
        for (let j = 0; j < 4; j++) {
            info[(i * 4 + j) * 2] = flags;
            partUV.set([j % 2, j >= 2 ? 1 : 0], (i * 4 + j) * 2);
        }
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
                    info[2 * j] = flags;
                    partUV.set([gx / GRID, gy / GRID], j * 2);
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
    geometry.setAttribute('partInfo', new BufferAttribute(info, 2).setUsage(DynamicDrawUsage));
    geometry.setAttribute('partUv', new BufferAttribute(partUV, 2));
    geometry.setAttribute('poseUv', new BufferAttribute(poseUV, 2).setUsage(DynamicDrawUsage));
    geometry.setAttribute('partOpacity', new BufferAttribute(opacity, 1).setUsage(DynamicDrawUsage));
    geometry.setIndex(new BufferAttribute(new Uint16Array(index), 1));
    const descendants = Object.fromEntries(['L', 'R'].map(side => [side, sorted.filter(x => {
            for (let a = x.parentLayer; a; a = a.parentLayer)
                if (a.id === 'forearm' + side || a.id === 'arm' + side && x.id !== 'forearm' + side)
                    return true;
            return false;
        })]));
    return { geometry, slots, sorted, pos, opacity, by, grids, info, uv, poseUV, descendants, forearmSlots: [slots.findIndex(s => s.id === 'forearmL'), slots.findIndex(s => s.id === 'forearmR')] };
}
export function residentMotion62(u, v, yaw, initiallySeated = false) {
    const x = Math.sin(yaw);
    return { u, v, speed: 0, step: 0, facing: x, side: x < 0 ? -1 : 1, lean: 0, bank: 0, stage: initiallySeated ? 1 : 0, stageFrom: initiallySeated ? 1 : 0, stageWant: initiallySeated ? 1 : 0, stageAt: 0,
        line: -1, lineAt: 0, mouth: 0, move: 0, wantMove: false, moveAt: 0, poseAction: '', actionAt: 0, flex: 0, settle: 0, wasAtSeat: false, actingBlend: 0, closed: [0, 0], cells: ['', ''],
        feet: [{ on: false, x: 0, z: 0, w: 0 }, { on: false, x: 0, z: 0, w: 0 }] };
}
const heldAction = {
    guitar: ['Sit', 'SitDown', 'Strum', 'StrumStanding'], cigarette: ['Smoke'], phone: ['Phone'], bottle: ['Eat'], bowl: ['Eat', 'Sit'], dumbbell: ['Lift'], parcel: ['Eat', 'Gesture'],
};
const exclamation = /[!?]|(?:мусор|опять|неправ|не прав|проиграл|какого|бесит)/iu;
const laughter = /(?:ахах|ха-ха|хе-хе|лол|смешно|злорад)/iu;
const worried = /(?:устал|сдался|мог бы лучше|недоступен|отмен|потер|проигр|подожд)/iu;
const idle = { a: 0, dx: 0, dy: 0, sx: 1, sy: 1, alpha: 1 };
function layerPose(id, m, r, h, blink) {
    const t = m.time, age = Math.max(0, t - r.actionAt), q = m.reduced ? 0 : 1, person = PERSON[m.role];
    const isSkating = m.role === 'serge' && m.action === 'Skate';
    const locomotion = r.move * (.28 + .72 * smooth(.018, .28, r.speed));
    const gait = isSkating ? SKATE : WALK, ph = r.step, other = ph + .5, moving = locomotion * q * person.stride;
    const rate = smooth(.39, .83, r.speed);
    const sitting = r.stage, sp = m.caption && !m.otherLine, beatAge = Math.max(0, t - r.lineAt);
    const excited = m.caption && exclamation.test(m.caption.text), laughing = (sp && laughter.test(m.caption.text)) || (!m.caption && m.voice > .1 && m.state === 'Interaction' && (m.action === 'Gesture' || m.action === 'Nod'));
    const sad = sp && worried.test(m.caption.text);
    const spoken = sp ? chant(beatAge, 0) * (.70 + .30 * r.mouth) : 0, chin = sp ? chant(beatAge, 1) : 0;
    const listen = m.otherLine && m.state === 'SharedScene' ? nod(beatAge * .74) * .087 : 0;
    const bounce = h * .028 * locomotion * (1 - channel(gait, ph, 4, true)) * (1 - channel(gait, other, 4, true));
    const breath = h * .0067 * Math.sin(t * 2.12 + m.phaseOffset) * person.breath;
    const skateLean = isSkating ? (.100 * (channel(SKATE, ph, 2, true) - channel(SKATE, other, 2, true)) * 15 + r.bank * (m.rinkTurn ? .79 : .42)) * moving : 0;
    const breaking = m.role === 'serge' && !r.wantMove ? brake(t - r.moveAt) * r.settle : 0;
    const pick = m.action === 'Strum' || m.action === 'StrumStanding';
    const thrust = m.action === 'Point' || m.action === 'Gesture' || m.action === 'Nod';
    const smoke = m.action === 'Smoke', phone = (m.action === 'Phone' || m.routePhone === true) && !m.personality, eat = m.action === 'Eat', lift = m.action === 'Lift';
    const emph = thrust ? point(age, 0) * person.drive : 0, emph2 = thrust ? point(age, 1) : 0;
    const liftWave = lift ? curl(age, 0) : 0;
    const eating = eat ? sip(age) : 0;
    const inhale = smoke ? sip(age * .65) : 0;
    const lch = laughing ? laugh(beatAge % 1.16) : 0;
    const standAnt = m.action === 'Stand' ? point(Math.min(age, .9), 1) * sitting : 0;
    const sitWeight = 1 - q * .34 * smooth(.03, .34, sitting);
    switch (id) {
        case 'torso': return { ...idle, a: q * (listen * .23 + spoken * (excited ? .10 : .040) + lch * .12 - skateLean * .8 + breaking * .19 + emph2 * .042 + r.lean * .38 + standAnt * .21 + liftWave * .033),
            dx: h * q * (moving * (channel(gait, ph, 2, true) - channel(gait, other, 2, true)) * .14 + eating * .013),
            dy: h * (sitting * .068 + q * (breaking * .027 + (sad ? .012 : 0) - liftWave * .009)) + q * (breath - bounce), sy: 1 - q * (sad ? .028 : 0) };
        case 'coat': return { ...idle, a: q * (r.flex * .11 + Math.sin(t * 2.4) * .013 + skateLean * .30), dy: h * .006 * q * r.flex };
        case 'hairBack': return { ...idle, a: q * (r.flex * .086 + Math.sin(t * 2.22 - .5) * .032 + skateLean * .25), dx: h * q * r.flex * .009 };
        case 'hairFront': return { ...idle, a: q * (r.flex * .065 + Math.sin(t * 2.37 - .2) * .026 + skateLean * .20) };
        case 'head': return { ...idle, a: q * (-r.lean * .27 + listen + (m.action === 'Nod' ? nod(age) * .090 : 0) + chin * (excited ? -.17 : .054) + lch * .17 + (sad ? .085 : 0) - skateLean * .51 - eating * .035), dy: q * (breath * .4 - h * (excited ? spoken * .013 : liftWave * .007)), sx: 1 - q * spoken * .012 };
        case 'thighL': return { ...idle, a: -channel(gait, ph, 0, true) * moving * (1 + rate * .19) + sitting * .27 + breaking * .07, dy: h * sitting * .025, sy: sitWeight };
        case 'thighR': return { ...idle, a: channel(gait, other, 0, true) * moving * (1 + rate * .19) - sitting * .26 - breaking * .04, dy: h * sitting * .045, sy: sitWeight };
        case 'shinL': return { ...idle, a: channel(gait, ph, 1, true) * moving - sitting * .42 + breaking * .12 };
        case 'shinR': return { ...idle, a: -channel(gait, other, 1, true) * moving + sitting * .39 - breaking * .15 };
        case 'footL':
        case 'footR': return { ...idle, a: q * r.flex * .031 };
        case 'armL': return { ...idle, a: q * (channel(gait, other, 0, true) * moving * person.arms + emph * .20 + spoken * .16) + (pick ? .37 : phone ? .22 : lift ? .12 + liftWave * .39 : eating * .30), dx: h * .005 * q * r.flex };
        case 'armR': return { ...idle, a: q * (-channel(gait, ph, 0, true) * moving * person.arms - emph * .49 - spoken * (excited ? .36 : .16) - breaking * .07) - (pick ? .35 : smoke ? .25 : 0), dx: -h * .005 * q * r.flex };
        case 'forearmL': return { ...idle, a: (phone ? .61 : pick ? .32 : eating * .70 + liftWave * .86) + q * (channel(gait, other, 1, true) * moving * .27 + spoken * .16), dy: -h * liftWave * .028 };
        case 'forearmR': return { ...idle, a: (pick ? -.33 : smoke ? -inhale * .89 : 0) + q * (pick ? strum(age) * .081 : channel(gait, ph, 1, true) * moving * .25 - spoken * .29), dy: -h * q * (pick ? strum(age) * .004 : 0) };
        case 'guitar': return { ...idle, a: q * (pick ? strum(age) * .008 : 0) + .044 * sitting, dy: h * .046 * sitting, alpha: heldAction.guitar.includes(m.action) ? 1 : 0 };
        case 'phone':
        case 'bottle':
        case 'bowl':
        case 'dumbbell':
        case 'parcel':
        case 'cigarette': return { ...idle, alpha: heldAction[id].includes(m.action) || id === 'phone' && m.routePhone ? 1 : 0 };
        case 'blink': return { ...idle, alpha: m.reduced || laughing ? 0 : blink };
        case 'laugh': return { ...idle, alpha: q * (laughing ? 1 : 0) * smooth(.08, .28, r.mouth) };
        case 'mouthM': return { ...idle, alpha: laughing ? 0 : smooth(.10, .24, r.mouth) * (1 - smooth(.40, .63, r.mouth)) };
        case 'mouthO': return { ...idle, alpha: laughing ? 0 : smooth(.33, .56, r.mouth) };
        default: return idle;
    }
}
const angleTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
function reattach(x, p) {
    let dx = (x.pivot[0] - p.pivot[0] + x.tx) * p.fx, dy = (x.pivot[1] - p.pivot[1] + x.ty) * p.fy;
    const keep = (dx * p.ax + dy * p.ay) * p.squash, c = Math.cos(p.wa), s = Math.sin(p.wa);
    dx += keep * p.ax;
    dy += keep * p.ay;
    x.wx = p.wx + dx * c - dy * s;
    x.wy = p.wy + dx * s + dy * c;
    x.wa = p.wa + x.angle;
    x.fx = p.fx * x.xs;
    x.fy = p.fy * x.ys;
}
// Keep connectors as shared anchors. Do not independently mutate a palm
// opacity mask, hand transform and sleeve; the whole lower arm is one cel.
function wristTarget(rig, side, rest, gx, gy, q, bendSide = side === 'L' ? -1 : 1, guard = false) {
    const u = rig.by.get('arm' + side), d = rig.by.get('forearm' + side);
    if (!u || !d || q <= .0001)
        return;
    const du = (d.pivot[0] - u.pivot[0] + d.tx) * u.fx, dv = (d.pivot[1] - u.pivot[1] + d.ty) * u.fy;
    const sx = (rest[0] - d.pivot[0]) * d.fx, sy = (rest[1] - d.pivot[1]) * d.fy;
    const radius = Math.max(1, Math.hypot(sx, sy)), upper = Math.max(1, Math.hypot(du, dv));
    const before = srcOf(d, rest);
    if (guard) {
        gx = l(before[0], gx, q);
        gy = l(before[1], gy, q);
    }
    const dx = gx - u.wx, dy = gy - u.wy, dist = clamp(Math.hypot(dx, dy), Math.abs(radius - upper) + .7, upper + radius - .7);
    const base = Math.atan2(dy, dx), bend = Math.acos(clamp((dist * dist + upper * upper - radius * radius) / (2 * dist * upper), -1, 1));
    const restA = Math.atan2(dv, du), solution = angleTo(u.wa, base + bendSide * bend - restA);
    const origin = u.parentLayer?.wa ?? 0, turn = guard ? origin + clamp(angleTo(origin, solution) - origin, -1.62, 1.62) : solution;
    // For the integrity rig interpolate coverage after choosing the anatomical
    // branch, not by solving two separate wrists sequentially.
    u.wa = l(u.wa, turn, guard ? smooth(0, .60, q) : q);
    reattach(d, u);
    const absolute = Math.atan2(gy - d.wy, gx - d.wx) - Math.atan2(sy, sx);
    const aimed = guard ? u.wa + clamp(angleTo(u.wa, absolute) - u.wa, -1.81, 1.81) : angleTo(d.wa, absolute);
    d.wa = l(d.wa, aimed, guard ? smooth(0, .59, q) : q);
    for (const x of rig.descendants[side])
        reattach(x, x.parentLayer);
}
function guitarHands(rig, meta, m, grip = 1) {
    const g = rig.by.get('guitar'), p = meta.grips;
    if (!g || !p || !numeric(p.fret, 2) || !numeric(p.pick, 2) || g.alpha < .02)
        return;
    const q = smooth(.03, .93, g.alpha) * grip, leftFret = p.fret[0] < p.pick[0], c = Math.cos(g.wa), s = Math.sin(g.wa);
    for (const [side, source, target] of [['L', p.wristL, leftFret ? p.fret : p.pick], ['R', p.wristR, leftFret ? p.pick : p.fret]]) {
        if (!numeric(source, 2) || !numeric(target, 2))
            continue;
        const [tx, ty] = target;
        const playing = m.cue?.clip.cue === 'strum';
        const pickTravel = (m.action === 'Strum' || m.action === 'StrumStanding' || playing) && side === (leftFret ? 'R' : 'L') && !m.reduced ? strum(playing ? (m.cue?.phase ?? 0) * (m.cue?.clip.duration ?? 0) : Math.max(0, m.time - m.entry)) * meta.height * (playing ? .017 : .009) : 0;
        const ax = (tx - g.pivot[0]) * g.fx, ay = (ty + pickTravel - g.pivot[1]) * g.fy;
        wristTarget(rig, side, source, g.wx + ax * c - ay * s, g.wy + ax * s + ay * c, q, side === 'L' ? -1 : 1, !!m.personality);
    }
}
const phoneGrip = [476, 438];
function telephoneHand(rig, ear = 1, elite = false) {
    const head = rig.by.get('head'), phone = rig.by.get('phone');
    if (!head || !phone || phone.alpha < .015)
        return;
    if (!elite) {
        const [gx, gy] = srcOf(head, [head.at[0] - 4, head.at[1] + head.rect[3] * .60]);
        wristTarget(rig, 'L', phone.pivot, gx, gy, smooth(.06, .97, phone.alpha) * ear, -1);
        return;
    }
    const forearm = rig.by.get('forearmR'), arm = rig.by.get('armR'), torso = rig.by.get('torso');
    if (!forearm || !arm || !torso)
        return;
    // Signed source geometry: right bent sleeve is drawn towards camera. Fit the
    // two longitudinal cuts to three authored landmarks; preserve their cross-axis
    // width and sample all children from those same deformed transforms.
    const hold = smooth(.03, .94, phone.alpha);
    const earPoint = srcOf(head, [head.at[0] + head.rect[2] + 2, head.at[1] + head.rect[3] * .71]);
    const screenPoint = srcOf(head, [head.at[0] + head.rect[2] * .74, head.at[1] + head.rect[3] + 70]);
    const elbowEar = srcOf(torso, [416, 221]), elbowScreen = srcOf(torso, [415, 288]);
    const fit = (layer, ux, uy, wx, wy, min, max) => {
        const length = Math.max(1, Math.hypot(ux, uy));
        layer.ax = ux / length;
        layer.ay = uy / length;
        layer.wa = l(layer.wa, angleTo(layer.wa, Math.atan2(wy, wx) - Math.atan2(uy, ux)), hold);
        layer.squash = hold * (clamp(Math.hypot(wx, wy) / length, min, max) - 1);
    };
    fit(arm, (forearm.pivot[0] - arm.pivot[0] + forearm.tx) * arm.fx, (forearm.pivot[1] - arm.pivot[1] + forearm.ty) * arm.fy, l(elbowScreen[0], elbowEar[0], ear) - arm.wx, l(elbowScreen[1], elbowEar[1], ear) - arm.wy, .31, .89);
    reattach(forearm, arm);
    fit(forearm, (phoneGrip[0] - forearm.pivot[0]) * forearm.fx, (phoneGrip[1] - forearm.pivot[1]) * forearm.fy, l(screenPoint[0], earPoint[0], ear) - forearm.wx, l(screenPoint[1], earPoint[1], ear) - forearm.wy, .36, 1.30);
    for (const x of rig.descendants.R)
        reattach(x, x.parentLayer);
    const wp = srcOf(forearm, phoneGrip);
    phone.wx = wp[0];
    phone.wy = wp[1];
    phone.wa = head.wa + l(-.28, .13, ear);
    phone.fx = .67;
    phone.fy = .67;
}
function forward(px, pz, Q) {
    const x = px * Q.cos - pz * Q.sin, z = px * Q.sin + pz * Q.cos;
    return [x + Q.xShift, z * Q.zScale + Q.zShift];
}
function inverse(x0, z0, Q, meta) {
    const x = x0 - Q.xShift, z = (z0 - Q.zShift) / Q.zScale;
    return [meta.foot[0] + (x * Q.cos + z * Q.sin) / (Q.unit * Q.mx), meta.foot[1] + (z * Q.cos - x * Q.sin) / (Q.unit * .77)];
}
function srcOf(x, p) {
    let dx = (p[0] - x.pivot[0]) * x.fx, dy = (p[1] - x.pivot[1]) * x.fy;
    const inset = (dx * x.ax + dy * x.ay) * x.squash, c = Math.cos(x.wa), s = Math.sin(x.wa);
    dx += inset * x.ax;
    dy += inset * x.ay;
    return [x.wx + dx * c - dy * s, x.wy + dx * s + dy * c];
}
function projection(meta, m, r, roleScale, seatAnchor) {
    const unit = (meta.renderScale && finite(meta.renderScale) ? clamp(meta.renderScale, .35, .87) : .61) * (roleScale / .35) / meta.height;
    const mx = r.side * (meta.facing === -1 ? -1 : 1) * (.68 + .32 * Math.abs(r.facing)) * .91;
    const u = (m.u - 870 / 1774) * 20, v = (m.v - 753 / 887) * 10;
    const seat = m.role === 'malder' ? (1 - smooth(.11, .23, Math.hypot(u, v))) * r.stage : 0;
    const a = (m.reduced ? 0 : 1) * r.bank * .29 * (1 - seat);
    return { unit, mx, seat, xShift: 0, zShift: 0, seatY: seatAnchor[1], seatPivot: 0, pelvisX: 0, pelvisZ: 0, zScale: l(1, .72, seat), cos: Math.cos(a), sin: Math.sin(a) };
}
function seatCorrection(Q, rig, meta, seatAnchor) {
    const a = rig.by.get('thighL'), b = rig.by.get('thighR');
    const centerX = (a && b ? (a.wx + b.wx) * .50 - meta.foot[0] : 0) * Q.unit * Q.mx;
    const centerZ = (a && b ? (a.wy + b.wy) * .50 - meta.foot[1] : -.40 * meta.height) * Q.unit * .77;
    const p = forward(centerX, centerZ, Q);
    Q.xShift = (seatAnchor[0] - p[0]) * Q.seat;
    Q.zShift = (seatAnchor[2] - p[1]) * Q.seat;
    Q.seatPivot = centerZ;
    Q.pelvisX = p[0] + Q.xShift;
    Q.pelvisZ = p[1] + Q.zShift;
}
function contactHand(rig, meta, m, r, Q, table) {
    if (m.role !== 'fazzy' || m.action !== 'Eat' || !Q.mx)
        return;
    const bottle = rig.by.get('bottle'), head = rig.by.get('head');
    if (!bottle || !head || bottle.alpha < .08)
        return;
    const age = Math.max(0, m.time - r.actionAt) % 2.5;
    const home = Math.hypot((m.u - 677 / 1774) * 20, (m.v - 466 / 887) * 10);
    const homeQ = 1 - smooth(.085, .18, home), drink = smooth(.08, .98, sip(age));
    const cheek = srcOf(head, [head.at[0] + head.rect[2] * .34, head.at[1] + head.rect[3] * .68]);
    const reach = inverse(table[0], table[2] - .034, Q, meta);
    const amount = homeQ * smooth(.0, .32, age) * (1 - smooth(.44, .94, age));
    const x = l(cheek[0], reach[0], amount), y = l(cheek[1] + meta.height * .06, clamp(reach[1], head.wy, head.wy + meta.height * .35), amount);
    wristTarget(rig, 'L', bottle.pivot, x, y, smooth(.06, .97, bottle.alpha) * Math.max(.69 * drink, .81 * amount), -1);
}
function kneeTarget(rig, side, rest, gx, gy, q) {
    const u = rig.by.get('thigh' + side), d = rig.by.get('shin' + side);
    if (!u || !d || q < .01)
        return;
    const du = (d.pivot[0] - u.pivot[0] + d.tx) * u.fx, dv = (d.pivot[1] - u.pivot[1] + d.ty) * u.fy;
    const sx = (rest[0] - d.pivot[0]) * d.fx, sy = (rest[1] - d.pivot[1]) * d.fy;
    const radius = Math.max(1, Math.hypot(sx, sy)), upper = Math.max(1, Math.hypot(du, dv));
    const dx = gx - u.wx, dy = gy - u.wy, dist = clamp(Math.hypot(dx, dy), Math.abs(radius - upper) + .7, upper + radius - .7);
    const base = Math.atan2(dy, dx), bend = Math.acos(clamp((dist * dist + upper * upper - radius * radius) / (2 * dist * upper), -1, 1));
    const restA = Math.atan2(dv, du), wa = angleTo(u.wa, base - restA);
    const branch = wa > u.wa ? -1 : 1;
    const a1 = angleTo(u.wa, wa + branch * bend), a2 = angleTo(u.wa, wa - branch * bend);
    const target = Math.abs(a1 - u.wa) < Math.abs(a2 - u.wa) ? a1 : a2;
    u.wa = l(u.wa, target, q);
    const uc = Math.cos(u.wa), us = Math.sin(u.wa);
    d.wx = u.wx + du * uc - dv * us;
    d.wy = u.wy + du * us + dv * uc;
    d.wa = l(d.wa, angleTo(d.wa, Math.atan2(gy - d.wy, gx - d.wx) - Math.atan2(sy, sx)), q);
}
const benchAdvance = (z, Q) => Q.seat * .118 * smooth(.031, .153, z - Q.seatPivot);
function worldFoot(Q, meta, lower, boot, ground) {
    const p = srcOf(lower, boot), tx = (p[0] - meta.foot[0]) * Q.unit * Q.mx, tz = (p[1] - meta.foot[1]) * Q.unit * .77;
    const extra = benchAdvance(tz, Q);
    const x = tx * Q.cos - tz * Q.sin + Q.xShift + ground[0] - .548 * extra, z = (tx * Q.sin + tz * Q.cos) * Q.zScale + Q.zShift + ground[1] + .836 * extra;
    return [x, z];
}
function plantLegs(rig, meta, m, r, Q, dt, seatAnchor) {
    const ground = [(m.u - .5) * 20, (m.v - .5) * 10];
    const skate = m.role === 'serge' && m.action === 'Skate';
    for (let i = 0; i < 2; i++) {
        const side = i === 0 ? 'L' : 'R', sign = i === 0 ? -1 : 1, foot = r.feet[i], d = rig.by.get('shin' + side), boot = SILHOUETTES[m.role]['shin' + side]?.boot;
        if (!d || !boot)
            continue;
        const p = worldFoot(Q, meta, d, boot, ground), hold = channel(skate ? SKATE : WALK, r.step + i * .5, 4, true);
        const on = !m.reduced && hold > .66 && r.move > .30 && r.speed > .040 && Q.seat < .35;
        if (on && !foot.on) {
            foot.x = p[0];
            foot.z = p[1];
        }
        // Ice stance is a true linear glide instead of a static locked shoe.
        if (on && skate) {
            foot.x = damp(foot.x, p[0], dt, .038);
            foot.z = damp(foot.z, p[1], dt, .028);
        }
        foot.on = on;
        foot.w = damp(foot.w, on ? hold : 0, dt, on ? .074 : .036);
        if (Q.seat > .02) {
            const placeZ = (seatFrontWorld(Q, ground, seatAnchor)), baseX = ground[0] + Q.xShift + sign * .055;
            const goal = inverse(baseX - ground[0], placeZ - ground[1], Q, meta);
            kneeTarget(rig, side, boot, goal[0], goal[1], Q.seat * .83);
        }
        else if (foot.w > .01) {
            const slack = Math.hypot(foot.x - p[0], foot.z - p[1]);
            const gate = slack > .12 ? 0 : 1 - smooth(.045, .12, slack);
            const goal = inverse(foot.x - ground[0], foot.z - ground[1], Q, meta);
            kneeTarget(rig, side, boot, goal[0], goal[1], foot.w * gate * (skate ? .38 : .70));
        }
    }
}
const seatFrontWorld = (Q, ground, base) => ground[1] + base[2] + .156 + Q.seat * .018;
function updateRun(r, m) {
    const dt = clamp(m.dt, .00015, .075), x = (m.u - r.u) * 20, z = (m.v - r.v) * 10, len = Math.hypot(x, z), valid = len > .00010 && len < .23;
    r.u = m.u;
    r.v = m.v;
    const motion = (m.walk || m.action === 'Walk' || m.action === 'Skate') && (valid || r.speed > .016);
    if (motion !== r.wantMove) {
        r.wantMove = motion;
        r.moveAt = m.time;
        if (!motion)
            r.settle = r.speed;
    }
    if (m.action !== r.poseAction) {
        r.poseAction = m.action;
        r.actionAt = m.time;
    }
    r.speed = damp(r.speed, valid ? Math.min(1.05, len / dt) : 0, dt, valid ? .073 : .14);
    r.move = damp(r.move, motion ? 1 : 0, dt, motion ? .105 : .16);
    const step = valid ? len : r.speed * .54 * dt;
    r.step = (r.step + step / PERSON[m.role].pace) % 1;
    const target = valid && motion ? x / len : Math.sin(m.yaw);
    const facing0 = r.facing;
    r.facing = damp(r.facing, target, dt, .106);
    const side = r.side;
    if (r.facing > .125)
        r.side = 1;
    else if (r.facing < -.125)
        r.side = -1;
    if (side !== r.side)
        for (const foot of r.feet) {
            foot.on = false;
            foot.w = 0;
        }
    r.bank = damp(r.bank, clamp((r.facing - facing0) / dt, -3.3, 3.3) * .10, dt, .15);
    r.lean = damp(r.lean, (m.reduced ? 0 : .18) * r.facing * smooth(.04, .44, r.speed), dt, .16);
    r.flex = damp(r.flex, (((r.facing - facing0) * 9) + r.bank) * PERSON[m.role].after, dt, .105);
    const wants = !(m.personality && m.role === 'malder') && (m.action === 'Sit' || m.action === 'SitDown' || m.action === 'Strum' || m.action === 'Smoke');
    if (Number(wants) !== r.stageWant) {
        r.stageFrom = r.stage;
        r.stageWant = Number(wants);
        r.stageAt = m.time;
    }
    const reach = clamp((m.time - r.stageAt) / (m.reduced ? .26 : wants ? .66 : .62));
    const easing = seatCurve(wants, reach);
    r.stage = l(r.stageFrom, r.stageWant, wants ? easing : 1 - easing);
    r.stage = clamp(r.stage, 0, 1.04);
    const line = m.caption?.serial ?? -1;
    if (line !== r.line) {
        r.line = line;
        r.lineAt = m.time;
    }
    r.mouth = damp(r.mouth, clamp(m.voice), dt, m.voice > r.mouth ? .038 : .065);
    return dt;
}
const FOOT_NAMES = ['shinL', 'shinR'];
function spriteVertex(rig, x, ux, vy, vn, rank, meta, m, r, Q) {
    const inset = (ux * x.ax + vy * x.ay) * x.squash;
    ux += inset * x.ax;
    vy += inset * x.ay;
    const z0 = (x.wy + ux * Math.sin(x.wa) + vy * Math.cos(x.wa) - meta.foot[1]) * Q.unit * .77;
    const x0 = (x.wx + ux * Math.cos(x.wa) - vy * Math.sin(x.wa) - meta.foot[0]) * Q.unit * Q.mx;
    const extra = benchAdvance(z0, Q);
    const tx = x0 * Q.cos - z0 * Q.sin + Q.xShift - .548 * extra;
    const tz = (x0 * Q.sin + z0 * Q.cos) * Q.zScale + Q.zShift + .836 * extra + Math.min(0, z0 - Q.seatPivot) * Q.seat * .37;
    let h = .007 + Math.max(0, -z0) * .64;
    if (Q.seat > .005) {
        let high = Math.max(.006, Q.seatY + (Q.seatPivot - z0) * 1.12);
        if (x.id.startsWith('thigh'))
            high = Math.max(high, Q.seatY + .012);
        if (x.id.startsWith('shin'))
            high = Math.max(high, (Q.seatY + .010) * (1 - smooth(.10, .94, vy / Math.max(1, x.rect[3]))));
        h = l(h, high, Q.seat);
    }
    const side = x.id.endsWith('L') ? 0 : 1, boot = FOOT_NAMES.includes(x.id);
    if (boot) {
        const g = (m.role === 'serge' && m.action === 'Skate' ? SKATE : WALK);
        const lift = channel(g, r.step + side * .5, 3, true) * r.move * (1 - Q.seat) * (m.reduced ? .27 : 1);
        const blend = smooth(.15, .97, vy / Math.max(1, x.rect[3]));
        h = l(h, .006 + lift, blend) + lift * .12;
    }
    // No external background plane. All points remain on a shallow depth-varying
    // surface above the same contact region as the existing static environment.
    rig.pos[3 * vn] = tx;
    rig.pos[3 * vn + 1] = h + rank * .000047;
    rig.pos[3 * vn + 2] = tz;
    rig.opacity[vn] = x.alpha * m.visibility;
}
const channelFor = { torso: C.t, head: C.h, armL: C.l, armR: C.r, forearmL: C.f, forearmR: C.g, thighL: C.L, thighR: C.R, shinL: C.S, shinR: C.T, guitar: C.n };
const forProp = { phone: C.p, guitar: C.c, cigarette: C.v, bottle: C.b, bowl: C.q, dumbbell: C.o, parcel: C.z, propMobile: C.p };
const cuePower = (q) => q ? smooth(.07, .34, q.phase) * (1 - smooth(.70, .96, q.phase)) : 0;
function applyActing(x, v, m, r, h) {
    if (!m.personality)
        return v;
    if (x.extra)
        v = { ...v, alpha: 0 };
    const q = r.actingBlend;
    if (q < .001)
        return v;
    const base = IDLE[m.role], a = m.cue?.envelope, idx = channelFor[x.id];
    const ch = (i) => (a?.[i] ?? 0);
    const scale = x.id === 'torso' ? 1 : 0;
    const sw = x.id === 'thighL' || x.id === 'thighR';
    const power = cuePower(m.cue), label = m.cue?.clip.cue;
    const j = forProp[x.id];
    let alpha = v.alpha;
    if (j !== undefined)
        alpha = l(alpha, clamp(base[j] + ch(j)), q);
    if (x.id === 'phone' && m.routePhone)
        alpha = 1;
    if (x.id === 'parcel' && label === 'candy')
        alpha = 0;
    if (x.id === 'propMap')
        alpha = label === 'map' ? q * power : 0;
    if (x.id === 'propShirt')
        alpha = label === 'shirt' ? q * power : 0;
    if (x.id === 'propCandy')
        alpha = label === 'candy' ? q * power : 0;
    if (x.id === 'propSpoon')
        alpha = label === 'pelmeni' ? q * power : 0;
    const compressed = m.role === 'serge' ? -.065 : m.role === 'proxy' ? -.028 : 0;
    const extra = x.id === 'propMap' ? -.24 : x.id === 'propCandy' ? -.30 : x.id === 'propMobile' ? -.16 : 0;
    const bounded = (x.id.startsWith('forearm') ? 1.66 : x.id.startsWith('arm') ? 1.48 : x.id.startsWith('thigh') ? .38 : x.id.startsWith('shin') ? .55 : 10);
    return { a: clamp(v.a + q * (idx === undefined ? 0 : base[idx] + ch(idx)) + extra, -bounded, bounded),
        dx: v.dx + h * q * (scale * (base[C.x] + ch(C.x)) + (sw ? (x.id.endsWith('L') ? -1 : 1) * (m.role === 'serge' ? .018 : .009) : 0)),
        dy: v.dy + h * q * (scale * (base[C.y] + ch(C.y)) + (sw && m.role === 'serge' ? .025 : 0)),
        sx: x.extra ? (x.id === 'propMap' ? 1.04 : x.id === 'propShirt' ? 1.05 : .65) : v.sx,
        sy: x.extra ? (x.id === 'propMap' ? .78 : x.id === 'propShirt' ? 1.05 : .65) : v.sy + q * (scale * (base[C.s] + ch(C.s)) + (sw ? compressed : 0)), alpha };
}
const yCels = forearmAtlas.cels;
function applyCels(rig, m, r, dt) {
    const cue = m.cue?.clip, mode = cue?.cue, phase = cuePower(m.cue), q = r.actingBlend;
    let dirty = false;
    for (const i of [0, 1]) {
        const slot = rig.forearmSlots[i];
        if (slot < 0)
            continue;
        const side = i ? 'R' : 'L';
        const gesture = phase > .24 && ((mode === 'horns' && i === 1) ? 'horns' : (mode === 'one' && i === 0) ? 'index' : (mode === 'thumb' && i === (m.role === 'proxy' ? 0 : 1)) ? 'thumb' : cue?.id === 'serge-clap' ? 'clap' : 'closed') || 'closed';
        const key = m.role + '.' + side + '.' + gesture;
        if (r.cells[i] !== key) {
            const a = yCels[key] ?? yCels[m.role + '.' + side + '.closed'], [x, y, w, h] = a, [aw, ah] = forearmAtlas.size;
            const x0 = (x + .30) / aw, y0 = 1 - (y + .30) / ah, x1 = (x + w - .30) / aw, y1 = 1 - (y + h - .30) / ah;
            rig.poseUV.set([x0, y0, x1, y0, x0, y1, x1, y1], slot * 8);
            r.cells[i] = key;
            rig.geometry.attributes.poseUv.needsUpdate = true;
        }
        let want = q;
        // Preserve the approved open palm for a wave (not an unrelated stock fist).
        if (cue?.id.endsWith('-wave'))
            want *= 1 - (m.role === 'proxy' && i === 0 || m.role === 'klyk' && i === 0 ? .97 * phase : 0);
        if (m.role === 'klyk' && m.action === 'Phone')
            want = Math.max(want, i === 1 ? .96 : 0);
        const amount = m.exactFrame ? want : Math.round(damp(r.closed[i], want, dt, .053) * 128) / 128;
        r.closed[i] = Math.abs(amount - want) < .016 ? want : amount;
        for (let f = 0; f < 4; f++) {
            const k = (slot * 4 + f) * 2 + 1;
            if (Math.abs(rig.info[k] - r.closed[i]) > 1e-5) {
                rig.info[k] = r.closed[i];
                dirty = true;
            }
        }
    }
    if (dirty)
        rig.geometry.attributes.partInfo.needsUpdate = true;
}
function actingHands(rig, m, r) {
    const q = r.actingBlend, act = m.cue?.clip.id ?? '', mode = m.cue?.clip.cue, phase = cuePower(m.cue);
    const cue = m.cue?.envelope, active = phase * q;
    const neutral = 1 - .93 * phase;
    const targets = {};
    const set = (side, x, y, weight, bend, source) => {
        const hand = source ?? grips[m.role][side === 'L' ? 0 : 1], before = targets[side];
        // One intent per arm. Action dominates rest as the clip enters, and every
        // separate attachment is refreshed using the final hierarchy.
        const sum = weight + (before?.q ?? 0), mixTo = sum > .0001 ? weight / sum : 1;
        targets[side] = { p: before ? [l(before.p[0], hand[0], mixTo), l(before.p[1], hand[1], mixTo)] : [...hand], x: before ? l(before.x, x, mixTo) : x, y: before ? l(before.y, y, mixTo) : y, q: Math.min(1, sum), b: before?.b ?? bend };
    };
    for (const x of resting[m.role]) {
        const extra = m.role === 'fazzy' && m.cue?.clip.id === 'fazzy-glasses' && x.side === 'L';
        set(x.side, x.target[0], x.target[1], q * (extra ? .70 : neutral), x.bend);
    }
    const head = rig.by.get('head');
    if (head && active > .006) {
        if (act === 'fazzy-glasses') {
            const corner = srcOf(head, [head.at[0] + head.rect[2] * .31, head.at[1] + head.rect[3] * .32]);
            set('L', corner[0] - 7, corner[1] + 11, active * .98, 1, [69, 284]);
        }
        if (mode === 'soda')
            set('L', head.wx - 53, head.wy - 11, active * .89, 1);
        if (mode === 'pelmeni')
            set('R', head.wx - 13, head.wy + 134 * (1 - (cue?.[C.u] ?? 0)), active * .94, -1);
        if (mode === 'cigarette')
            set('R', head.wx - 30, head.wy - 16, active * .75, -1);
        if (act === 'klyk-mute-mic')
            set('L', head.wx - 14, head.wy + 109, active * .83, 1);
        if (act === 'klyk-minute')
            set('L', head.wx - 90, head.wy + 107, active * .93, 1);
        if (act === 'klyk-wave')
            set('L', head.wx - 109, head.wy + 76 + 11 * Math.sin((m.cue?.phase ?? 0) * 26), active * .85, 1);
        if (act === 'proxy-headset')
            set('R', head.wx + 85, head.wy - 31, active * .90, -1);
        if (act === 'serge-head-hands') {
            set('L', head.wx - 74, head.wy - 38, active * .94, 1);
            set('R', head.wx + 65, head.wy - 40, active * .94, -1);
        }
        if (act === 'serge-clap') {
            const f = m.cue?.phase ?? .5;
            const impact = Math.max(Math.exp(-Math.pow((f - .36) / .072, 2)), Math.exp(-Math.pow((f - .61) / .068, 2)));
            const gap = l(46, 4, impact), cy = head.wy + 135;
            set('L', head.wx - gap, cy, active * .98, 1, [46, 343]);
            set('R', head.wx + gap, cy + 3, active * .98, -1, [490, 457]);
        }
        if (act === 'proxy-stomach' || act === 'proxy-pulse') {
            set('L', head.wx - 30, head.wy + 268, active * .96, 1);
            set('R', head.wx + 36, head.wy + 251, active * .96, -1);
        }
        if (mode === 'map' || mode === 'shirt') {
            set('L', head.wx - 102, head.wy + 153, active * .86, 1);
            set('R', head.wx + 90, head.wy + 170, active * .86, -1);
        }
    }
    for (const side of ['L', 'R']) {
        const event = targets[side];
        const playing = m.role === 'malder' && (rig.by.get('guitar')?.alpha ?? 0) > .015;
        const phoning = m.role === 'klyk' && side === 'R' && (rig.by.get('phone')?.alpha ?? 0) > .015;
        if (event && !playing && !phoning)
            wristTarget(rig, side, event.p, event.x, event.y, event.q, event.b, true);
    }
}
export function updateResident62(rig, r, meta, m, roleScale, seatAnchor = SEAT, tableAnchor = TABLE, detail = true, contacts = false) {
    const dt = updateRun(r, m), blink = analyticBlink(m.time, m.phaseOffset);
    const atRest = m.personality && !m.walk && !m.otherLine && (m.state === 'Idle' || m.state === 'Hover' || m.state === 'AmbientAction' || m.state === 'Cooldown');
    r.actingBlend = m.exactFrame ? 1 : damp(r.actingBlend, atRest ? 1 : 0, dt, atRest ? .138 : .080);
    const move = (previous, target, tau) => m.exactFrame ? target : damp(previous, target, dt, tau);
    for (const x of rig.sorted) {
        x.squash = 0;
        const v = applyActing(x, layerPose(x.id, m, r, meta.height, blink), m, r, meta.height);
        const tau = x.id.startsWith('arm') ? .084 : x.id.startsWith('forearm') ? .071 : x.id === 'head' ? .074 : x.id.endsWith('R') ? .069 : .074;
        x.angle = move(x.angle, v.a, tau);
        x.tx = move(x.tx, v.dx, .082);
        x.ty = move(x.ty, v.dy, .083);
        x.xs = move(x.xs, v.sx, .102);
        x.ys = move(x.ys, v.sy, .108);
        x.alpha = move(x.alpha, v.alpha, x.id === 'blink' ? .026 : heldAction[x.id] ? .11 : .049);
        if (x.parentLayer)
            reattach(x, x.parentLayer);
        else {
            x.wx = x.pivot[0] + x.tx;
            x.wy = x.pivot[1] + x.ty;
            x.wa = x.angle;
            x.fx = x.xs;
            x.fy = x.ys;
        }
    }
    const Q = projection(meta, m, r, roleScale, seatAnchor);
    seatCorrection(Q, rig, meta, seatAnchor);
    if (m.personality) {
        if (r.actingBlend > .001)
            actingHands(rig, m, r);
        applyCels(rig, m, r, dt);
    }
    if (m.role === 'malder')
        guitarHands(rig, meta, m, m.personality ? l(1, clamp(IDLE.malder[C.d] + (m.cue?.envelope[C.d] ?? 0)), r.actingBlend) : 1);
    if (m.role === 'klyk')
        telephoneHand(rig, m.personality ? l(1, clamp(IDLE.klyk[C.e] + (m.cue?.envelope[C.e] ?? 0)), r.actingBlend) : 1, !!m.personality);
    contactHand(rig, meta, m, r, Q, tableAnchor);
    plantLegs(rig, meta, m, r, Q, dt, seatAnchor);
    const h = meta.height, b = m.reduced ? 0 : smooth(.015, .26, r.speed), t = m.time;
    for (let j = 0; j < rig.slots.length; j++) {
        const a = rig.slots[j];
        for (let v = 0; v < 4; v++) {
            const x = (a.at[0] - a.pivot[0] + (v % 2) * a.rect[2]) * a.fx;
            const y = (a.at[1] - a.pivot[1] + (v > 1 ? a.rect[3] : 0)) * a.fy;
            spriteVertex(rig, a, x, y, j * 4 + v, j, meta, m, r, Q);
        }
        const grid = rig.grids.get(a);
        if (grid !== undefined) {
            for (let gy = 0; gy <= GRID; gy++)
                for (let gx = 0; gx <= GRID; gx++) {
                    const u = gx / GRID, v = gy / GRID, ix = grid + gy * (GRID + 1) + gx;
                    const outer = detail ? smooth(.14, .46, Math.abs(u - .5)) : 0;
                    const fall = m.reduced || !detail ? 0 : a.id === 'head' ? outer * smooth(.42, .93, v) : smooth(.56, .99, v);
                    const phase = r.step * 6.283 - v * 1.1, twitch = Math.sin(t * 2.7 - v * 2.2) * (.002 + outer * .001) + Math.sin(phase) * b * .005 + r.flex * .011;
                    const xx = (a.at[0] - a.pivot[0] + u * a.rect[2] + h * fall * twitch) * a.fx;
                    const yy = (a.at[1] - a.pivot[1] + v * a.rect[3] + h * fall * (Math.cos(phase) * b * .004 + Math.cos(t * 2.4) * .001 + r.bank * .008 + (m.personality && m.role === 'malder' && a.id === 'head' ? r.actingBlend * (.005 * Math.sin(t * 2.2 - v * 6) + (m.cue?.envelope[C.w] ?? 0) * .042) : 0))) * a.fy;
                    spriteVertex(rig, a, xx, yy, ix, j, meta, m, r, Q);
                }
        }
    }
    rig.geometry.attributes.position.needsUpdate = true;
    rig.geometry.attributes.partOpacity.needsUpdate = true;
    if (!contacts)
        return null;
    const [gx, gz] = [(m.u - .5) * 20, (m.v - .5) * 10];
    const each = (i) => {
        const id = FOOT_NAMES[i], part = rig.by.get(id), boot = SILHOUETTES[m.role][id]?.boot;
        if (!part || !boot)
            return null;
        const p = worldFoot(Q, meta, part, boot, [gx, gz]), g = (m.role === 'serge' && m.action === 'Skate' ? SKATE : WALK);
        const lift = channel(g, r.step + i * .5, 3, true) * r.move * (1 - Q.seat) * (m.reduced ? .27 : 1);
        return [p[0], .115 + lift, p[1]];
    };
    return { left: each(0), right: each(1), pelvis: [gx + Q.pelvisX, .109 + l(.095, Q.seatY, Q.seat), gz + Q.pelvisZ], seat: Q.seat };
}
export const projectResident62 = (rig, mesh, camera, id, V) => {
    const parts = SILHOUETTES[id];
    let hh = null, tt = null, ll = null;
    for (let i = 0; i < rig.slots.length; i++) {
        const p = rig.slots[i], key = p.id;
        if (!parts[key] || p.alpha < .51)
            continue;
        const head = key === 'head' || key === 'hairBack' || key === 'hairFront';
        const torso = key === 'torso' || key === 'coat';
        const legs = key.startsWith('thigh') || key.startsWith('shin') || key.startsWith('foot');
        if (!head && !torso && !legs)
            continue;
        let box = head ? hh : torso ? tt : ll;
        if (!box)
            box = [Infinity, Infinity, -Infinity, -Infinity];
        const [x0, y0, x1, y1] = parts[key].r, ofs = i * 12;
        for (let j = 0; j < 4; j++) {
            const x = j % 2 ? x1 : x0, y = j > 1 ? y1 : y0;
            for (let axis = 0; axis < 3; axis++)
                V.setComponent(axis, l(l(rig.pos[ofs + axis], rig.pos[ofs + axis + 3], x), l(rig.pos[ofs + axis + 6], rig.pos[ofs + axis + 9], x), y));
            V.applyMatrix4(mesh.matrixWorld).project(camera);
            const sx = .5 * (1 + V.x), sy = .5 * (1 - V.y);
            if (!Number.isFinite(sx) || !Number.isFinite(sy))
                continue;
            box[0] = Math.min(box[0], sx);
            box[1] = Math.min(box[1], sy);
            box[2] = Math.max(box[2], sx);
            box[3] = Math.max(box[3], sy);
        }
        if (head)
            hh = box;
        else if (torso)
            tt = box;
        else
            ll = box;
    }
    if (!tt || !tt.every(Number.isFinite) || tt[2] < 0 || tt[0] > 1 || tt[3] < 0 || tt[1] > 1)
        return null;
    return { head: hh, torso: tt, legs: ll, torsoAnchor: [(tt[0] + tt[2]) * .5, (tt[1] + tt[3]) * .5] };
};
const vertex = `
attribute float partOpacity;
attribute vec2 partInfo,partUv,poseUv;
varying vec2 partFlags,localUV,forearmUV;
varying vec2 spriteUv;
varying float spriteAlpha;
void main(){
 spriteUv=uv;
 partFlags=partInfo;localUV=partUv;forearmUV=poseUv;
 spriteAlpha=partOpacity;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment = `
uniform sampler2D atlas,propsAtlas,forearmAtlas;
uniform vec4 faceNow,faceAnchors;
uniform vec2 faceExtent,lensAt;
varying vec2 spriteUv,partFlags,localUV,forearmUV;
varying float spriteAlpha;
float painter(vec2 v,vec2 span){vec2 z=v/span;return exp(-dot(z,z));}
void main(){
 vec2 uv0=spriteUv,lp=localUV;
 float emission=0.;
 if(partFlags.x>.5&&partFlags.x<1.5){
  vec2 mouth=lp-faceAnchors.xy,brow=lp-faceAnchors.zw;
  float corner=smoothstep(.021,.116,abs(mouth.x));
  float smile=faceNow.x*(corner*.023-.013)+faceNow.y*mouth.y*.24;
  float eye=(faceNow.z*.036+faceNow.w*.018)*painter(brow,vec2(.18,.036));
  vec2 warp=vec2(0.,smile*painter(mouth,vec2(.16,.072))+eye);
  uv0.y-=warp.y*faceExtent.y;
 }
 vec4 texel=partFlags.x>3.5?texture2D(propsAtlas,uv0):texture2D(atlas,uv0);
 if(partFlags.x>.5&&partFlags.x<1.5&&lensAt.x>.01){
  vec2 p=lp-lensAt-vec2(faceNow.w*.027,0.);
  float lock=painter(p,vec2(.205,.034));
  float edge=pow(max(0.,1.-abs(p.x*3.1-p.y*8.4)),22.);
  vec2 streak=p+vec2(.030,.005);
  emission=lensAt.y*lock*(.32+.68*edge);
  texel.rgb=mix(texel.rgb,vec3(.88,.98,1.),min(.95,emission*4.4));
 }
 if(partFlags.x>1.5&&partFlags.x<3.5&&partFlags.y>.0001){
  vec4 authored=texture2D(forearmAtlas,forearmUV);
  float mask=clamp(partFlags.y,0.,1.);
  vec3 mixedRGB=mix(texel.rgb*texel.a,authored.rgb*authored.a,mask);
  float mixedAlpha=mix(texel.a,authored.a,mask);
  texel=vec4(mixedRGB/max(.0001,mixedAlpha),mixedAlpha);
 }
 float a=texel.a*spriteAlpha;
 if(a<.028)discard;
 gl_FragColor=vec4(texel.rgb*vec3(.959,.99,1.04),a);
 #include <colorspace_fragment>
}`;
export function AnimeResident62({ url, pose, runtime, role, anchor, voice, onBounds, onContacts, seatAnchor = SEAT, tableAnchor = TABLE, personality = false }) {
    const meta = useLoader(AnimeMetaLoader, url + '.json');
    const texture = useLoader(TextureLoader, url + '-atlas.webp');
    const propsAtlas = useLoader(TextureLoader, '/vfx/v63/resident-props.webp');
    const jointAtlas = useLoader(TextureLoader, '/vfx/v64/resident-forearms.webp');
    const rig = useMemo(() => makeAnimeGeometry(meta, personality ? role.id : undefined), [meta, personality, role.id]);
    const mark = faceMarks[role.id];
    const art = useMemo(() => {
        texture.colorSpace = SRGBColorSpace;
        texture.generateMipmaps = false;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.needsUpdate = true;
        propsAtlas.colorSpace = SRGBColorSpace;
        propsAtlas.generateMipmaps = false;
        propsAtlas.minFilter = LinearFilter;
        propsAtlas.magFilter = LinearFilter;
        propsAtlas.needsUpdate = true;
        jointAtlas.colorSpace = SRGBColorSpace;
        jointAtlas.generateMipmaps = false;
        jointAtlas.minFilter = LinearFilter;
        jointAtlas.magFilter = LinearFilter;
        jointAtlas.needsUpdate = true;
        const [tileW, tileH] = meta.parts.find(x => x.id === 'head').rect.slice(2);
        return new ShaderMaterial({ name: 'Residents / grounded atlas V6.4', uniforms: { atlas: { value: texture }, propsAtlas: { value: propsAtlas }, forearmAtlas: { value: jointAtlas }, faceNow: { value: new Vector4() }, faceAnchors: { value: new Vector4(...mark.slice(0, 4)) }, faceExtent: { value: new Vector2(tileW / meta.atlas[0], tileH / meta.atlas[1]) }, lensAt: { value: new Vector2() } }, vertexShader: vertex, fragmentShader: fragment,
            transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, toneMapped: false });
    }, [texture, propsAtlas, jointAtlas, meta, mark]);
    const run = useRef(residentMotion62(pose.u, pose.v, pose.yaw, pose.action === 'Sit')), mesh = useRef(null);
    const sent = useRef(false), tmp = useMemo(() => new Vector3(), []);
    const callbacks = useRef({ onBounds, onContacts });
    callbacks.current = { onBounds, onContacts };
    useEffect(() => () => { rig.geometry.dispose(); }, [rig]);
    useEffect(() => () => art.dispose(), [art]);
    useEffect(() => () => { callbacks.current.onBounds?.(role.id, null); callbacks.current.onContacts?.(role.id, null); }, [role.id]);
    useFrame(({ camera }, dt0) => {
        const o = mesh.current, b = o?.parent;
        if (!o || !b?.parent?.visible || !runtime.enabled || runtime.paused || document.hidden || pose.visibility < .032) {
            if (sent.current) {
                sent.current = false;
                onBounds?.(role.id, null);
                onContacts?.(role.id, null);
            }
            return;
        }
        const span = 'top' in camera && 'bottom' in camera ? Number(camera.top) - Number(camera.bottom) : 4;
        b.rotation.y = -pose.yaw;
        const probe = personality && (pose.state === 'Idle' || pose.state === 'AmbientAction' || pose.state === 'Hover') ? animationProbe64(role.id) : null;
        const yaw = probe ? (probe.direction === 1 ? role.yaw : -role.yaw) : pose.yaw;
        if (probe) {
            const f = run.current;
            f.facing = Math.sin(yaw);
            f.side = f.facing < 0 ? -1 : 1;
            f.step = 0;
            f.move = 0;
            f.speed = 0;
            f.bank = 0;
            f.lean = 0;
            f.flex = 0;
            f.settle = 0;
            f.stage = 0;
            f.stageWant = 0;
            f.u = pose.u;
            f.v = pose.v;
        }
        const cue = runtime.getSnapshot().caption, act = probe ? probe.cue : personality && !runtime.reduced ? runtime.personality.current(role.id) : null;
        const e = act?.envelope, fac = personality && (probe || !runtime.reduced) ? (pose.state === 'Idle' || pose.state === 'AmbientAction' || pose.state === 'Hover' ? 1 : 0) : 0;
        const w = art.uniforms.faceNow.value;
        const tune = (old, v, tau) => probe ? v : damp(old, v, dt0, tau);
        w.set(tune(w.x, fac * (e?.[C.j] ?? 0), .075), tune(w.y, fac * (e?.[C.u] ?? 0), .075), tune(w.z, fac * (e?.[C.m] ?? 0), .070), tune(w.w, fac * (e?.[C.k] ?? 0), .072));
        art.uniforms.lensAt.value.set(mark[4], mark[5] * (e?.[C.i] ?? 0) * fac);
        const contact = updateResident62(rig, run.current, meta, { time: probe ? 10 + probe.phase * .9 : runtime.time, dt: probe ? .075 : dt0, u: pose.u, v: pose.v, yaw, walk: probe ? false : pose.walk, action: probe ? 'Idle' : pose.action, state: probe ? 'Idle' : pose.state,
            entry: pose.entry, visibility: pose.visibility, caption: cue ?? undefined, otherLine: !!cue && cue.id !== role.id, voice: voice?.(role.id)?.level ?? 0,
            reduced: probe ? false : runtime.reduced, role: role.id, phaseOffset: role.scale * 53, personality, cue: act, exactFrame: !!probe, routePhone: personality && role.id === 'klyk' && pose.walk && runtime.pathFlavor(role.id) === 'walk', rinkTurn: personality && runtime.pathFlavor(role.id) === 'turn' }, role.scale, seatAnchor, tableAnchor, span < 8, !!onContacts);
        const smoking = role.id === 'malder' && (pose.action === 'Smoke' || act?.clip.cue === 'cigarette');
        if (onBounds || smoking) {
            o.updateWorldMatrix(true, false);
            if (onBounds)
                onBounds(role.id, projectResident62(rig, o, camera, role.id, tmp));
            if (smoking) {
                const i = rig.slots.findIndex(x => x.id === 'cigarette');
                if (i >= 0) {
                    const j = i * 12 + 3;
                    anchor.current.set(rig.pos[j], rig.pos[j + 1], rig.pos[j + 2]);
                    o.localToWorld(anchor.current);
                }
            }
        }
        if (onContacts)
            onContacts(role.id, contact);
        sent.current = true;
    }, -.04);
    return _jsx("group", { children: _jsx("mesh", { ref: mesh, name: 'Grounded anime / ' + role.id, geometry: rig.geometry, material: art, raycast: noop, frustumCulled: false, renderOrder: 17 }) });
}
