'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, Shape, ShapeGeometry, Vector3 } from 'three';
/** Painted foreground fir beside the civic palace steps. Only writes depth:
 * keeps the original progressive terrain pixels, including every snow cap and lit needle. */
export function MagicFir({ state }) {
    const matches = useRef(false);
    const x = 530, y = 700, s = .27, px = 20 / 1774 / s;
    const ref = useRef(null);
    const geom = useMemo(() => {
        const silhouette = [
            [522, 679], [524.5, 681.8], [526, 683.8], [525.7, 687], [528.2, 689],
            [528.3, 691.4], [530.4, 693], [529.6, 695.1], [532.1, 697],
            [531.8, 699], [533.4, 701], [532.8, 703], [533.7, 705.7],
            [532.3, 707.8], [532.4, 709.7], [529.2, 711.8], [527.5, 711.6],
            [527.2, 714], [525.2, 714], [524.5, 710.7], [519.7, 711.4],
            [519.1, 707], [519.3, 701.3], [520.4, 698.9], [516.9, 697.4],
            [514.8, 696], [513.5, 693.4], [515.1, 691.7], [516.5, 689.8],
            [518, 686.5], [517.7, 684.4], [520.3, 683.5], [521, 681.6],
        ];
        const path = new Shape();
        silhouette.forEach(([a, b], i) => { if (i)
            path.lineTo((a - x) * px, -(b - y) * px);
        else
            path.moveTo((a - x) * px, -(b - y) * px); });
        path.closePath();
        return new ShapeGeometry(path);
    }, [px]);
    useLayoutEffect(() => {
        if (!ref.current)
            return;
        const p = ref.current.parent?.getWorldPosition(new Vector3());
        const scale = ref.current.parent?.getWorldScale(new Vector3());
        if (p && scale)
            matches.current = Math.abs(p.x - (x / 1774 - .5) * 20) < .010 && Math.abs(p.z - (y / 887 - .5) * 10) < .010 && Math.abs(scale.x - s) < .002;
    });
    useFrame(() => { if (ref.current)
        ref.current.visible = matches.current && !state.current.concealed; }, -3);
    useEffect(() => () => geom.dispose(), [geom]);
    return _jsx("mesh", { ref: ref, geometry: geom, position: [0, 1.28, 0], rotation: [-Math.PI / 2, 0, 0], renderOrder: -40, name: "Civic forecourt evergreen depth matte", children: _jsx("meshBasicMaterial", { side: DoubleSide, colorWrite: false, depthWrite: true, depthTest: true }) });
}
