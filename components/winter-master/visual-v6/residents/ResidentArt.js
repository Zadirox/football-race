'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useMemo } from 'react';
import { BoxGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const tile = (p, s, c, shape, r) => ({ p, s, c, shape, r });
const noninteractive = () => null;
const tailoring = {
    malder: { coat: ['#394f42', .90, .02], cloth: ['#ca8b48', .82, .02], accent: ['#aa6240', .83, .03], piping: ['#e4b575', .61, .12], edge: ['#b97b40', .48, .08] },
    klyk: { coat: ['#e1e9e9', .80, .02], liner: ['#284355', .91, .02], piping: ['#62b9b2', .60, .07], accent: ['#3f888e', .76, .04], steel: ['#a9c5cb', .35, .56], glass: ['#577c9b', .26, .28] },
    fazzy: { coat: ['#292f3f', .88, .01], liner: ['#33344c', .84, .02], piping: ['#93bf8d', .63, .08], accent: ['#57b879', .48, .08], edge: ['#bfd39c', .58, .08] },
    proxy: { coat: ['#28566d', .84, .01], cloth: ['#243a50', .92, .00], accent: ['#db823f', .64, .07], piping: ['#f5ba66', .59, .13], steel: ['#b8c5c6', .38, .54] },
    serge: { coat: ['#292a43', .89, .01], liner: ['#3b3557', .90, .02], piping: ['#b9a2df', .63, .14], accent: ['#8e6ab8', .66, .08], edge: ['#d3a9d8', .58, .16], steel: ['#adb9cd', .36, .52] },
};
export function residentTailoring(m, id) {
    const key = m.name.toLowerCase().replace(/^\S+ /, '');
    const p = tailoring[id][key];
    if (!p)
        return; // sculpted portrait and all vertex shading stay byte-for-byte from the original mesh
    m.color.set(p[0]);
    m.roughness = p[1];
    m.metalness = p[2];
    m.emissive.copy(m.color).multiplyScalar(.50);
}
function batch(parts) {
    const pieces = parts.map(({ p, s, c, shape, r }) => {
        const g = shape === 'dome' ? new SphereGeometry(1, 10, 7) : shape === 'cyl' ? new CylinderGeometry(1, 1, 1, 12, 1) : new BoxGeometry(1, 1, 1);
        g.applyMatrix4(new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...(r ?? [0, 0, 0]))), new Vector3(...s)));
        const n = g.getAttribute('position').count, col = new Color(c), colors = new Float32Array(n * 3);
        for (let i = 0; i < n; i++)
            col.toArray(colors, 3 * i);
        g.setAttribute('color', new Float32BufferAttribute(colors, 3));
        return g;
    });
    const result = mergeGeometries(pieces);
    for (const g of pieces)
        g.dispose();
    if (!result)
        throw new Error('Resident character trim could not be merged');
    result.computeBoundingSphere();
    return result;
}
function trimMaterial(name) {
    const m = new MeshStandardMaterial({ name, vertexColors: true, roughness: .67, metalness: .08, alphaHash: true });
    m.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.18;');
    };
    m.customProgramCacheKey = () => 'npc-v6-dyed-trim-fill';
    return m;
}
// Coordinates are rest-world offsets from original local GLB sockets; construction
// is local-only and bone.attach preserves the world-rest orientation.
const carriedTrim = {
    malder: [{ socket: 'Prop_Guitar', link: 'guitar', items: [
                tile([-.016, -.072, .013], [.048, .007, .010], '#e5bf7d', 'dome'),
                tile([-.021, -.088, .015], [.021, .003, .026], '#654233'),
                tile([-.015, -.096, .015], [.024, .003, .004], '#f4dbac'),
            ] }],
    klyk: [{ socket: 'Prop_Phone', link: 'phone', items: [
                tile([0, -.041, .014], [.062, .010, .008], '#a2dbd4'),
                tile([-.010, -.027, .014], [.032, .005, .009], '#5b929f'),
                tile([.018, .034, .014], [.006, .010, .005], '#b2dde3'),
            ] }],
    fazzy: [{ socket: 'Prop_Bottle', link: 'bottle', items: [
                tile([0, -.016, 0], [.0305, .044, .0315], '#dfd99c', 'cyl'),
                tile([0, -.008, .032], [.034, .009, .002], '#496d43'),
                tile([0, -.033, 0], [.031, .003, .032], '#61784c', 'cyl'),
            ] }],
    proxy: [{ socket: 'Prop_Dumbbell', link: 'dumbbell', items: [
                tile([0, .086, 0], [.052, .008, .050], '#ad7a4b', 'cyl'),
                tile([0, -.089, 0], [.052, .008, .050], '#ad7a4b', 'cyl'),
                tile([0, .093, 0], [.026, .006, .026], '#b5c8cb', 'cyl'),
                tile([0, -.096, 0], [.026, .006, .026], '#b5c8cb', 'cyl'),
            ] }],
    serge: [{ socket: 'Prop_Parcel', link: 'parcel', items: [
                tile([0, .069, 0], [.161, .007, .043], '#dfb983'),
                tile([0, .071, .003], [.035, .010, .097], '#cc9bd0'),
                tile([0, .078, .002], [.034, .011, .014], '#f8e4ba', 'dome'),
            ] }],
};
export function installResidentTrim(scene, id, owned) {
    const geometries = [], items = [];
    scene.updateMatrixWorld(true);
    for (const { socket, link, items: specs } of carriedTrim[id]) {
        const anchor = scene.getObjectByName(socket);
        if (!anchor || !link)
            continue;
        const g = batch(specs), m = trimMaterial('Midnight Cup / ' + link), mesh = new Mesh(g, m);
        mesh.name = 'V6 trim / ' + id + ' / ' + link;
        mesh.raycast = noninteractive;
        const p = anchor.getWorldPosition(new Vector3());
        scene.add(mesh);
        mesh.position.copy(scene.worldToLocal(p));
        scene.updateMatrixWorld(true);
        anchor.attach(mesh);
        owned.add(m);
        geometries.push(g);
        items.push({ node: mesh, name: link });
    }
    return { geometries, items };
}
const bench = [
    ...[-.160, .160].flatMap(x => [-.052, .052].map(z => tile([x, .161, z], [.008, .003, .008], '#c9ac7a', 'cyl'))),
    ...[-.184, -.117, .115, .179].map((x, i) => tile([x, .240 + i % 2 * .001, -.095], [.038, .006, .014], '#cedee6', 'dome')),
    ...[-.154, .154].map(x => tile([x, .225, -.100], [.006, .006, .006], '#e1c189', 'cyl', [Math.PI / 2, 0, 0])),
];
const table = [
    tile([.100, .186, .035], [.068, .022, .045], '#415a60'),
    tile([.100, .201, .035], [.063, .008, .042], '#c78c66'),
    tile([.078, .207, .025], [.012, .003, .007], '#e6d9ac', 'dome'),
    tile([.123, .206, .047], [.010, .002, .006], '#e6d9ac', 'dome'),
    tile([.104, .263, -.044], [.021, .012, .021], '#ddd295', 'cyl'),
    ...[-.14, .14].flatMap(x => [-.060, .060].map(z => tile([x, .1725, z], [.006, .003, .006], '#e1beb1', 'cyl'))),
    ...Array.from({ length: 6 }, (_, i) => tile([-.047 + Math.sin(i * Math.PI / 3) * .039, .247, .015 + Math.cos(i * Math.PI / 3) * .039], [.011, .005, .006], '#f2dfbe', 'dome', [0, i * Math.PI / 3, 0])),
];
export function ResidentSetTrim({ role }) {
    const geom = useMemo(() => batch(role.id === 'malder' ? bench : table), [role.id]);
    const mat = useMemo(() => trimMaterial('Midnight Cup / fixed winter finish'), []);
    useEffect(() => () => { geom.dispose(); mat.dispose(); }, [geom, mat]);
    const isMalder = role.id === 'malder';
    return _jsx("group", { name: "V6 / stationary resident prop finish", position: [(role.home[0] - .5) * 20 + (isMalder ? 0 : .234), .109, (role.home[1] - .5) * 10 + (isMalder ? 0 : -.112)], "rotation-y": isMalder ? role.yaw : .29, children: _jsx("mesh", { "position-z": isMalder ? -.125 : 0, geometry: geom, material: mat, raycast: noninteractive }) });
}
