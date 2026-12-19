'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo } from 'react';
import { BufferAttribute, CatmullRomCurve3, Color, DataTexture, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RGBAFormat, RepeatWrapping, SphereGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
const hash = (n) => { const a = Math.sin(n * 76.513 + .17) * 35764.921; return a - Math.floor(a); };
const v = (p) => new Vector3(p[0], p[1], p[2]);
const tube = (p, r) => new TubeGeometry(new CatmullRomCurve3(p.map(v)), 22, r, 7, false);
const turned = (p) => new LatheGeometry(p.map(([x, y]) => new Vector2(x, y)), 32);
function sculpt(seed, w = 28, h = 19) {
    const g = new SphereGeometry(1, w, h), a = g.attributes.position;
    const c = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i), n = .025 * Math.sin(seed + 11 * x + 9 * y + 4 * z) + .011 * Math.sin(seed * 5 + 19 * x - 32 * y + 24 * z) + .013 * Math.cos(21 * z + 13 * x);
        a.setXYZ(i, x * (1 + n), y * (1 + n), z * (1 + n));
        const a0 = .85 + .13 * hash(i + seed) + .05 * y;
        c[i * 3] = a0;
        c[i * 3 + 1] = a0;
        c[i * 3 + 2] = a0;
    }
    g.setAttribute('color', new BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
}
function weave() {
    const W = 96, data = new Uint8Array(W * W * 4);
    for (let j = 0; j < W; j++)
        for (let i = 0; i < W; i++) {
            const f = (Math.cos(Math.PI * i / 2 + Math.cos(j * Math.PI / 6) * .8) * .5 + .5) * (Math.sin(Math.PI * j / 3) * .5 + .5), n = 99 + 96 * f + 37 * hash(i * 79 + j);
            const k = 4 * (i + j * W);
            data[k] = data[k + 1] = data[k + 2] = n;
            data[k + 3] = 255;
        }
    const t = new DataTexture(data, W, W, RGBAFormat);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
}
const cSkin = new Color('#edb39c'), cCheek = new Color('#c9706f'), cLight = new Color('#ffddbf');
function face() {
    const g = new SphereGeometry(1, 38, 25), a = g.attributes.position, c = new Float32Array(a.count * 3), color = new Color();
    for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        const cheek = Math.exp(-((Math.abs(x) - .53) ** 2 * 15 + (y + .13) ** 2 * 18 + (z - .79) ** 2 * 9));
        const smile = Math.exp(-((Math.abs(x) - .46) ** 2 * 35 + (y + .39) ** 2 * 16 + (z - .77) ** 2 * 15));
        const eye = Math.exp(-((Math.abs(x) - .43) ** 2 * 35 + (y - .29) ** 2 * 42 + (z - .86) ** 2 * 18));
        a.setXYZ(i, x * (1 + .07 * cheek), y * (1 - .05 * x * x), z + .12 * cheek + .053 * smile - .105 * eye);
        color.copy(cSkin).lerp(cCheek, cheek * .57 + smile * .14).lerp(cLight, Math.max(0, y) * .22 + .04 * Math.cos(10 * x - 7 * y));
        color.toArray(c, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
}
export function useSantaSculpt() {
    const art = useMemo(() => {
        const cloth = weave();
        const make = (color, roughness, bump = 0, metal = 0) => new MeshStandardMaterial({ color, roughness, metalness: metal, ...(bump ? { bumpMap: cloth, bumpScale: bump } : {}) });
        const red = make('#9c2434', .83, .028), bright = make('#c43845', .82, .017), shade = make('#571e2b', .86, .019), fur = make('#e9e9dc', .90, .032);
        const cream = make('#fff2d6', .81, .021), black = make('#26303a', .54, .013), sole = make('#171d26', .80), gold = make('#c4944f', .36, 0, .62);
        const mouth = make('#411d26', .84), tongue = make('#e17c81', .68), white = make('#fbf0d7', .56), iris = make('#354b57', .29), eye = make('#151422', .29);
        const hide = make('#96674a', .93, .038), rope = make('#d9ae77', .77, .018);
        const skin = new MeshStandardMaterial({ roughness: .65, vertexColors: true, bumpMap: cloth, bumpScale: .013 });
        const grain = new MeshStandardMaterial({ color: '#e4e6da', roughness: .92, bumpMap: cloth, bumpScale: .031, vertexColors: true });
        const faceGeo = face(), furGeo = sculpt(4, 23, 17), beard = sculpt(11, 28, 21), poof = sculpt(18, 16, 12);
        const coat = turned([[0, -.320], [.144, -.318], [.218, -.297], [.249, -.24], [.258, -.175], [.265, -.093], [.264, 0], [.243, .086], [.215, .145], [.184, .200], [.12, .231], [0, .24]]);
        const sackGeo = turned([[0, -.274], [.118, -.27], [.183, -.23], [.218, -.153], [.226, -.053], [.197, .039], [.16, .135], [.111, .198], [.070, .196], [.090, .244], [.073, .28], [0, .285]]);
        const furCuff = turned([[.074, -.034], [.093, -.035], [.109, -.026], [.115, -.004], [.111, .017], [.099, .028], [.085, .029], [.073, .022]]);
        const centerSeam = tube([[0, .19, .130], [.010, .102, .219], [.012, -.017, .271], [.007, -.103, .282], [.004, -.200, .254], [.008, -.273, .218]], .009);
        const leftStache = tube([[0, -.028, .137], [-.036, -.006, .178], [-.077, -.026, .167], [-.109, -.044, .151], [-.132, -.025, .126]], .026);
        const rightStache = tube([[0, -.029, .138], [.037, -.006, .180], [.078, -.027, .171], [.108, -.038, .147], [.133, -.019, .120]], .027);
        const hatTip = tube([[.004, .088, -.005], [.009, .143, -.011], [.045, .187, -.021], [.110, .198, -.044], [.155, .162, -.059]], .048);
        const hatStitch = tube([[-.103, .049, .097], [-.054, .088, .122], [.013, .126, .112], [.061, .144, .082], [.117, .151, .025], [.154, .151, -.049]], .0033);
        return { cloth, red, bright, shade, fur, cream, black, sole, gold, mouth, tongue, white, iris, eye, hide, rope, skin, grain, faceGeo, furGeo, beard, poof, coat, sackGeo, furCuff, centerSeam, leftStache, rightStache, hatTip, hatStitch };
    }, []);
    useEffect(() => () => { for (const r of Object.values(art))
        r.dispose(); }, [art]);
    return art;
}
export function SantaHat({ a }) {
    return _jsxs("group", { name: "Santa hat \u00B7 sewn velvet and fur", children: [_jsx("mesh", { geometry: a.furGeo, material: a.red, position: [.007, .056, 0], scale: [.156, .116, .148] }), _jsx("mesh", { geometry: a.hatTip, material: a.red }), _jsx("mesh", { geometry: a.hatStitch, material: a.bright }), _jsx("mesh", { "rotation-x": Math.PI / 2, position: [0, .014, .006], scale: [1, .95, 1], material: a.fur, children: _jsx("torusGeometry", { args: [.145, .025, 9, 38] }) }), [-1, 0, 1].map((x, i) => _jsx("mesh", { position: [x * .088, .013, .126 - Math.abs(x) * .015], geometry: a.furGeo, material: a.cream, scale: [.045, .023 + .004 * i, .027] }, x)), _jsx("mesh", { geometry: a.furGeo, material: a.grain, position: [.168, .147, -.058], scale: [.046, .043, .039] })] });
}
export function SantaSack({ a }) {
    return _jsxs("group", { name: "Canvas sack of parcels", children: [_jsx("mesh", { geometry: a.sackGeo, material: a.hide }), _jsx("mesh", { position: [.058, -.048, .142], scale: [.133, .176, .093], geometry: a.furGeo, material: a.hide }), _jsx("mesh", { position: [0, .205, 0], "rotation-x": Math.PI / 2, material: a.rope, children: _jsx("torusGeometry", { args: [.08, .014, 7, 24] }) }), [-1, 1].map(s => _jsx("mesh", { position: [s * .079, .177, .04], "rotation-z": s * .61, material: a.rope, children: _jsx("capsuleGeometry", { args: [.013, .077, 3, 7] }) }, s)), _jsx("mesh", { position: [.015, .203, .074], scale: .021, geometry: a.furGeo, material: a.rope })] });
}
export function SantaSculpted({ a, r }) {
    return _jsxs("group", { ref: r.body, visible: false, name: "Santa Claus \u00B7 articulated sculpt", children: [[-1, 1].map((side, i) => _jsxs("group", { ref: i === 0 ? r.legL : r.legR, position: [side * .113, .225, .025], children: [_jsx("mesh", { position: [0, -.093, .008], scale: [.105, .157, .111], geometry: a.furGeo, material: a.shade }), _jsx("mesh", { position: [.009, -.149, .025], scale: [.090, .121, .092], geometry: a.furGeo, material: a.black }), _jsx("mesh", { position: [.012, -.225, .076], scale: [.098, .070, .144], geometry: a.furGeo, material: a.black }), _jsx("mesh", { position: [.010, -.270, .071], scale: [.102, .021, .140], geometry: a.furGeo, material: a.sole }), _jsx("mesh", { position: [0, -.105, .018], scale: .88, geometry: a.furCuff, material: a.fur }), _jsx("mesh", { position: [.002, -.155, .116], scale: [.034, .013, .009], geometry: a.furGeo, material: a.gold })] }, side)), _jsx("mesh", { position: [0, .480, -.012], scale: [1, 1, .92], geometry: a.coat, material: a.red }), _jsx("mesh", { position: [0, .486, -.010], geometry: a.centerSeam, material: a.shade }), _jsx("mesh", { position: [0, .226, -.018], "rotation-x": Math.PI / 2, scale: [1, .94, 1], material: a.fur, children: _jsx("torusGeometry", { args: [.210, .028, 10, 40] }) }), _jsx("mesh", { position: [0, .377, -.009], "rotation-x": Math.PI / 2, scale: [1, .87, .96], material: a.black, children: _jsx("torusGeometry", { args: [.244, .031, 10, 40] }) }), _jsxs("group", { position: [.024, .379, .223], "rotation-y": .06, children: [_jsx("mesh", { scale: [.054, .038, .009], material: a.gold, children: _jsx("boxGeometry", { args: [2, 2, 2] }) }), _jsx("mesh", { position: [0, 0, .010], scale: [.036, .022, .005], material: a.black, children: _jsx("boxGeometry", { args: [2, 2, 2] }) }), _jsx("mesh", { position: [0, 0, .016], scale: [.039, .004, .004], material: a.gold, children: _jsx("boxGeometry", { args: [2, 2, 2] }) })] }), [.545, .630].map((y, i) => _jsx("mesh", { position: [.014, y, .239 - i * .047], scale: [.017, .016, .009], geometry: a.furGeo, material: a.gold }, y)), [-1, 1].map((side, i) => _jsxs("group", { ref: i === 0 ? r.left : r.right, position: [side * .197, .606, .013], "rotation-z": side * .35, children: [_jsx("mesh", { position: [side * .035, -.086, .008], scale: [.090, .160, .090], geometry: a.furGeo, material: a.red }), _jsxs("group", { position: [side * .047, -.209, .033], "rotation-x": -.24, children: [_jsx("mesh", { geometry: a.furCuff, material: a.fur, scale: .78 }), _jsx("mesh", { position: [0, -.069, .017], scale: [.062, .085, .061], geometry: a.furGeo, material: a.black }), _jsx("mesh", { position: [-side * .043, -.063, .059], scale: [.027, .043, .031], geometry: a.furGeo, material: a.black })] })] }, side)), _jsxs("group", { ref: r.head, position: [.006, .772, .028], children: [_jsx("mesh", { geometry: a.faceGeo, material: a.skin, scale: [.151, .155, .145] }), [-1, 1].map(s => _jsx("mesh", { position: [s * .145, -.013, .001], scale: [.035, .051, .030], geometry: a.faceGeo, material: a.skin }, s)), _jsx("mesh", { geometry: a.beard, material: a.grain, position: [0, -.108, .066], scale: [.161, .136, .107] }), [-2, -1, 0, 1, 2].map((i) => _jsx("mesh", { position: [i * .047, -.143 + .020 * Math.abs(i), .106 - .013 * Math.abs(i)], geometry: a.beard, material: i % 2 === 0 ? a.grain : a.fur, scale: [.055, .084 + .005 * (2 - Math.abs(i)), .052], "rotation-z": i * .18 }, i)), _jsxs("group", { ref: r.jaw, position: [.003, -.073, .172], children: [_jsx("mesh", { geometry: a.furGeo, material: a.mouth, scale: [.046, .027, .014] }), _jsx("mesh", { position: [0, -.010, .011], geometry: a.furGeo, material: a.tongue, scale: [.023, .008, .003] }), _jsx("mesh", { position: [-.001, .012, .010], geometry: a.furGeo, material: a.white, scale: [.025, .006, .003] })] }), _jsx("mesh", { geometry: a.leftStache, material: a.cream }), _jsx("mesh", { geometry: a.rightStache, material: a.fur }), _jsx("mesh", { geometry: a.faceGeo, material: a.skin, position: [.005, .014, .152], scale: [.041, .039, .043] }), _jsxs("group", { ref: r.eyes, position: [0, .052, .120], children: [[-1, 1].map(side => _jsxs("group", { position: [side * .059, side * .002, .002], "rotation-y": side * .16, children: [_jsx("mesh", { geometry: a.furGeo, material: a.white, scale: [.037, .024, .016] }), _jsx("mesh", { geometry: a.furGeo, material: a.iris, position: [.003, .001, .013], scale: [.014, .016, .008] }), _jsx("mesh", { geometry: a.furGeo, material: a.eye, position: [.004, .001, .019], scale: [.008, .011, .003] }), _jsx("mesh", { geometry: a.furGeo, material: a.white, position: [.000, .006, .022], scale: .0043 }), _jsx("mesh", { position: [0, 0, .017], material: a.gold, children: _jsx("torusGeometry", { args: [.040, .0046, 6, 26] }) }), _jsx("mesh", { geometry: a.furGeo, material: a.cream, position: [0, .041, -.003], scale: [.042, .011, .014], "rotation-z": side * .19 })] }, side)), _jsx("mesh", { position: [0, .004, .016], geometry: a.furGeo, material: a.gold, scale: [.024, .004, .005] })] }), _jsx("group", { position: [.001, .120, -.020], "rotation-z": -.12, children: _jsx(SantaHat, { a: a }) })] })] });
}
