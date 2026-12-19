'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SoftShadow } from '../easter-eggs/CameoHumanoid';
const pass = () => null;
const it = (k, p, size, c, shape = 'box', r, radius) => ({ k, p, size, c, shape, r, radius });
const wood = ['#704323', '#885a36', '#956243', '#a87349', '#8b593a'];
const dark = '#233542', steel = '#8e9692', snow = '#d8edf0';
const bench = [
    ...[0, 1, 2, 3].map(i => it('wood', [0, .151, -.058 + i * .040], [.465, .024, .034], wood[i], 'box', undefined, .005)),
    ...[0, 1, 2].map(i => it('wood', [0, .196 + i * .042, -.100 - i * .014], [.462, .031, .023], wood[(i + 2) % 5], 'box', [.18, 0, 0], .004)),
    ...[-1, 1].flatMap(sign => {
        const x = sign * .183;
        return [
            it('metal', [x, .073, -.074], [.024, .155, .029], dark, 'box', [-.10, 0, .055 * sign], .007),
            it('metal', [x, .072, .062], [.024, .148, .030], dark, 'box', [.14, 0, .075 * sign], .007),
            it('metal', [x, .117, -.004], [.027, .023, .174], dark, 'box', undefined, .005),
            it('metal', [x, .213, -.104], [.021, .151, .018], dark, 'box', [.27, 0, 0], .006),
            it('metal', [x, .192, .054], [.023, .081, .023], dark, 'box', [.15, 0, 0], .006),
            it('metal', [x, .229, -.013], [.030, .024, .128], dark, 'box', [-.07, 0, 0], .008),
            ...[0, 1, 2, 3].map(i => it('metal', [x, .166, -.058 + i * .04], [.010, .007, .010], steel, 'sphere')),
        ];
    }),
    ...[-.16, -.077, .042, .127, .185].map((x, i) => it('snow', [x, .285 + .003 * Math.sin(i), -.131], [.070 + .018 * Math.sin(i), .012, .025], i % 2 ? snow : '#c5dce3', 'sphere')),
];
const table = [
    ...[-1, 1].flatMap(x => [-1, 1].map(z => it('wood', [x * .108, .075, z * .079], [.026, .155, .029], '#5f4537', 'box', [z * .16, 0, x * -.12], .004))),
    ...[-1, 1].map(z => it('wood', [0, .111, z * .066], [.253, .034, .019], '#725238', 'box', undefined, .004)),
    ...[0, 1, 2, 3].map(i => it('wood', [0, .160, -.081 + i * .054], [.298, .028, .052], wood[(i + 1) % 5], 'box', undefined, .008)),
    it('paper', [-.052, .178, .034], [.122, .004, .079], '#d2b091', 'box', [0, -.17, 0], .003),
    it('ceramic', [-.038, .184, .023], [.101, .022, .101], '#788cbd', 'sphere'),
    it('ceramic', [-.038, .194, .023], [.086, .024, .085], '#d9e7f2', 'sphere'),
    it('ceramic', [-.038, .203, .023], [.071, .009, .071], '#72819d', 'sphere'),
    ...Array.from({ length: 7 }, (_, i) => {
        const a = i * 6.283 / 7, x = -.038 + Math.cos(a) * .024, z = .023 + Math.sin(a) * .024;
        return [
            it('food', [x, .211 + .003 * Math.cos(i), z], [.022, .012, .017], ['#eca76f', '#f4be82', '#e8a963'][i % 3], 'sphere', [0, a, 0]),
            it('food', [x + .003, .218, z + .001], [.009, .003, .006], '#fad2a1', 'sphere'),
        ];
    }).flat(),
    it('ceramic', [-.038, .211, .024], [.021, .006, .020], '#fff4d0', 'sphere'),
    ...Array.from({ length: 4 }, (_, i) => it('food', [-.038 + Math.cos(i * 1.6) * .011, .218, .024 + Math.sin(i * 1.6) * .011], [.007, .003, .003], '#5b7731', 'sphere')),
    it('glass', [.076, .204, -.051], [.035, .053, .033], '#23544e', 'cyl', [0, 0, .018]),
    it('glass', [.076, .234, -.051], [.032, .020, .030], '#367a58', 'sphere'),
    it('glass', [.076, .248, -.051], [.015, .026, .015], '#356846', 'cyl'),
    it('metal', [.076, .265, -.051], [.018, .010, .018], '#d3a44a', 'cyl'),
    it('paper', [.076, .206, -.051], [.036, .022, .035], '#d9bb6a', 'cyl'),
    it('glass', [.083, .207, -.028], [.004, .033, .005], '#83ba77', 'box', [0, 0, .10]),
    it('ceramic', [.063, .193, .054], [.042, .029, .041], '#a2bdd2', 'cyl'),
    it('glass', [.063, .209, .054], [.031, .003, .031], '#49523a', 'cyl'),
    it('metal', [-.006, .183, .076], [.013, .003, .044], '#b4c3b9', 'box', [0, -.26, 0], .003),
    it('metal', [-.011, .183, .093], [.016, .005, .021], '#b4c3b9', 'sphere'),
];
// The personality variant keeps the top/contact coordinates but uses a compact
// inlaid market counter rather than the old orange park-plank silhouette.
const table63 = [
    ...table.filter(v => v.k !== 'wood' && v.k !== 'paper'),
    ...[-1, 1].flatMap(x => [-1, 1].map(z => it('metal', [x * .108, .072, z * .071], [.022, .146, .023], '#303e44', 'box', [z * .11, 0, x * -.09], .004))),
    it('wood', [0, .145, 0], [.285, .031, .221], '#3e2d27', 'box', undefined, .006),
    it('wood', [0, .162, 0], [.314, .024, .234], '#59444a', 'box', undefined, .008),
    it('wood', [0, .174, 0], [.282, .009, .202], '#836854', 'box', undefined, .006),
    ...[-1, 1].flatMap(side => [
        it('metal', [0, .178, side * .106], [.293, .007, .006], '#9c8562', 'box', undefined, .004),
        it('metal', [side * .146, .178, 0], [.006, .007, .204], '#9c8562', 'box', undefined, .004),
        ...[-1, 1].map(sign => it('metal', [side * .135, .180, sign * .096], [.008, .004, .008], '#a7916b', 'sphere')),
    ]),
    it('paper', [-.043, .180, .027], [.132, .003, .092], '#766c68', 'box', [0, -.17, 0], .003),
    it('paper', [.076, .206, -.051], [.036, .022, .035], '#d9bb6a', 'cyl')
];
const notFood = (s) => !['glass', 'food', 'ceramic', 'paper'].includes(s.k);
function build(parts, fine = false) {
    const rough = { wood: .77, metal: .38, snow: .85, ceramic: .28, food: .68, glass: .29, paper: .84 };
    const metal = { wood: .0, metal: .44, snow: 0, ceramic: .04, food: 0, glass: .14, paper: 0 };
    const specs = [parts.filter(notFood), parts.filter(x => !notFood(x))].filter(x => x.length);
    const materials = specs.map(() => new MeshStandardMaterial({
        vertexColors: true, roughness: 1, metalness: 1, emissive: '#d6a183', emissiveIntensity: fine ? .145 : .3
    }));
    for (const m of materials) {
        m.onBeforeCompile = shader => {
            shader.vertexShader = ('attribute vec3 propDial; varying vec3 vPropDial;\n' + shader.vertexShader).replace('#include <color_vertex>', '#include <color_vertex>\n vPropDial=propDial;');
            shader.fragmentShader = ('varying vec3 vPropDial;\n' + shader.fragmentShader)
                .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=vPropDial.x;')
                .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=vPropDial.y;')
                .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*vPropDial.z;');
        };
        m.customProgramCacheKey = () => 'fr-v62-furniture-grain-1';
    }
    const meshes = specs.map((set, index) => {
        const pieces = set.map(spec => {
            let g = spec.shape === 'sphere' ? new SphereGeometry(.5, 11, 7) :
                spec.shape === 'cyl' ? new CylinderGeometry(.47, .5, 1, 13, 1) : spec.radius ? new RoundedBoxGeometry(1, 1, 1, 2, .19) : new BoxGeometry(1, 1, 1, 5, 3, 7);
            if (g.index) {
                const copy = g.toNonIndexed();
                g.dispose();
                g = copy;
            }
            const pos = g.getAttribute('position'), n = pos.count, tint = new Color(spec.c);
            const colors = new Float32Array(n * 3), dial = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) {
                const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
                const w = spec.k === 'wood';
                const ring = Math.sin(26 * z + 3.1 * Math.sin(x * 5.2) + spec.p[2] * 47.3);
                const split = Math.pow(Math.max(0, Math.sin(61 * z + 1.6 * Math.sin(x * 8) + spec.p[2] * 29.2)), 9);
                const value = w ? .94 + .24 * ring - .15 * split + .10 * y : .96 + .11 * y - .06 * z;
                colors.set([tint.r * value, tint.g * value, tint.b * value], i * 3);
                dial.set([rough[spec.k], metal[spec.k], w ? .20 : spec.k === 'snow' ? .32 : .12], i * 3);
            }
            g.setAttribute('color', new Float32BufferAttribute(colors, 3));
            g.setAttribute('propDial', new Float32BufferAttribute(dial, 3));
            g.applyMatrix4(new Matrix4().compose(new Vector3(...spec.p), new Quaternion().setFromEuler(new Euler(...(spec.r ?? [0, 0, 0]))), new Vector3(...spec.size)));
            return g;
        });
        const g = mergeGeometries(pieces);
        pieces.forEach(p => p.dispose());
        return { g, material: materials[index] };
    });
    return meshes;
}
export function ResidentSet62({ role, kind, personality = false }) {
    const isBench = kind === 'bench';
    const meshes = useMemo(() => build(isBench ? bench : personality ? table63 : table, personality && !isBench), [isBench, personality]);
    useEffect(() => () => { for (const m of meshes) {
        m.g.dispose();
        m.material.dispose();
    } }, [meshes]);
    const x = (role.home[0] - .5) * 20, z = (role.home[1] - .5) * 10;
    return _jsx("group", { name: isBench ? 'V62 / неподвижная лавка' : 'V62 / стол Фаззи', position: [x + (isBench ? 0 : .255), .109, z + (isBench ? 0 : .015)], "rotation-y": isBench ? role.yaw : .17, children: _jsxs("group", { position: [0, 0, isBench ? -.130 : 0], children: [_jsx(SoftShadow, { s: isBench ? [.31, .155] : [.222, .15], o: .60, p: [.011, .004, .019] }), meshes.map((m, i) => _jsx("mesh", { geometry: m.g, material: m.material, raycast: pass }, i))] }) });
}
export function Footprint62({ source, role }) {
    const left = useRef(null), right = useRef(null);
    useFrame(() => {
        const point = source.current;
        const visit = (g, p) => {
            if (!g)
                return;
            g.visible = !!p;
            if (!p)
                return;
            // The ground plane stays below both boots rather than inheriting actor pose.
            g.position.set(p[0], .115, p[2]);
            const o = role.id === 'serge' ? .65 : .54;
            const h = Math.min(.09, Math.max(0, p[1] - .115));
            g.scale.setScalar(1 + h * .84);
            const shadow = g.children[0];
            if (shadow)
                shadow.material.uniforms.uOpacity.value = o * (1 - h * 4);
        };
        visit(left.current, point?.left);
        visit(right.current, point?.right);
    }, .015 * -1);
    return _jsxs(_Fragment, { children: [_jsx("group", { ref: left, visible: false, name: "V62 / left contact", children: _jsx(SoftShadow, { s: role.id === 'serge' ? [.037, .088] : [.058, .064], o: .58, p: [.012, .0, .008] }) }), _jsx("group", { ref: right, visible: false, name: "V62 / right contact", children: _jsx(SoftShadow, { s: role.id === 'serge' ? [.037, .088] : [.058, .064], o: .58, p: [.012, .0, .008] }) })] });
}
