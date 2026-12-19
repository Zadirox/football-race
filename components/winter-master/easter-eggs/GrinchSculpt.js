'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { useFrame } from '@react-three/fiber';
const pi = Math.PI;
const bound = (a) => Math.max(0, Math.min(1, a));
const sm = (a, b, x) => { const u = bound((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const shed = (x, y, a, b, s, t) => Math.exp(-(((x - a) / s) ** 2 + ((y - b) / t) ** 2));
const profile = [[-.193, .007, .012, .055], [-.17, .071, .071, .047], [-.141, .106, .102, .039], [-.104, .135, .113, .029], [-.060, .166, .126, .015], [-.018, .163, .119, .006], [.029, .146, .119, -.006], [.079, .145, .116, -.005], [.138, .118, .098, -.011], [.178, .072, .062, -.023], [.190, .004, .008, -.022]];
function smoothProfile(y, k) {
    let i = 0;
    while (i < profile.length - 2 && profile[i + 1][0] < y)
        i++;
    const a = profile[Math.max(0, i - 1)], b = profile[i], c = profile[i + 1], d = profile[Math.min(profile.length - 1, i + 2)];
    const len = c[0] - b[0], t = (y - b[0]) / len;
    const m0 = (c[k] - a[k]) / (c[0] - a[0]) * len, m1 = (d[k] - b[k]) / (d[0] - b[0]) * len;
    return (2 * t * t * t - 3 * t * t + 1) * b[k] + (t * t * t - 2 * t * t + t) * m0 + (-2 * t * t * t + 3 * t * t) * c[k] + (t * t * t - t * t) * m1;
}
function facialZ(x, y, w) {
    const ax = Math.abs(x);
    const p = smoothProfile(y, 3) + w * smoothProfile(y, 2);
    const mask = sm(.13, .75, w);
    return p + mask * (.029 * shed(ax, y, .104, -.041, .039, .037) + .043 * shed(ax, y, .030, -.038, .052, .045) + .028 * shed(ax, y, .014, .026, .032, .066)
        - .037 * shed(ax, y, .072, .038, .045, .028)
        + .013 * shed(ax, y, .087, .074, .056, .014)
        - .018 * shed(ax, y, .05, -.094, .10, .018)
        + .016 * shed(ax, y, .040, -.123, .067, .018)
        - .012 * sm(.018, .064, ax) * shed(ax, y, .13, -.09, .048, .027));
}
function headGeometry() {
    const verts = [], morph = [], blink = [], faces = [], colors = [];
    const ns = 96, nr = 72, shade = new Color('#4e6321'), light = new Color('#aeac51'), c = new Color();
    for (let j = 0; j <= nr; j++) {
        const y = profile[0][0] + j / nr * (profile.at(-1)[0] - profile[0][0]);
        for (let i = 0; i <= ns; i++) {
            const a = i / ns * 2 * pi, w = Math.cos(a), x = Math.sin(a) * smoothProfile(y, 1), ax = Math.abs(x), z = facialZ(x, y, w);
            const f = sm(.23, .73, w), mouth = shed(ax, y, .124, -.07, .034, .046) * f;
            const brow = shed(ax, y, .089, .073, .06, .02) * f;
            const age = .06 * Math.sin(x * 118 + y * 81) * Math.sin(y * 157 - z * 98);
            const eyeShadow = shed(ax, y, .073, .036, .048, .030) * f;
            const high = shed(ax, y, .102, -.043, .056, .069) * f;
            const lines = (Math.sin(y * 275 + x * 17) * .055) * brow;
            c.copy(shade).lerp(light, bound(.21 + high * .63 - eyeShadow * .32 + age + lines + .08 * w + .075 * Math.sin(y * 43 + a * 5)));
            colors.push(c.r, c.g, c.b);
            verts.push(x, y, z);
            morph.push(Math.sign(x) * .012 * mouth, .027 * mouth + .014 * brow * (x < 0 ? 1 : 0), .017 * mouth + .008 * brow);
            blink.push(0, .006 * brow, -.011 * brow);
            if (i < ns && j < nr) {
                const q = j * (ns + 1) + i;
                faces.push(q, q + 1, q + ns + 1, q + 1, q + ns + 2, q + ns + 1);
            }
        }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geo.morphAttributes.position = [new Float32BufferAttribute(morph, 3), new Float32BufferAttribute(blink, 3)];
    geo.morphTargetsRelative = true;
    geo.setIndex(faces);
    geo.computeVertexNormals();
    return geo;
}
function surface(kind, color) {
    const m = new MeshStandardMaterial({ color: color ?? '#fff', vertexColors: !color, roughness: .92, side: kind === 'fur' ? DoubleSide : undefined });
    m.customProgramCacheKey = () => kind;
    m.onBeforeCompile = s => {
        const n = kind === 'cloth' ? 310 : kind === 'fur' ? 620 : 420;
        s.vertexShader = 'varying vec3 grinchSurface;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngrinchSurface=position;');
        s.fragmentShader = 'varying vec3 grinchSurface;\n' + s.fragmentShader.replace('#include <color_fragment>', `
  #include <color_fragment>
  vec3 fp=grinchSurface*vec3(${n}.,${Math.round(n * .72)}.,${Math.round(n * .79)}.);
  vec3 fw=fwidth(fp);float af=1.-smoothstep(.72,3.8,max(fw.x,max(fw.y,fw.z)));
  float bands=sin(fp.x*1.72+sin(fp.z)+sin(fp.y*.30))*.55+cos(fp.z*1.45+sin(fp.y*.29))*.45;
  float grain=sin(fp.z*.18+sin(fp.x*.22))*cos(fp.y*.21+sin(fp.x*.12));
  diffuseColor.rgb*=vec3(.89,.91,.98)*(1.+grain*.07+bands*.11*af);
  `);
    };
    return m;
}
export function GrinchFaceSculpt({ weights }) {
    const ref = useRef(null);
    const g = useMemo(headGeometry, []), m = useMemo(() => surface('skin'), []);
    useLayoutEffect(() => { ref.current?.updateMorphTargets(); }, [g]);
    useEffect(() => () => { g.dispose(); m.dispose(); }, [g, m]);
    useFrame(() => { const a = ref.current?.morphTargetInfluences; if (a) {
        a[0] = weights.current.grin;
        a[1] = weights.current.blink;
    } });
    return _jsx("mesh", { ref: ref, geometry: g, material: m });
}
function blade(a, b, w, n) {
    const vertices = [], indices = [], colors = [];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
    const wx = -dy / l, wy = dx / l;
    for (let j = 0; j <= 5; j++) {
        const t = j / 5, k = (.9 * Math.sin((.08 + .91 * t) * pi) + .08) * (1 - .66 * t), lift = Math.sin(t * pi) * w * .36;
        const x = a[0] + dx * t + wx * Math.sin(t * pi) * w * .29, y = a[1] + dy * t + wy * Math.sin(t * pi) * w * .29, z = a[2] + (b[2] - a[2]) * t;
        vertices.push(x + wx * w * k, y + wy * w * k, z - lift, x, y, z + lift, x - wx * w * k, y - wy * w * k, z - lift * .43);
        colors.push(n * .83, n * .83, n * .83, 1, 1, 1, n * .91, n * .91, n * .91);
        if (j < 5) {
            const r = j * 3;
            indices.push(r, r + 3, r + 1, r + 1, r + 3, r + 4, r + 1, r + 4, r + 2, r + 2, r + 4, r + 5);
        }
    }
    return { vertices, indices, colors };
}
function ribbons(spec) {
    const g = new BufferGeometry(), v = [], f = [], rgb = [];
    for (const s of spec) {
        const c = new Color(s.c), a = blade(s.p, s.l, s.w, .54), start = v.length / 3;
        v.push(...a.vertices);
        f.push(...a.indices.map(i => i + start));
        for (let i = 0; i < a.colors.length; i += 3)
            rgb.push(c.r * a.colors[i], c.g * a.colors[i + 1], c.b * a.colors[i + 2]);
    }
    g.setAttribute('position', new Float32BufferAttribute(v, 3));
    g.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    g.setIndex(f);
    g.computeVertexNormals();
    return g;
}
export function GrinchWisp({ kind, cy = 0, rx = 0, rz = 0 }) {
    const g = useMemo(() => {
        const spec = [];
        const rnd = (i) => Math.sin(i * 84.257 + 25) * .5 + .5;
        if (kind === 'cheek') {
            for (const side of [-1, 1])
                for (let i = 0; i < 78; i++) {
                    const t = i / 77, y = .061 - t * .208, x = side * (.139 + .019 * Math.sin(t * pi * 1.32)) + (rnd(i + 22) - .5) * .021;
                    const z = .037 + .043 * Math.sin(t * pi) + (rnd(i + 56) - .5) * .029;
                    const peak = .019 + rnd(i + 92) * .031;
                    spec.push({ p: [x, y, z], l: [x + side * peak, y - .009 - rnd(i + 32) * .037, z - .014 + rnd(i + 26) * .021], w: .004 + rnd(i + 38) * .008, c: ['#728132', '#a1a044', '#505e29', '#8e983e'][i % 4] });
                }
        }
        else if (kind === 'brow') {
            for (const side of [-1, 1])
                for (let i = 0; i < 28; i++) {
                    const t = i / 27, x = side * (.036 + .095 * t), y = .052 + t * .041;
                    const z = .13 - .023 * t;
                    spec.push({ p: [x, y, z], l: [x + side * (.007 + .011 * rnd(i)), y + .012 + .014 * rnd(i + 12), z - .01], w: .0045, c: ['#4b601f', '#516323', '#778531'][i % 3] });
                }
        }
        else
            for (let i = 0; i < 168; i++) {
                const t = i / 168 * 2 * pi, row = (i % 5) / 4, a = [Math.cos(t), Math.sin(t)], start = .81 + row * .18;
                spec.push({ p: [a[0] * rx * start, cy + .014 + .024 * Math.sin(row * pi), a[1] * rz * start], l: [a[0] * (rx + .022 + .025 * rnd(i)), cy - .014 - .016 * rnd(i + 1), a[1] * (rz + .022 + .018 * rnd(i + 25))], w: .006 + .006 * rnd(i + 38), c: ['#e6d9bb', '#feefda', '#baa98b', '#cec1a8', '#fff5dc'][i % 5] });
            }
        return ribbons(spec);
    }, [kind, cy, rx, rz]);
    const m = useMemo(() => surface('fur'), []);
    useEffect(() => () => { g.dispose(); m.dispose(); }, [g, m]);
    return _jsx("mesh", { geometry: g, material: m });
}
function tailoredGeometry(hat) {
    const vs = [], ns = [], fs = [];
    const ring = 64, rows = 40;
    const a = new Color(hat ? '#6c1326' : '#6e1221'), b = new Color(hat ? '#b32c37' : '#a42330'), c = new Color();
    for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        for (let i = 0; i <= ring; i++) {
            const k = i / ring * 2 * pi, cos = Math.cos(k), sin = Math.sin(k);
            const folds = (Math.cos(k * 6 + t * 7) * .006 + Math.cos(k * 10 - t * 18) * .003) * Math.sin(t * pi);
            const bell = .168 + .063 * Math.sin((.08 + t * .83) * pi) - .102 * sm(.46, 1, t);
            const width = hat ? (.152 * (1 - t) ** .81 + .003) : bell + folds;
            const x = sin * width + (hat ? .187 * sm(0, 1, t) : 0), y = hat ? .114 + .265 * t - .17 * t ** 3 : .088 + .34 * t;
            const z = cos * (width * (hat ? .81 : .61)) + (hat ? -.017 - .024 * t : -.007 - .036 * t);
            vs.push(x, y, z);
            const streak = .53 + .19 * Math.sin(t * 21 + k * 3) + .09 * Math.sin(t * 44 - k * 7) + .15 * cos;
            c.copy(a).lerp(b, bound(streak));
            ns.push(c.r, c.g, c.b);
            if (i < ring && j < rows) {
                const q = j * (ring + 1) + i;
                fs.push(q, q + 1, q + ring + 1, q + 1, q + ring + 2, q + ring + 1);
            }
        }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(vs, 3));
    g.setAttribute('color', new Float32BufferAttribute(ns, 3));
    g.setIndex(fs);
    g.computeVertexNormals();
    return g;
}
export function GrinchTailor({ hat = false }) {
    const g = useMemo(() => tailoredGeometry(hat), [hat]), m = useMemo(() => surface('cloth'), []);
    useEffect(() => () => { g.dispose(); m.dispose(); }, [g, m]);
    return _jsx("mesh", { geometry: g, material: m });
}
