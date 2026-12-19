'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { V6Wake } from './wake';
export { TRAIL_ART } from './art';
export function v6PixelsPerWorld(camera, size, viewPosition, fallback) {
    const e = camera.projectionMatrix.elements, p = Math.abs(e[5]) * size * .5;
    // Orthographic divisor is one. A perspective fallback also keeps the visual
    // sandbox useful without changing the map's authored strictly overhead camera.
    const px = e[11] === -1 ? p / Math.max(.15, -viewPosition.z) : p;
    return Number.isFinite(px) && px > 0 ? px : Math.max(1, fallback);
}
/** Local waterline, no added WebGL contexts, textures, post-effects, or hit targets. */
export function V6TokenTrail({ id, target, radius, active, quality, intensity, resetKey, reducedMotion, paused, zoom }) {
    const scene = useThree(s => s.scene), engine = useRef(null);
    const pos = useMemo(() => new Vector3(), []), view = useMemo(() => new Vector3(), []);
    useEffect(() => {
        const wake = new V6Wake(id, quality);
        scene.add(wake.mesh);
        engine.current = wake;
        return () => { engine.current = null; scene.remove(wake.mesh); wake.dispose(); };
    }, [scene, id, quality]);
    useEffect(() => { engine.current?.reset(); }, [resetKey]);
    useFrame(({ camera, size }, dt) => {
        const e = engine.current, o = target.current;
        if (!e)
            return;
        if (!o) {
            e.reset();
            return;
        }
        if (paused || document.hidden)
            return;
        o.updateWorldMatrix(true, false);
        o.getWorldPosition(pos);
        view.copy(pos).applyMatrix4(camera.matrixWorldInverse);
        const px = v6PixelsPerWorld(camera, size.height, view, size.width * Math.max(.2, zoom) / 20);
        e.update(pos, active, dt, radius, Math.max(0, Math.min(1.8, intensity)) * (reducedMotion ? .82 : 1), px, reducedMotion);
    });
    return null;
}
