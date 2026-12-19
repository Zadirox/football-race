'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { v6PixelsPerWorld } from '../../visual-v6/trails';
import { V6Wake } from '../../visual-v6/trails/wake';
import { snow62, fire62 } from './weather';
import { neon62, gold62 } from './craft';
import { ghost62, rift62 } from './void';
import { TrailRibbon62 } from './engine';
import { createElite63 } from '../../visual-v63/trails';
import { isEliteTrail } from '../../visual-v63/trails/art';
export const trailPalette62 = { '01': snow62, '02': fire62, '03': neon62, '04': gold62, '05': ghost62, '06': rift62 };
/** Both histories track the same real path for instant comparison. Only the
 * selected branch submits a draw; a cold render does not reset the path. */
export function TokenTrail62({ id, target, radius, active, quality, intensity, resetKey, reducedMotion, paused, zoom, reborn, elite = false }) {
    const scene = useThree(s => s.scene), slot = useRef(null);
    const pos = useMemo(() => new Vector3(), []), view = useMemo(() => new Vector3(), []);
    useEffect(() => {
        const old = new V6Wake(id, quality), next = new TrailRibbon62(id, trailPalette62[id]);
        // Elite history is allocated only for the three affected slots. It runs in
        // parallel with V6.2 so mid-motion A/B does not reset or warm the trail.
        const elite63 = isEliteTrail(id) ? createElite63(id) : null;
        slot.current = { old, next, elite63 };
        scene.add(old.mesh, next.mesh);
        if (elite63)
            scene.add(elite63.ribbon.mesh, elite63.fragments.mesh);
        return () => { slot.current = null; scene.remove(old.mesh, next.mesh); old.dispose(); next.dispose(); if (elite63) {
            scene.remove(elite63.ribbon.mesh, elite63.fragments.mesh);
            elite63.dispose();
        } };
    }, [scene, id, quality]);
    useEffect(() => { slot.current?.old.reset(); slot.current?.next.reset(); slot.current?.elite63?.reset(); }, [resetKey]);
    useFrame(({ camera, size }, dt) => {
        const v = slot.current, o = target.current;
        if (!v)
            return;
        if (!o) {
            v.old.reset();
            v.next.reset();
            v.elite63?.reset();
            return;
        }
        if (paused || document.hidden) {
            if (reborn)
                v.old.mesh.visible = false;
            else
                v.next.mesh.visible = false;
            v.elite63?.hide();
            return;
        }
        o.updateWorldMatrix(true, false);
        o.getWorldPosition(pos);
        view.copy(pos).applyMatrix4(camera.matrixWorldInverse);
        const px = v6PixelsPerWorld(camera, size.height, view, size.width * Math.max(.2, zoom) / 20);
        // V6Wake samples as usual so the old version can appear without waiting.
        v.old.update(pos, active, dt, radius, reborn ? 0 : intensity * (reducedMotion ? .82 : 1), px, reducedMotion);
        const upgraded = Boolean(elite && v.elite63);
        v.next.update(pos, active, dt, radius, px, quality, reducedMotion, intensity, reborn && !upgraded);
        v.elite63?.update(pos, active, dt, radius, px, quality, reducedMotion, intensity, reborn && upgraded);
    }, -.01);
    return null;
}
