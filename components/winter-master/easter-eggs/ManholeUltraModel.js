import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, ShaderMaterial, Vector3 } from 'three';
import { Bead, Box, CameoBatch, Rod, Zip, poseRod, settle, useWardrobe } from './CameoHumanoid';
const shades = {
    parkaCoat: '#114d68', sleeveCoat: '#126a80', darkCloth: '#102338', warmCloth: '#de7b2f', boneCloth: '#ebdfbe',
    seamCloth: '#317f94', hatKnit: '#e19445', hatRib: '#bd552e', beard: '#713e2e', skin: '#db9b74',
    warmSkin: '#b96446', lip: '#954e3b', mouth: '#331c23', iris: '#253562', white: '#f6ddbe', crestGold: '#e9ae43',
};
function loft(rows, form, sides = 36) {
    const p = [], idx = [];
    for (const [r, y, depth, z] of rows)
        for (let i = 0; i < sides; i++) {
            const a = i / sides * Math.PI * 2, k = form(r, a, y);
            p.push(k * Math.sin(a), y, k * Math.cos(a) * depth + z);
        }
    for (let q = 0; q < rows.length - 1; q++)
        for (let i = 0; i < sides; i++) {
            const a = q * sides + i, b = q * sides + (i + 1) % sides;
            idx.push(a, b, a + sides, b, b + sides, a + sides);
        }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}
const knitV = `
uniform float clock,drive;
varying vec2 vUV;varying vec3 vSurface;
void main(){
 vUV=uv;vec3 p=position;
 float u=vUV.x,y=vUV.y-.5;
 float slack=4.*u*(1.-u), flutter=sin(clock*6.7-u*14.4)+.41*sin(clock*11.3-u*23.);
 p.y-=slack*(.096-.049*drive);
 p.y+=slack*flutter*(.012+.023*drive);
 p.z+=slack*(.036+.035*flutter+.14*y*cos(clock*5.2-u*10.));
 vec4 vp=modelViewMatrix*vec4(p,1.);vSurface=vp.xyz;gl_Position=projectionMatrix*vp;
}
`;
const knitF = `
varying vec2 vUV;varying vec3 vSurface;
void main(){
 float u=vUV.x,y=vUV.y;float hx=abs(u-.5), hy=abs(y-.5);
 vec3 a=vec3(.034,.32,.49),b=vec3(.73,.25,.053),c=vec3(.91,.70,.38);
 float bands=1.-smoothstep(.057,.069,abs(hy-.318));
 float edge=1.-smoothstep(.008,.015,abs(hy-.458));
 float ends=smoothstep(.413,.436,hx);
 float wool=sin(u*342.+sin(y*177.)*.35)*sin(y*286.), seam=.58+.42*cos(u*340.);
 vec3 col=mix(a,b,clamp(bands+ends,0.,1.));col=mix(col,c,edge*seam);
 float ball=1.-smoothstep(.159,.174,length(vec2((u-.5)*2.65,(y-.5))));
 vec2 q=vec2((u-.5)*21.,(y-.5)*7.);
 float mark=(1.-smoothstep(.43,.56,abs(q.x)+abs(q.y)))*ball;
 col=mix(col,c,ball);col=mix(col,a,mark);
 if(hx>.467&&fract(y*15.)<.30)discard;
 vec3 n=normalize(cross(dFdx(vSurface),dFdy(vSurface)));float lam=.52+.48*abs(dot(n,normalize(vec3(-.25,.42,.87))));
 gl_FragColor=vec4(col*(lam+wool*.10),1.);
 #include <colorspace_fragment>
}
`;
const X = new Vector3(1, 0, 0);
const ramp = (a, b, t) => settle((t - a) / (b - a));
export function ManholeUltraModel({ state }) {
    const refs = useRef(null), turn = useRef(null), mouth = useRef(null), scarf = useRef(null);
    const arms = useRef({ hands: [], eyelids: [], eyebrows: [] });
    const lu = useRef(null), lf = useRef(null), ru = useRef(null), rf = useRef(null);
    const palette = useWardrobe(shades);
    const model = useMemo(() => {
        const g = loft([[.129, .0, .68, .01], [.215, .06, .73, .01], [.252, .15, .78, .00], [.277, .29, .68, .00], [.290, .40, .65, -.01], [.248, .52, .67, -.025], [.174, .58, .67, -.01], [.115, .592, .71, 0]], (r, a, y) => r * (1 + .022 * Math.sin(a * 7. + y * 49.) + .036 * Math.cos(a * 4. - y * 17.)));
        const head = loft([[.008, .002, .82, .035], [.083, .026, .89, .036], [.127, .060, .95, .021], [.151, .110, .92, .014], [.158, .154, .88, .014], [.151, .202, .93, 0], [.130, .241, .88, -.003], [.094, .262, .84, -.007], [.011, .276, .80, -.006]], (r, a, y) => r * (1 + .056 * Math.cos(a * 4.) + .089 * Math.pow(Math.max(Math.cos(a * 3.), 0), 3) * Math.exp(-((y - .135) ** 2) / .005)));
        const cap = loft([[.146, .001, .922, -.011], [.171, .022, .94, -.01], [.172, .057, .96, -.01], [.159, .10, .95, -.006], [.131, .144, .99, -.007], [.095, .177, 1, -.005], [.009, .193, 1, -.009]], (r, a, y) => r * (1 + .034 * Math.sin(a * 17.) + .031 * Math.cos(a * 3. + y * 19.)));
        const mat = new ShaderMaterial({ name: 'Manhole Ultra / wool scarf', vertexShader: knitV, fragmentShader: knitF, side: DoubleSide, toneMapped: false, uniforms: { clock: { value: 0 }, drive: { value: 0 } } });
        return { g, head, cap, mat, vec: Array.from({ length: 7 }, () => new Vector3()) };
    }, []);
    useEffect(() => () => { model.g.dispose(); model.head.dispose(); model.cap.dispose(); model.mat.dispose(); }, [model]);
    useFrame(() => {
        const f = state.current, t = f.elapsed, base = f.time, active = f.phase === 'active', calm = f.reduced ? .27 : 1;
        const lift = active ? ramp(1.02, 1.43, t) * (1 - ramp(3.82, 4.16, t)) : 0;
        if (!refs.current)
            return;
        refs.current.visible = lift > .006;
        if (lift < .006)
            return;
        const energy = 1 - ramp(3.39, 3.83, t);
        const chant = Math.pow(.5 + .5 * Math.cos((t - 1.28) * Math.PI * 4), 3) * energy;
        const gulp = ramp(3.34, 3.49, t) * (1 - ramp(3.60, 3.81, t));
        const bounce = .035 + chant * .092 * calm;
        refs.current.scale.setScalar(.32 + .68 * lift);
        refs.current.position.set(.03 * Math.sin(t * 7.1) * calm, .014 + lift * (.126 + bounce), -.035 * lift);
        refs.current.rotation.set(-.53 - ramp(1.07, 1.35, t) * .15 + chant * .10 * calm, .18 * Math.sin(t * 3.1) * calm, chant * .092 * calm - .16 * gulp);
        if (turn.current) {
            const tilt = .17 * Math.sin(t * 5.4) * calm;
            turn.current.rotation.set(-.22 - .19 * chant + gulp * .27, tilt, .074 * Math.sin(t * 5.3) * calm - .28 * gulp);
        }
        if (mouth.current) {
            const opening = .60 + chant * 1.03 + gulp * .53;
            mouth.current.scale.set(1 + .12 * chant, opening, 1);
            mouth.current.position.y = .075 * (1 - opening) - .013 * chant;
        }
        const blink = ramp(.90, .952, t % 1.17) * (1 - ramp(.982, 1.042, t % 1.17));
        for (let i = 0; i < 2; i++) {
            const eye = arms.current.eyelids[i], brow = arms.current.eyebrows[i], side = i * 2 - 1;
            if (eye)
                eye.scale.y = 1 - .87 * blink - .11 * chant;
            if (brow) {
                brow.rotation.z = side * (.21 + .32 * chant - .48 * gulp);
                brow.position.y = .190 + side * .012 + .011 * gulp;
            }
        }
        const [a, b, c, d, e, g, q] = model.vec;
        const raise = ramp(1.17, 1.60, t) * (1 - ramp(3.49, 3.80, t));
        const yank = Math.sin(t * 7.2) * .054 * calm * raise;
        a.set(-.245, .445, .012);
        b.set(.245, .445, .012);
        c.set(-.344, .39 + raise * .237, .116);
        d.set(.331, .376 + raise * .188, .15);
        e.set(-.365 - .108 * raise, .32 + .44 * raise + chant * .065 + yank, .233 - .033 * raise);
        g.set(.361 + .12 * raise, .33 + .406 * raise + chant * .039 - yank, .236 - .021 * raise);
        poseRod(lu.current, a, c);
        poseRod(lf.current, c, e);
        poseRod(ru.current, b, d);
        poseRod(rf.current, d, g);
        for (const [i, v] of [e, g].entries()) {
            const palm = arms.current.hands[i];
            if (palm) {
                palm.position.copy(v);
                palm.rotation.z = (i * 2 - 1) * (-.35 - .34 * raise);
            }
        }
        model.mat.uniforms.clock.value = f.reduced ? base * .27 : base;
        model.mat.uniforms.drive.value = (chant * .46 + raise * .48) * calm;
        if (scarf.current) {
            q.subVectors(g, e);
            scarf.current.position.copy(e).addScaledVector(q, .50);
            scarf.current.position.z += .023;
            scarf.current.scale.x = q.length() * .99;
            scarf.current.quaternion.setFromUnitVectors(X, q.normalize());
            scarf.current.rotateX(-.60 - raise * .28);
        }
    });
    return _jsxs("group", { name: "Ultra / lead supporter bust", ref: refs, visible: false, children: [_jsx("mesh", { position: [0, .041, 0], geometry: model.g, material: palette.parkaCoat }), _jsxs(CameoBatch, { children: [_jsx(Bead, { p: [0, .545, -.034], s: [.202, .113, .155], m: palette.darkCloth }), _jsx(Bead, { p: [0, .577, .005], s: [.141, .053, .128], m: palette.warmCloth }), [.119, .213, .305, .389].map((y, i) => _jsx("group", { position: [0, y, 0], children: [-1, 1].map(s => _jsx(Bead, { p: [s * .125, 0, .146], s: [.113, .023 + i * .002, .050], rotate: [0, -s * .55, s * .13], m: i % 3 === 0 ? palette.seamCloth : palette.parkaCoat }, s)) }, y)), _jsx(Zip, { h: .419, d: .200, m: palette.crestGold }), _jsx(Bead, { p: [.143, .399, .169], s: [.057, .068, .017], m: palette.darkCloth, rotate: [0, .38, 0] }), _jsx(Bead, { p: [.145, .403, .183], s: [.029, .036, .014], m: palette.crestGold, rotate: [0, .38, 0] }), _jsx(Box, { p: [-.141, .253, .171], s: [.095, .021, .017], r: [0, -.32, -.37], m: palette.darkCloth })] }), _jsxs("group", { ref: turn, position: [0, .593, .017], children: [_jsx("mesh", { geometry: model.head, material: palette.skin }), _jsx("mesh", { geometry: model.cap, material: palette.hatKnit, position: [0, .226, -.025], rotation: [-.055, 0, -.125] }), _jsxs(CameoBatch, { children: [_jsx(Bead, { p: [.003, .055, .056], s: [.104, .053, .099], m: palette.beard }), _jsx(Bead, { p: [0, .227, -.02], s: [.170, .036, .155], rotate: [.1, 0, -.126], m: palette.darkCloth }), _jsx(Bead, { p: [0, .231, -.015], s: [.170, .017, .155], rotate: [.1, 0, -.126], m: palette.hatRib }), _jsx(Bead, { p: [.015, .405, -.048], s: [.064, .047, .058], m: palette.warmCloth }), _jsx(Bead, { p: [.019, .289, .125], s: [.037, .044, .010], m: palette.boneCloth }), [-1, 1].map(s => _jsxs("group", { children: [_jsx(Bead, { p: [s * .147, .133, .026], s: [.032, .044, .026], m: palette.warmSkin }), _jsx(Bead, { p: [s * .140, .137, .040], s: [.025, .032, .018], m: palette.skin }), _jsx(Bead, { p: [s * .091, .110, .138], s: [.044, .030, .021], m: palette.warmSkin }), _jsx(Box, { p: [s * .094, .118, .156], s: [.049, .011, .008], r: [0, s * .38, s * .42], m: palette.parkaCoat }), _jsx(Box, { p: [s * .099, .102, .151], s: [.040, .006, .007], r: [0, s * .38, s * .42], m: palette.boneCloth }), _jsx(Bead, { p: [s * .047, .100, .161], s: [.042, .016, .018], rotate: [0, s * .2, s * -.17], m: palette.beard })] }, s)), _jsx(Bead, { p: [.004, .138, .169], s: [.034, .030, .043], rotate: [-.12, .15, 0], m: palette.skin }), _jsx(Bead, { p: [.012, .121, .189], s: [.025, .016, .025], m: palette.warmSkin })] }), [-1, 1].map((s, i) => _jsxs("group", { children: [_jsx("group", { ref: n => { arms.current.eyelids[i] = n; }, position: [s * .060, .163, .149], children: _jsxs(CameoBatch, { children: [_jsx(Bead, { s: [.037, .026, .016], m: palette.white }), _jsx(Bead, { p: [-s * .008, .002, .014], s: [.014, .016, .008], m: palette.iris }), _jsx(Bead, { p: [-s * .010, .008, .020], s: [.006, .006, .004], m: palette.white })] }) }), _jsx("group", { ref: n => { arms.current.eyebrows[i] = n; }, position: [s * .058, .193, .150], children: _jsx(Bead, { s: [.049, .013, .013], m: palette.beard }) })] }, s)), _jsx("group", { ref: mouth, children: _jsxs(CameoBatch, { children: [_jsx(Bead, { p: [.004, .073, .162], s: [.061, .024, .021], m: palette.mouth }), _jsx(Bead, { p: [.006, .085, .179], s: [.044, .009, .009], m: palette.white }), _jsx(Bead, { p: [.010, .061, .176], s: [.028, .008, .007], m: palette.lip })] }) })] }), _jsx(Rod, { rod: lu, m: palette.parkaCoat, r0: .079, r1: .115 }), _jsx(Rod, { rod: lf, m: palette.sleeveCoat, r0: .055, r1: .086 }), _jsx(Rod, { rod: ru, m: palette.parkaCoat, r0: .079, r1: .115 }), _jsx(Rod, { rod: rf, m: palette.sleeveCoat, r0: .055, r1: .086 }), [-1, 1].map((s, i) => _jsx("group", { ref: o => { arms.current.hands[i] = o; }, children: _jsxs(CameoBatch, { children: [_jsx(Bead, { p: [0, -.053, 0], s: [.054, .031, .048], m: palette.boneCloth }), _jsx(Bead, { s: [.064, .065, .054], m: palette.darkCloth }), _jsx(Bead, { p: [-s * .044, .008, .028], s: [.029, .031, .026], m: palette.sleeveCoat }), [0, 1, 2].map(j => _jsx(Bead, { p: [s * (.011 + j * .015), .013, .044], s: [.007, .036, .009], m: palette.sleeveCoat }, j))] }) }, s)), _jsx("mesh", { material: model.mat, ref: scarf, frustumCulled: false, raycast: () => null, children: _jsx("planeGeometry", { args: [1, .172, 34, 8] }) })] });
}
