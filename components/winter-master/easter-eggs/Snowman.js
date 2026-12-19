'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, CatmullRomCurve3, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, Object3D, RepeatWrapping, RGBAFormat, SphereGeometry, TubeGeometry, Vector3, } from 'three';
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (lo, hi, x) => { const a = clamp((x - lo) / (hi - lo)); return a * a * (3 - 2 * a); };
const hash = (n) => { const x = Math.sin(n * 123.673 + .572) * 43758.5453; return x - Math.floor(x); };
const pale = '#f5fbff', glove = '#9d253c', navy = '#20324d', amber = '#db874b';
const flatVert = 'varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const shadowFrag = 'varying vec2 vUV;void main(){vec2 p=vUV*2.-1.;float r2=dot(p,p);float a=exp(-r2*3.1)*(1.-smoothstep(.76,1.,r2));gl_FragColor=vec4(.047,.075,.126,a*.33);}';
const releaseAt = .64, impactAt = 1.02;
function grain(wool) {
    const n = 96, data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
            const u = x / n, v = y / n, r = (a) => a - Math.floor(a);
            const warp = Math.cos((u * 16 + Math.sin(v * 2 * Math.PI * 16) * .2) * Math.PI * 2) * .5 + .5;
            const cross = Math.sin((v * 24 + .4 * Math.abs(Math.sin(u * Math.PI * 16))) * Math.PI * 2) * .5 + .5;
            const pore = r(Math.sin(x * 52.129 + y * 19.197) * 14172.489);
            const g = wool ? 99 + 80 * warp + 44 * cross + 24 * pore : 122 + 57 * pore + 36 * Math.sin(u * Math.PI * 12) * Math.sin(v * Math.PI * 10);
            const k = (y * n + x) * 4;
            data[k] = data[k + 1] = data[k + 2] = g;
            data[k + 3] = 255;
        }
    const tex = new DataTexture(data, n, n, RGBAFormat);
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
}
const tint1 = new Color('#e5f1fc'), tint2 = new Color('#f7faff'), tint3 = new Color('#d0e4f7');
function sculpt(seed, w = 28, h = 18) {
    const g = new SphereGeometry(1, w, h);
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    const colors = [tint1, tint2, tint3];
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        // Low-frequency asymmetry plus packed-snow grain, continuous across the UV seam.
        const k = 1 + .016 * Math.sin(x * 11 + y * 7 - z * 6 + seed) + .012 * Math.cos(z * 8 - y * 12 + seed * 3) +
            .006 * Math.sin(x * 42 + y * 22 + z * 28 + seed * 9);
        p.setXYZ(i, x * k, y * k, z * k);
        const lift = .48 + .22 * y + .18 * Math.cos(x * 7 + y * 12 - z * 10 + seed) + .1 * Math.sin(z * 30 - y * 25 + seed);
        const t = colors[Math.floor(hash(Math.floor((x + y * 11 + z * 91) * 93.7) + seed * 163) * 3)];
        c.set([t.r * (.82 + .18 * lift), t.g * (.85 + .15 * lift), t.b * (.9 + .10 * lift)], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
}
const curve = (list, width) => new TubeGeometry(new CatmullRomCurve3(list.map(v => new Vector3(...v))), 24, width, 5, false);
export function Snowman({ state }) {
    const root = useRef(null), actor = useRef(null), head = useRef(null), left = useRef(null), right = useRef(null);
    const scarfEnd = useRef(null), held = useRef(null), flying = useRef(null);
    const chips = useRef(null), knit = useRef(null), tufts = useRef(null);
    const eyes = useRef([]), brows = useRef([]), mouth = useRef(null), cheerMouth = useRef(null);
    const pose = useMemo(() => ({ yaw: 0, look: 0, origin: new Vector3(.13, .41, .27), target: new Vector3(), end: new Vector3(), mid: new Vector3(), didLaunch: false }), []);
    const materials = useMemo(() => {
        const snow = grain(false), wool = grain(true);
        return { snow, wool, snowpack: new MeshStandardMaterial({ vertexColors: true, bumpMap: snow, bumpScale: .023, roughness: .82 }),
            cranberry: new MeshStandardMaterial({ color: glove, bumpMap: wool, bumpScale: .025, roughness: .93 }),
            knitBlue: new MeshStandardMaterial({ color: navy, bumpMap: wool, bumpScale: .032, roughness: .92 }),
            woolAccent: new MeshStandardMaterial({ color: '#d58c62', bumpMap: wool, bumpScale: .018, roughness: .86 }) };
    }, []);
    useEffect(() => () => { for (const r of Object.values(materials))
        r.dispose(); }, [materials]);
    const ghost = useMemo(() => new Object3D(), []);
    const shape = useMemo(() => ({ body: sculpt(1), mid: sculpt(3), head: sculpt(9, 32, 22), ball: sculpt(17, 18, 14),
        smile: curve([[-.080, -.045, .177], [-.045, -.065, .194], [0, -.071, .201], [.047, -.060, .193], [.074, -.039, .176]], .0095),
        stitch: curve([[-.006, -.013, .028], [.007, -.048, .043], [.019, -.084, .055], [.021, -.120, .065], [.016, -.165, .071]], .0024),
        scarf: curve([[.006, -.008, .012], [.023, -.043, .028], [.034, -.084, .044], [.035, -.124, .054], [.028, -.166, .066]], .034),
        browL: curve([[-.101, .061, .163], [-.065, .070, .176], [-.033, .048, .193]], .0052),
        browR: curve([[.030, .051, .192], [.064, .070, .178], [.099, .071, .165]], .0052),
        branch: curve([[.019, -.041, .010], [.073, -.055, .019], [.059, -.181, .119], [.051, -.229, .147]], .028),
    }), []);
    useEffect(() => () => { for (const g of Object.values(shape))
        g.dispose(); }, [shape]);
    const hatRibs = useMemo(() => Array.from({ length: 18 }, (_, i) => i * Math.PI / 9), []);
    const pom = useMemo(() => Array.from({ length: 16 }, (_, i) => {
        const y = 1 - 2 * (i + .5) / 16, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
        return [r * Math.cos(a) * .044, y * .041, r * Math.sin(a) * .043, .010 + .007 * hash(i + 33)];
    }), []);
    const snowflakes = useMemo(() => Array.from({ length: 15 }, (_, i) => ({ a: hash(i * 5.2) * 6.283, r: .5 + hash(i + 7) * .8, spin: hash(i + .3) * 7, size: .005 + hash(i + 18) * .012 })), []);
    useLayoutEffect(() => {
        const m = new Object3D(), c = new Color();
        if (knit.current) {
            for (const [i, a] of hatRibs.entries()) {
                m.position.set(Math.cos(a) * .166, .021, Math.sin(a) * .166);
                m.scale.setScalar(1);
                m.updateMatrix();
                knit.current.setMatrixAt(i, m.matrix);
                knit.current.setColorAt(i, c.set(i % 3 === 0 ? '#64768b' : navy));
            }
            knit.current.instanceMatrix.needsUpdate = true;
        }
        if (tufts.current) {
            for (const [i, [x, y, z, k]] of pom.entries()) {
                m.position.set(x - .014, y + .168, z - .018);
                m.scale.setScalar(k);
                m.updateMatrix();
                tufts.current.setMatrixAt(i, m.matrix);
                tufts.current.setColorAt(i, c.set(i % 5 === 0 ? '#889db3' : '#e6edf2'));
            }
            tufts.current.instanceMatrix.needsUpdate = true;
        }
    }, [hatRibs, pom]);
    useFrame(({ camera }, d) => {
        const f = state.current, a = actor.current, h = head.current, l = left.current, r = right.current, tail = scarfEnd.current;
        const ball = held.current, shot = flying.current, parts = chips.current;
        if (!a || !h || !l || !r || !tail || !ball || !shot || !parts)
            return;
        const phase = f.phase, t = f.time, e = f.elapsed, calm = f.reduced;
        const action = phase === 'active', near = phase === 'hover';
        const wind = action ? ease(.07, .55, e) * (1 - ease(.55, releaseAt + .035, e)) : 0;
        const strike = action ? ease(.54, .70, e) * (1 - ease(.79, 1.08, e)) : 0;
        const clap = action ? ease(1.15, 1.46, e) * (1 - ease(1.94, 2.52, e)) : 0;
        const nod = clap * Math.sin((e - 1.10) * 15);
        const sight = near ? 1 : action ? 1 - ease(.57, .74, e) : 0;
        const gaze = Math.atan2(f.aimX || 0, (f.aimX || f.aimZ) ? (f.aimZ || 0) : 1);
        const look = THREEwrap(gaze);
        const target = sight * look + (1 - sight) * .23 * Math.sin(t * .66);
        pose.look += (target - pose.look) * (1 - Math.exp(-Math.min(d, .05) * (calm ? 6 : 11)));
        pose.yaw += ((sight * .44 * look) - pose.yaw) * (1 - Math.exp(-Math.min(d, .05) * 5));
        h.rotation.y = pose.look;
        h.rotation.x = -.64 - .19 * sight + .22 * wind - .25 * strike + .16 * nod + (calm ? 0 : Math.sin(t * 1.12) * .032 * (1 - sight));
        h.rotation.z = .13 - .16 * sight + .23 * wind - .18 * strike + .11 * clap;
        a.rotation.y = pose.yaw - .22 * wind + .34 * strike;
        a.rotation.z = (calm ? 0 : .023 * Math.sin(t * 1.32)) + .12 * wind - .20 * strike - .075 * nod;
        a.position.y = calm ? 0 : .006 * Math.sin(t * 1.8) + .035 * strike + .021 * nod;
        l.rotation.z = -.49 + .12 * Math.sin(t * 2.4) * (calm ? .24 : 1) - .37 * sight + .26 * wind + .36 * strike + .51 * clap;
        l.rotation.x = -.16 - .58 * sight + .51 * strike - 1.10 * clap;
        r.rotation.z = .71 - .21 * Math.sin(t * 1.88) * (calm ? .24 : 1) + .67 * wind - 1.55 * strike + .25 * clap;
        r.rotation.x = -.50 + .97 * wind - 1.38 * strike - .63 * clap;
        tail.rotation.x = -.12 + Math.sin(t * 2.2) * .08 * (calm ? .23 : 1) + .48 * strike + .13 * nod;
        tail.rotation.z = -.14 + (calm ? 0 : Math.cos(t * 2.1) * .067) + .48 * strike - .14 * wind;
        const blink = ease(.03, .085, (t % 4.15)) * (1 - ease(.13, .186, (t % 4.15)));
        for (let i = 0; i < 2; i++) {
            const eye = eyes.current[i], brow = brows.current[i];
            if (eye)
                eye.scale.y = Math.max(.12, 1 - .87 * blink - (i === 0 ? .73 : .29) * sight - .18 * clap);
            if (brow) {
                brow.rotation.z = (i === 0 ? -1 : 1) * (.205 * sight - .14 * clap);
                brow.position.y = -.018 * sight + .011 * clap;
            }
        }
        if (mouth.current) {
            mouth.current.scale.set(1 + .14 * clap, 1 - .30 * sight + .22 * clap, 1);
            mouth.current.position.y = .006 * sight;
        }
        if (cheerMouth.current) {
            cheerMouth.current.visible = clap > .32;
            cheerMouth.current.scale.set(.045 * clap, .017 * clap, .009);
        }
        ball.visible = !action || e < releaseAt || e > 1.92;
        ball.scale.setScalar(action && e > 1.9 ? .070 * ease(1.92, 2.40, e) : .067 + .007 * sight + .012 * wind);
        ball.rotation.x = t * (calm ? .15 : .85);
        ball.rotation.y = t * (calm ? .20 : 1.04);
        if (action && e >= releaseAt && !pose.didLaunch && root.current) {
            ball.getWorldPosition(pose.origin);
            root.current.worldToLocal(pose.origin);
            // View is orthographic. Fly to NDC (0,0) at a near depth and hand off to
            // the screen stamp at that exact point. Final enlargement supplies perspective.
            pose.target.set(0, 0, -.96).unproject(camera);
            root.current.worldToLocal(pose.target);
            pose.mid.copy(pose.origin).lerp(pose.target, .35);
            pose.mid.x += f.aimX * .18;
            pose.mid.z += f.aimZ * .18;
            pose.mid.y += 1.2;
            pose.didLaunch = true;
        }
        if (!action || e < releaseAt)
            pose.didLaunch = false;
        const q = clamp((e - releaseAt) / (impactAt - releaseAt));
        const u = q * (.48 + .52 * q), v = 1 - u;
        const live = action && e >= releaseAt && e < impactAt && !calm;
        // Keep the pipeline warm with a subpixel mesh before the first activation.
        if (live) {
            shot.position.copy(pose.origin).multiplyScalar(v * v).addScaledVector(pose.mid, 2 * v * u).addScaledVector(pose.target, u * u);
            const span = ('top' in camera && 'bottom' in camera) ? Number(camera.top) - Number(camera.bottom) : 7;
            const impactSize = root.current ? span / root.current.getWorldScale(pose.end).x * .073 : .45;
            shot.scale.setScalar(.078 + impactSize * Math.pow(q, 3.8));
            shot.rotation.set(q * 2.8, q * 2.4, q * 5.1);
        }
        else {
            shot.scale.setScalar(.0004);
            shot.position.set(0, .15, .07);
        }
        const age = e - releaseAt;
        parts.visible = live && age > 0 && q < .96;
        if (parts.visible) {
            for (const [i, p] of snowflakes.entries()) {
                const s = clamp(age / (impactAt - releaseAt)), radius = s * p.r * .45;
                ghost.position.copy(shot.position).addScaledVector(pose.target, -.025 * i * s).addScaledVector(pose.origin, .025 * i * s);
                ghost.position.x += Math.cos(p.a) * radius;
                ghost.position.z += Math.sin(p.a) * radius;
                ghost.scale.setScalar(p.size * (1 - ease(.24, 1, s)) * (1 + q * 3));
                ghost.rotation.set(s * p.spin, 0, s * 2 + p.a);
                ghost.updateMatrix();
                parts.setMatrixAt(i, ghost.matrix);
            }
            parts.instanceMatrix.needsUpdate = true;
        }
    });
    return _jsxs("group", { ref: root, name: "Snowman / snowball mischief", children: [_jsxs("mesh", { "rotation-x": -Math.PI / 2, position: [.009, .005, .077], scale: [.82, .78, 1], renderOrder: 26, children: [_jsx("planeGeometry", { args: [1.16, .85] }), _jsx("shaderMaterial", { vertexShader: flatVert, fragmentShader: shadowFrag, transparent: true, depthWrite: false, toneMapped: false })] }), _jsxs("group", { ref: actor, children: [_jsx("mesh", { geometry: shape.body, position: [0, .158, .085], scale: [.211, .159, .186], material: materials.snowpack }), _jsx("mesh", { geometry: shape.mid, position: [-.012, .350, .034], scale: [.160, .153, .151], material: materials.snowpack }), [0, 1, 2].map((n) => _jsxs("mesh", { position: [.011, .200 + n * .053, .237 - (.028 * n)], scale: [.023, .022, .012], children: [_jsx("icosahedronGeometry", { args: [1, 1] }), _jsx("meshStandardMaterial", { color: "#283444", roughness: .46 })] }, n)), _jsxs("mesh", { "rotation-x": Math.PI / 2, position: [-.02, .480, .019], scale: [1, .93, 1], children: [_jsx("torusGeometry", { args: [.153, .030, 10, 36] }), _jsx("primitive", { object: materials.cranberry, attach: "material" })] }), _jsxs("mesh", { "rotation-x": Math.PI / 2, position: [-.017, .462, .026], scale: [1, .88, 1], children: [_jsx("torusGeometry", { args: [.157, .016, 8, 36] }), _jsx("primitive", { object: materials.woolAccent, attach: "material" })] }), _jsxs("group", { ref: scarfEnd, position: [.103, .471, .130], children: [_jsx("mesh", { geometry: shape.scarf, "scale-z": .64, material: materials.cranberry }), _jsx("mesh", { geometry: shape.stitch, material: materials.woolAccent }), [0, 1, 2, 3, 4].map(i => _jsxs("mesh", { position: [.002 + i * .013, -.179, .049], "rotation-z": (2 - i) * .08, children: [_jsx("capsuleGeometry", { args: [.0045, .035 + (i % 2) * .009, 3, 4] }), _jsx("meshStandardMaterial", { color: i % 3 === 0 ? amber : glove, roughness: .86 })] }, i))] }), _jsxs("group", { ref: head, position: [-.019, .628, -.058], children: [_jsx("mesh", { geometry: shape.head, scale: [.190, .179, .195], material: materials.snowpack }), [[-.065, .029, .184], [.067, .027, .184]].map(([x, y, z], i) => _jsxs("group", { position: [x, y, z], ref: el => { eyes.current[i] = el; }, children: [_jsxs("mesh", { scale: [.0185, .0225, .011], children: [_jsx("icosahedronGeometry", { args: [1, 2] }), _jsx("meshStandardMaterial", { color: "#121925", roughness: .27 })] }), _jsxs("mesh", { position: [-.004, .006, .009], scale: [.006, .005, .004], children: [_jsx("sphereGeometry", { args: [1, 10, 6] }), _jsx("meshBasicMaterial", { color: "#ffead0" })] })] }, i)), _jsx("mesh", { ref: el => { brows.current[0] = el; }, geometry: shape.browL, children: _jsx("meshStandardMaterial", { color: "#222e37", roughness: .67 }) }), _jsx("mesh", { ref: el => { brows.current[1] = el; }, geometry: shape.browR, children: _jsx("meshStandardMaterial", { color: "#222e37", roughness: .67 }) }), _jsx("mesh", { ref: mouth, geometry: shape.smile, children: _jsx("meshStandardMaterial", { color: "#282330", roughness: .73 }) }), _jsxs("mesh", { ref: cheerMouth, position: [.007, -.065, .199], visible: false, children: [_jsx("sphereGeometry", { args: [1, 14, 9] }), _jsx("meshStandardMaterial", { color: "#30212f", roughness: .75 })] }), _jsxs("group", { position: [.021, -.004, .178], rotation: [1.43, .04, -.35], children: [_jsxs("mesh", { position: [0, .065, 0], children: [_jsx("coneGeometry", { args: [.030, .128, 22, 3] }), _jsx("meshStandardMaterial", { color: "#de691e", roughness: .55 })] }), [.056, .080, .103].map((y, i) => _jsxs("mesh", { "rotation-x": Math.PI / 2, position: [0, y, 0], children: [_jsx("torusGeometry", { args: [.024 - i * .0052, .0017, 5, 16] }), _jsx("meshStandardMaterial", { color: "#a9451b", roughness: .71 })] }, y))] }), [-1, 1].map(s => _jsxs("mesh", { position: [s * .118, -.041, .146], "rotation-y": s * .62, scale: [.029, .021, .005], children: [_jsx("sphereGeometry", { args: [1, 14, 9] }), _jsx("meshStandardMaterial", { color: "#d4959b", transparent: true, opacity: .61, roughness: .9, depthWrite: false })] }, s)), _jsxs("group", { position: [-.015, .104, -.010], "rotation-z": .18, children: [_jsxs("mesh", { position: [0, .043, 0], scale: [.167, .126, .159], children: [_jsx("sphereGeometry", { args: [1, 26, 17] }), _jsx("primitive", { attach: "material", object: materials.knitBlue })] }), _jsxs("mesh", { position: [0, .025, 0], "rotation-x": Math.PI / 2, children: [_jsx("torusGeometry", { args: [.167, .022, 10, 40] }), _jsx("meshStandardMaterial", { color: "#334966", roughness: .82 })] }), _jsxs("mesh", { position: [0, .034, 0], "rotation-x": Math.PI / 2, children: [_jsx("torusGeometry", { args: [.157, .010, 8, 40] }), _jsx("meshStandardMaterial", { color: glove, roughness: .68 })] }), _jsxs("instancedMesh", { ref: knit, args: [undefined, undefined, hatRibs.length], children: [_jsx("capsuleGeometry", { args: [.0065, .027, 3, 5] }), _jsx("meshStandardMaterial", { roughness: .82 })] }), _jsxs("mesh", { position: [-.014, .169, -.018], scale: [.051, .045, .049], children: [_jsx("icosahedronGeometry", { args: [1, 2] }), _jsx("meshStandardMaterial", { color: "#d7e5ed", roughness: .85 })] }), _jsxs("instancedMesh", { ref: tufts, args: [undefined, undefined, pom.length], children: [_jsx("icosahedronGeometry", { args: [1, 0] }), _jsx("meshStandardMaterial", { roughness: .88 })] })] })] }), _jsxs("group", { ref: left, position: [-.133, .399, .013], children: [_jsx("mesh", { geometry: shape.branch, "scale-x": -1, children: _jsx("meshStandardMaterial", { color: "#744831", roughness: .69 }) }), _jsxs("mesh", { position: [-.028, -.150, .124], "rotation-x": -.48, children: [_jsx("capsuleGeometry", { args: [.049, .068, 8, 12] }), _jsx("primitive", { attach: "material", object: materials.cranberry })] }), _jsxs("mesh", { position: [.009, -.126, .165], scale: [.028, .051, .029], children: [_jsx("sphereGeometry", { args: [1, 16, 10] }), _jsx("primitive", { attach: "material", object: materials.cranberry })] })] }), _jsxs("group", { ref: right, position: [.124, .403, .020], children: [_jsx("mesh", { geometry: shape.branch, children: _jsx("meshStandardMaterial", { color: "#744831", roughness: .69 }) }), _jsxs("mesh", { position: [.057, -.181, .139], "rotation-x": -.66, children: [_jsx("capsuleGeometry", { args: [.049, .076, 8, 12] }), _jsx("primitive", { attach: "material", object: materials.cranberry })] }), _jsxs("mesh", { position: [.033, -.175, .183], scale: [.031, .045, .024], children: [_jsx("sphereGeometry", { args: [1, 16, 10] }), _jsx("primitive", { attach: "material", object: materials.cranberry })] }), _jsx("mesh", { ref: held, geometry: shape.ball, position: [.052, -.207, .207], scale: .067, material: materials.snowpack })] })] }), _jsx("mesh", { ref: flying, geometry: shape.ball, scale: .0004, material: materials.snowpack }), _jsxs("instancedMesh", { ref: chips, args: [undefined, undefined, snowflakes.length], visible: false, frustumCulled: false, children: [_jsx("icosahedronGeometry", { args: [1, 0] }), _jsx("meshStandardMaterial", { color: pale, emissive: '#97b9dd', emissiveIntensity: .18, roughness: .65 })] })] });
}
function THREEwrap(a) { return Math.atan2(Math.sin(a), Math.abs(Math.cos(a)) + .36) * .88; }
