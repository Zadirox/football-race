import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';
export const AURA61 = ['01', '02', '03', '04', '05', '06'];
const atlas = {
    '01': () => import('./weather').then(m => m.createAurora61),
    '02': () => import('./ice').then(m => m.createIce61),
    '03': () => import('./champion').then(m => m.createChampion61),
    '04': () => import('./weather').then(m => m.createStorm61),
    '05': () => import('./mythic').then(m => m.createDark61),
    '06': () => import('./mythic').then(m => m.createDivine61),
};
const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
export function Aura61({ id, target, radius, zoom, moving, paused, reduced, quality, onReady }) {
    const scene = useThree(s => s.scene);
    const slot = useRef(null);
    useEffect(() => {
        let dead = false, created = null;
        atlas[id]().then(make => {
            if (dead)
                return;
            const art = created = make();
            art.group.name = 'FootballRace.V61.Aura.' + id;
            art.group.visible = false;
            art.group.userData.aura61 = id;
            scene.add(art.group);
            slot.current = { art, frame: { time: 0, dt: 0, px: 6, lod: 0, speed: 0, start: 0, stop: 0, reduced: false, heading: 0 }, prev: new Vector3(), next: new Vector3(), delta: new Vector3(), frustum: new Frustum(), matrix: new Matrix4(), bounds: new Sphere(), init: false, moving: false };
            onReady(id);
        }).catch(e => { if (!dead)
            console.warn('[FR V6.1] Aura artwork unavailable, using V6:', id, e); });
        return () => { dead = true; slot.current = null; if (created) {
            scene.remove(created.group);
            created.dispose();
            onReady(null);
        } };
    }, [id, scene, onReady]);
    useFrame(({ camera, size }, dt) => {
        const s = slot.current, v = target.current;
        if (!s || !v)
            return;
        const { art, frame: f } = s;
        v.getWorldPosition(s.next);
        const base = Math.max(.02, radius);
        const px = camera.type === 'OrthographicCamera' ? size.height * .5 * Math.abs(camera.projectionMatrix.elements[5]) * base : zoom * 6;
        // At overview the same authored silhouettes gain only a small bounded margin.
        const scale = base * (1 + 0.18 * (1 - smooth(5, 13, px)));
        art.group.position.copy(s.next);
        art.group.position.y = Math.max(.017, s.next.y - .125);
        art.group.scale.setScalar(scale);
        s.bounds.center.copy(art.group.position);
        s.bounds.radius = scale * 2.65;
        s.frustum.setFromProjectionMatrix(s.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        art.group.visible = s.frustum.intersectsSphere(s.bounds);
        if (!s.init || s.delta.subVectors(s.next, s.prev).lengthSq() > base * base * 25)
            s.delta.set(0, 0, 0);
        s.prev.copy(s.next);
        s.init = true;
        if (!art.group.visible || paused || document.hidden)
            return;
        f.dt = Math.min(.066, Math.max(0, dt));
        f.px = px;
        f.lod = smooth(5, 22, px) * (quality === 'low' ? .72 : quality === 'medium' ? .89 : 1);
        f.reduced = reduced;
        f.time += f.dt * (reduced ? .15 : 1);
        if (s.moving !== moving) {
            if (moving) {
                f.start = 1;
                f.stop = 0;
            }
            else {
                f.stop = 1;
                f.start = 0;
            }
            s.moving = moving;
        }
        const restrained = reduced ? .28 : 1;
        f.start = Math.max(0, f.start - f.dt * 2.1);
        f.stop = Math.max(0, f.stop - f.dt * 1.35);
        f.speed += (Number(moving) * restrained - f.speed) * Math.min(1, f.dt * 6);
        if (s.delta.lengthSq() > 1e-10) {
            const goal = Math.atan2(s.delta.z, s.delta.x);
            f.heading += Math.atan2(Math.sin(goal - f.heading), Math.cos(goal - f.heading)) * Math.min(1, f.dt * 9);
        }
        if (reduced) {
            const a = f.start, b = f.stop;
            f.start = a * .30;
            f.stop = b * .30;
            art.update(f);
            f.start = a;
            f.stop = b;
        }
        else
            art.update(f);
    }, -1);
    return null;
}
