'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, Shape, ShapeGeometry, Vector3 } from 'three';
// Central evergreen between the station and corner building. This is a manually traced
// occlusion silhouette in the original 1774×887 artwork's pixel coordinates, not replacement art.
// At the current strictly top-down camera, X/Z projection registers this contour with all HD LODs.
const x = 249, y = 347, scale = .44, pix = 20 / 1774 / scale;
const contour = [
    [243.1, 302.8], [244.5, 306.8], [245.7, 310.5], [246.5, 313.7], [248.7, 316.1],
    [250.3, 319.8], [248.6, 322.2], [252.2, 325.7], [252.1, 329.4], [254.7, 331.1], [253.3, 334.1],
    [255.5, 336.4], [255.8, 341.9], [253.8, 344.1], [251.0, 344.4], [251.3, 347.9],
    [248.3, 350.9], [245.6, 350.1], [245.6, 353.3], [243.5, 353.7], [242.6, 348.6],
    [239.4, 346.7], [239.8, 343.3], [234.8, 341.7], [232.4, 338.7], [233.6, 335.1],
    [234.4, 332.9], [234.0, 330.5], [236.1, 327.4], [237.0, 324.2], [237.3, 319.6],
    [239.1, 317.3], [239.2, 313.2], [241.4, 309.1], [241.7, 306.8]
];
export function GrinchTree({ state }) {
    const matches = useRef(false);
    const ref = useRef(null);
    const geom = useMemo(() => {
        const s = new Shape();
        contour.forEach(([px, py], i) => { if (i)
            s.lineTo((px - x) * pix, -(py - y) * pix);
        else
            s.moveTo((px - x) * pix, -(py - y) * pix); });
        s.closePath();
        return new ShapeGeometry(s);
    }, []);
    useLayoutEffect(() => {
        if (!ref.current)
            return;
        const p = ref.current.parent?.getWorldPosition(new Vector3());
        const a = ref.current.parent?.getWorldScale(new Vector3());
        // A user-configured custom Grinch location must not inherit the original tree silhouette.
        if (p && a)
            matches.current = Math.abs(p.x - ((x / 1774 - .5) * 20)) < .010 && Math.abs(p.z - ((y / 887 - .5) * 10)) < .010 && Math.abs(a.x - scale) < .002;
    });
    useFrame(() => { if (ref.current)
        ref.current.visible = matches.current && !state.current.concealed; }, -3);
    useEffect(() => () => geom.dispose(), [geom]);
    return _jsx("mesh", { ref: ref, geometry: geom, position: [0, 1.24, 0], rotation: [-Math.PI / 2, 0, 0], renderOrder: -40, name: "Baked evergreen depth contour", children: _jsx("meshBasicMaterial", { side: DoubleSide, colorWrite: false, depthWrite: true, depthTest: true }) });
}
