'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { AnimationMixer, DoubleSide, Shape, ShapeGeometry, SRGBColorSpace, TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { localEggURL } from './config';
import { point } from '../map-environment/coords';
import { SECRET_ART_WIDTH, SECRET_ART_HEIGHT, WINTER_SECRET_SITES, winterSecretAnchor } from './concealment';
import { Grinch } from './Grinch';
import { Snowman } from './Snowman';
import { Gift } from './Gift';
import { Fan } from './Fan';
import { Passenger } from './Passenger';
import { Magic } from './Magic';
import { MagicSky } from './MagicSky';
import { ManholeUltra } from './ManholeUltra';
import { ChimneySanta } from './ChimneySanta';
const ART = { grinch: Grinch, snowman: Snowman, gift: Gift, fan: Fan, passenger: Passenger, magic: Magic, chimneySanta: ChimneySanta, manholeUltra: ManholeUltra };
// Idle props should read as part of the streetscape. The original size is
// restored for each cinematic, and this never changes HTML hit geometry.
const IDLE_SCALE = {
    grinch: .84, snowman: .88, gift: .80, fan: .86, passenger: .90, magic: .88, chimneySanta: .86, manholeUltra: .87,
};
const init = () => ({ phase: 'idle', elapsed: 0, time: 0, reduced: false, aimX: 0, aimZ: 1 });
class ArtworkBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
function Model({ url, state }) {
    const asset = useLoader(GLTFLoader, url);
    const model = useMemo(() => clone(asset.scene), [asset]);
    const mixer = useMemo(() => new AnimationMixer(model), [model]);
    const phase = useRef('');
    useFrame((_, dt) => {
        if (state.current.frozen)
            return;
        const desired = state.current.phase;
        if (phase.current !== desired) {
            const named = asset.animations.find(c => c.name.toLowerCase().includes(desired)) ?? asset.animations[0];
            mixer.stopAllAction();
            if (named)
                mixer.clipAction(named).reset().play();
            phase.current = desired;
        }
        mixer.update(Math.min(.06, dt) * (state.current.reduced ? .25 : 1));
    });
    useEffect(() => () => { mixer.stopAllAction(); mixer.uncacheRoot(model); }, [mixer, model]);
    return _jsx("primitive", { object: model, dispose: null });
}
function SpriteArt({ url, state, columns = 1, rows = 1, fps = 10 }) {
    const source = useLoader(TextureLoader, url);
    const tex = useMemo(() => { const t = source.clone(); t.colorSpace = SRGBColorSpace; t.repeat.set(1 / columns, 1 / rows); t.needsUpdate = true; return t; }, [source, columns, rows]);
    useEffect(() => () => tex.dispose(), [tex]);
    const group = useRef(null);
    useFrame(() => {
        const s = state.current, count = columns * rows, section = Math.max(1, Math.floor(count / 3));
        const start = count < 3 ? 0 : s.phase === 'active' ? section * 2 : s.phase === 'hover' ? section : 0;
        const n = count < 3 ? count : s.phase === 'active' ? count - start : section;
        const frame = start + (s.reduced ? 0 : Math.floor(s.elapsed * fps) % n);
        tex.offset.set(frame % columns / columns, (rows - 1 - Math.floor(frame / columns)) / rows);
        if (group.current)
            group.current.rotation.y = s.reduced ? 0 : s.aimX * .046;
    });
    return _jsx("group", { ref: group, children: _jsxs("mesh", { rotation: [-Math.PI / 2, 0, 0], position: [0, .06, -.12], renderOrder: 33, children: [_jsx("planeGeometry", { args: [1.1, 1.1] }), _jsx("meshBasicMaterial", { map: tex, transparent: true, depthWrite: false, toneMapped: false })] }) });
}
function Actor({ def, env, board, base, conceal }) {
    const foreground = useRef(null);
    const anchor = useMemo(() => conceal ? winterSecretAnchor(def.animation) : def, [conceal, def]);
    const idle = useMemo(() => point(anchor.u, anchor.v, .098), [anchor]);
    const cinematic = useMemo(() => point(def.u, def.v, .098), [def]);
    const cover = useMemo(() => {
        if (!conceal)
            return undefined;
        const site = WINTER_SECRET_SITES[def.animation];
        const path = new Shape();
        site.cover.forEach(([x, y], i) => {
            const p = point(x / SECRET_ART_WIDTH, y / SECRET_ART_HEIGHT);
            if (i)
                path.lineTo(p.x, -p.z);
            else
                path.moveTo(p.x, -p.z);
        });
        path.closePath();
        return new ShapeGeometry(path);
    }, [conceal, def.animation]);
    useEffect(() => () => cover?.dispose(), [cover]);
    const unit = useRef(null), clock = useRef({ elapsed: 0, phase: 'idle' }), state = useRef(init());
    useFrame(({ clock: c }, dt) => {
        const w = env.current, s = state.current, r = clock.current, t = performance.now() / 1000;
        const on = w.active?.definition.id === def.id;
        const p = on ? def : anchor;
        const dx = w.aim ? (w.aim.u - p.u) * 20 : 0, dz = w.aim ? (w.aim.v - p.v) * 10 : 1;
        const d = Math.hypot(dx, dz);
        const hidden = def.animation === 'grinch' || def.animation === 'magic' || def.animation === 'chimneySanta' || def.animation === 'manholeUltra';
        const hover = w.hoveredId === def.id || !conceal && !hidden && w.aim && d < Math.max(.49, def.size * 1.42);
        const phase = on ? 'active' : !w.active && hover ? 'hover' : 'idle';
        const frozen = !!board.settings.paused && !on;
        if (!frozen) {
            if (r.phase !== phase) {
                r.phase = phase;
                r.elapsed = 0;
            }
            else
                r.elapsed += Math.min(.10, dt);
        }
        Object.assign(s, { phase, elapsed: on ? t - w.active.started : r.elapsed, time: frozen ? s.time : c.elapsedTime, frozen, concealed: conceal && !on, reduced: w.reduced, giftVariant: on ? w.active.variant : undefined, klykTimes: on ? w.active.klyk?.times : undefined, aimX: d > .003 ? dx / d : 0, aimZ: d > .003 ? dz / d : 1 });
        const [u0, v0, u1, v1] = board.settings.viewport;
        const visible = w.enabled && w.visuals !== false && (on || p.u >= u0 - .035 && p.u <= u1 + .035 && p.v >= v0 - .07 && p.v <= v1 + .07);
        if (unit.current) {
            unit.current.scale.setScalar(def.size * (on ? 1 : IDLE_SCALE[def.animation]));
            unit.current.position.copy(on ? cinematic : idle);
            unit.current.visible = visible;
        }
        if (foreground.current)
            foreground.current.visible = visible && !on;
    }, -4);
    const Artwork = ART[def.animation], fallback = _jsx(Artwork, { state: state, url: def.animation === 'chimneySanta' ? base + 'media/chimney-santa-mask.webp' : undefined });
    const model = localEggURL(base, def.model), sprite = localEggURL(base, def.sprite);
    return _jsxs(_Fragment, { children: [cover && _jsx("mesh", { ref: foreground, geometry: cover, "position-y": .98, "rotation-x": -Math.PI / 2, renderOrder: -41, raycast: () => null, name: WINTER_SECRET_SITES[def.animation].name, children: _jsx("meshBasicMaterial", { side: DoubleSide, colorWrite: false, depthWrite: true, depthTest: true }) }), _jsx("group", { ref: unit, position: cinematic, scale: def.size, children: model || sprite ? _jsx(ArtworkBoundary, { fallback: fallback, children: _jsx(Suspense, { fallback: fallback, children: model ? _jsx(Model, { url: model, state: state }) : _jsx(SpriteArt, { url: sprite, state: state, columns: def.spriteColumns, rows: def.spriteRows, fps: def.spriteFPS }) }) }, model ?? sprite) : fallback })] });
}
function Sky({ origin, env }) {
    const state = useRef(init());
    useFrame(({ clock }, dt) => {
        const w = env.current, active = w.enabled && w.visuals !== false && w.active?.definition.id === origin.id;
        Object.assign(state.current, { phase: active ? 'active' : 'idle', elapsed: active ? performance.now() / 1000 - w.active.started : 0, time: clock.elapsedTime, reduced: w.reduced });
    }, -4);
    return _jsx(MagicSky, { state: state, center: [.073, .590] });
}
export function EggWorld({ defs, env, board, base, conceal = false }) {
    const magic = defs.find(d => d.animation === 'magic');
    return _jsxs("group", { children: [_jsx("hemisphereLight", { args: ['#d8ecff', '#65718b', 2.45] }), _jsx("directionalLight", { color: "#ffd6a9", intensity: 2.7, position: [-4, 9, -3] }), defs.map(d => _jsx(Actor, { def: d, env: env, board: board, base: base, conceal: conceal }, d.id)), magic && _jsx(Sky, { origin: magic, env: env })] });
}
