'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, MathUtils, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GrinchFaceSculpt, GrinchWisp, GrinchTailor } from './GrinchSculpt';
import { GrinchTree } from './GrinchTree';
import { GrinchRitual, grinchTimes, grinchCoda } from './GrinchRitual';
const { clamp, lerp } = MathUtils;
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mat = (color, roughness = .92, emissive = '#000000', emissiveIntensity = 0) => new MeshStandardMaterial({ color, roughness, emissive, emissiveIntensity });
const colors = { green: mat('#789435'), light: mat('#a3b554'), dark: mat('#3c5926'), shadow: mat('#35402a'), fur: mat('#657e32'), nose: mat('#637d37', .63), eye: mat('#f3c64b', .36, '#a5791d', .25), pupil: mat('#26120b', .22), wink: mat('#faf0a2', .22, '#ac8c2c', .4), red: mat('#a82327'), velvet: mat('#631318'), hem: mat('#f2e7cd'), hemShadow: mat('#c5b9a2'), belt: mat('#25252b'), gold: mat('#c49343', .65), mouth: mat('#241d17'), tongue: mat('#ab6f6a'), teeth: mat('#e2d5a3'), snow: mat('#dceafa'), ice: mat('#9cb7d8'), peak: mat('#f0f3ff'), branch: mat('#4b382d') };
const sph = new SphereGeometry(1, 18, 12);
function Shape({ p, s, m, r = [0, 0, 0] }) { return _jsx("mesh", { position: p, scale: s, rotation: r, geometry: sph, material: m }); }
const white = (x) => x % 4 === 0 ? colors.hemShadow : colors.hem;
const tufts = [colors.green, colors.dark, colors.fur, colors.light, colors.fur];
function Collar({ y, rx, rz, count = 18 }) {
    return Array.from({ length: count }, (_, i) => { const a = i / count * Math.PI * 2; return _jsx(Shape, { p: [rx * Math.cos(a), y + .008 * Math.sin(i * 2.7), rz * Math.sin(a)], s: [.048, .043 + .007 * Math.sin(i), .047], m: white(i) }, i); });
}
function Hand({ side, arm }) {
    return _jsxs("group", { ref: arm, position: [side * .19, .39, 0], children: [_jsx(Shape, { p: [side * .014, -.092, .005], s: [.078, .14, .077], r: [0, 0, side * .18], m: colors.red }), _jsx("group", { position: [side * .043, -.195, .012], children: _jsx(Collar, { y: 0, rx: .057, rz: .055, count: 10 }) }), _jsx(Shape, { p: [side * .046, -.25, .017], s: [.066, .064, .043], m: colors.green }), Array.from({ length: 4 }, (_, i) => _jsx(Shape, { p: [side * (.004 + i * .029), -.308 + .007 * Math.abs(i - 1), .027], s: [.016, .053 - .004 * i, .019], r: [.18, 0, (i - 1.6) * .18 * side], m: tufts[(i + 2) % 5] }, i)), _jsx(Shape, { p: [-side * .009, -.252, .049], s: [.022, .049, .025], r: [0, 0, -side * .54], m: colors.light })] });
}
function GrinchPowder({ powder }) {
    return _jsxs("points", { ref: powder, frustumCulled: false, visible: false, position: [.35, .04, .47], children: [_jsx("bufferGeometry", { children: _jsx("bufferAttribute", { attach: "attributes-position", args: [POWDER, 3] }) }), _jsx("shaderMaterial", { transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { age: { value: -1 } }, vertexShader: `uniform float age;
    varying float alpha;
    void main(){
     float t=clamp(age/max(.23,position.y),0.,1.);
     float dist=(1.-pow(1.-t,2.4))*(.2+.49*position.z);
     vec3 p=vec3(cos(position.x)*dist,4.*t*(1.-t)*(.055+position.z*.24),sin(position.x)*dist*.69);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     gl_PointSize=(1.3+position.z*2.7)*(1.-.55*t);
     alpha=smoothstep(0.,.11,t)*(1.-smoothstep(.44,1.,t));
    }`, fragmentShader: `varying float alpha;void main(){float a=1.-smoothstep(.05,.46,length(gl_PointCoord-.5));gl_FragColor=vec4(.76,.87,1.,a*alpha*.66);}` })] });
}
const POWDER = new Float32Array(Array.from({ length: 42 }, (_, i) => [i * 2.39996323, .35 + .64 * (.5 + .5 * Math.sin(i * 3.13)), .5 + .5 * Math.sin(i * 1.21)]).flat());
export function Grinch({ state }) {
    const root = useRef(null);
    const actor = useRef(null), face = useRef(null), left = useRef(null), right = useRef(null);
    const shadow = useRef(null);
    const powder = useRef(null);
    const weights = useRef({ grin: 0, blink: 0 });
    const eyebrows = useRef([]), pupils = useRef([]);
    const jaw = useRef(null), eyes = useRef(null), mouth = useRef(null);
    // Batch the sculpted parts into one draw per moving rig joint, plus an eye highlight pass.
    useLayoutEffect(() => {
        if (!root.current)
            return;
        const scene = root.current;
        const rigs = new Set([scene, actor.current, face.current, left.current, right.current, jaw.current, eyes.current, mouth.current, ...eyebrows.current, ...pupils.current]);
        const bins = new Map();
        const originals = [];
        scene.updateWorldMatrix(true, true);
        scene.traverse(obj => {
            if (!(obj instanceof Mesh) || obj.geometry !== sph)
                return;
            let anchor = obj.parent;
            while (anchor && !rigs.has(anchor))
                anchor = anchor.parent;
            if (!anchor)
                return;
            const dest = anchor;
            const cols = bins.get(dest) ?? new Map();
            bins.set(dest, cols);
            const paint = obj.material;
            const shiny = paint === colors.eye || paint === colors.wink;
            const geo = sph.clone().applyMatrix4(new Matrix4().copy(dest.matrixWorld).invert().multiply(obj.matrixWorld));
            const vc = new Float32Array(geo.attributes.position.count * 3);
            const texture = new Float32Array(geo.attributes.position.count);
            texture.fill([colors.fur, colors.green, colors.dark, colors.hem, colors.hemShadow, colors.light].includes(paint) ? 1 : [colors.ice, colors.snow, colors.peak].includes(paint) ? .55 : [colors.red, colors.velvet].includes(paint) ? .35 : 0);
            geo.setAttribute('surfaceFiber', new BufferAttribute(texture, 1));
            for (let p = 0; p < vc.length; p += 3) {
                vc[p] = paint.color.r;
                vc[p + 1] = paint.color.g;
                vc[p + 2] = paint.color.b;
            }
            geo.setAttribute('color', new BufferAttribute(vc, 3));
            const arr = cols.get(shiny) ?? [];
            arr.push(geo);
            cols.set(shiny, arr);
            obj.visible = false;
            originals.push(obj);
        });
        const paints = [new MeshStandardMaterial({ vertexColors: true, roughness: .89 }), new MeshStandardMaterial({ vertexColors: true, roughness: .39, emissive: '#98782f', emissiveIntensity: .23 })];
        paints[0].onBeforeCompile = shader => {
            shader.vertexShader = 'attribute float surfaceFiber; varying float fiber; varying vec3 localFiberPos;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfiber=surfaceFiber;localFiberPos=position;');
            shader.fragmentShader = 'varying float fiber; varying vec3 localFiberPos;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec3 fibPos=localFiberPos*vec3(720.,235.,650.);
    vec3 dw=max(abs(dFdx(fibPos)),abs(dFdy(fibPos)));
    float aa=1.-smoothstep(.5,4.,max(dw.x,max(dw.y,dw.z)));
    float stalk=sin(fibPos.x+sin(fibPos.y*.22)+sin(fibPos.z*.53)) * cos(fibPos.z*.83+sin(fibPos.y*.21));
    float clump=sin(fibPos.x*.064+sin(fibPos.y*.11)) * cos(fibPos.z*.08+fibPos.y*.048);
    diffuseColor.rgb*=vec3(.88,.90,.97)*(1.+fiber*(stalk*.115*aa+clump*.065));
   `);
        };
        const baked = [];
        for (const [anchor, cols] of bins)
            for (const [shiny, geos] of cols) {
                const merged = mergeGeometries(geos, false);
                geos.forEach(g => g.dispose());
                if (!merged)
                    continue;
                const mesh = new Mesh(merged, paints[Number(shiny)]);
                anchor.add(mesh);
                baked.push(mesh);
            }
        return () => {
            for (const mesh of baked) {
                mesh.removeFromParent();
                mesh.geometry.dispose();
            }
            for (const paint of paints)
                paint.dispose();
            for (const obj of originals)
                obj.visible = true;
        };
    }, []);
    useFrame((_, dt) => {
        const g = actor.current, h = face.current, l = left.current, r = right.current, j = jaw.current, e = eyes.current, q = mouth.current;
        if (!g || !h || !l || !r || !j || !e || !q)
            return;
        const { phase, elapsed: t, time, reduced, aimX, aimZ } = state.current;
        const hovering = phase === 'hover', active = phase === 'active';
        const k = grinchTimes(state.current);
        const { ringAt: ring, pickupAt: pickup, voiceAt: voice, reactionAt: reaction, duration: end } = k;
        const { put, stored } = grinchCoda(k);
        const wind = active ? smooth(.03, .24, t) * (1 - smooth(.36, .58, t)) : 0;
        const rise = active ? smooth(.34, .75, t) * (1 - smooth(Math.max(reaction + .39, end - 1.16), end - .17, t)) : 0;
        const chuckle = active ? smooth(.57, .87, t) * (1 - smooth(1.13, Math.min(1.57, ring - .08), t)) : 0;
        const sly = active ? smooth(.54, .91, t) * (1 - smooth(ring - .02, ring + .26, t)) : hovering ? .74 : 0;
        const alarm = active ? smooth(ring - .02, ring + .12, t) * (1 - smooth(pickup + .10, voice + .36, t)) : 0;
        const listening = active ? smooth(pickup - .10, voice + .11, t) * (1 - smooth(reaction - .23, reaction + .06, t)) : 0;
        // The candidate's entrance is a triumph. Only the phone reply breaks the smile.
        const startled = active ? smooth(voice + .43, voice + .72, t) * (1 - smooth(reaction + .17, reaction + .73, t)) : 0;
        const stare = active ? smooth(voice + .55, reaction + .11, t) * (1 - smooth(reaction + .22, reaction + .78, t)) : 0;
        const stunned = Math.max(startled, stare * .22);
        // The card now reads across 5 distinct beats: no six-second wide-mouth freeze.
        let reading = 0;
        if (active && !reduced)
            for (const at of k.statAt)
                reading = Math.max(reading, smooth(at + .02, at + .28, t) * (1 - smooth(at + .32, at + .78, t)));
        const casting = active && !reduced ? smooth(1.34, k.warningsAt[0] + .37, t) * (1 - smooth(ring - .18, ring + .10, t)) : 0;
        const breath = casting * Math.sin(t * 2.35);
        const roll = active ? smooth(reaction - .04, reaction + .25, t) * (1 - smooth(reaction + .49, reaction + .79, t)) : 0;
        const despair = active ? smooth(reaction - .045, reaction + .34, t) * (1 - smooth(Math.max(reaction + .56, k.finalAt + .34), end - .62, t)) : 0;
        const pocket = active ? smooth(put - .05, (put + stored) / 2, t) * (1 - smooth(end - .53, end - .22, t)) : 0;
        const holding = active ? smooth(.40, .79, t) * (1 - smooth(put, stored, t)) : 0;
        const hop = chuckle * (reduced ? 0 : Math.pow(Math.sin(t * 13.8), 2));
        const bounce = Math.abs(dt) > 1 ? 1 : 1 - Math.exp(-Math.max(0, dt) * (reduced ? 18 : 13));
        // Idle is one held pose. No timer can reveal him. Cursor exit eases the same rig back.
        const open = active ? rise : hovering ? (reduced ? .64 : .76) : 0;
        const targetX = -.15 + .79 * open - .13 * wind;
        const targetZ = -.058 + .673 * open + .04 * wind;
        g.position.y = lerp(g.position.y, -.034 + .10 * open - .026 * hop + .037 * alarm - .029 * pocket + .008 * breath - .044 * despair, bounce);
        g.position.z = lerp(g.position.z, targetZ, bounce);
        g.position.x = lerp(g.position.x, targetX + (reduced ? 0 : chuckle * Math.sin(t * 8) * .026), bounce);
        g.rotation.x = lerp(g.rotation.x, -1.06 + wind * .21 + rise * .17 - .073 * hop, bounce);
        g.rotation.y = lerp(g.rotation.y, -.30 + .55 * open + .20 * listening - .19 * pocket, bounce);
        g.rotation.z = lerp(g.rotation.z, .15 - .41 * open - wind * .06 + .045 * hop + .027 * alarm - .03 * roll, bounce);
        g.scale.setScalar(lerp(g.scale.x, .81 + .12 * open, bounce));
        if (shadow.current) {
            shadow.current.position.x = g.position.x;
            shadow.current.position.z = g.position.z + .112;
            shadow.current.material.uniforms.amount.value = .43 * smooth(.28, .64, open);
        }
        const glance = hovering ? clamp(aimX, -1, 1) * .52 : 0;
        h.rotation.y = lerp(h.rotation.y, active ? -.18 * wind + .12 * rise - .38 * listening + .38 * roll + .24 * pocket + .071 * reading - .035 * casting + (reduced ? 0 : .10 * Math.sin(t * 5) * chuckle) : glance, bounce);
        h.rotation.x = lerp(h.rotation.x, hovering ? clamp(aimZ, -1, 1) * .19 : .11 * wind - .20 * rise + .072 * hop - .13 * alarm - .121 * stunned + .21 * roll + .083 * pocket + .051 * reading - .024 * breath + .22 * despair, bounce);
        h.rotation.z = lerp(h.rotation.z, active ? -.16 * rise + .24 * wind - .07 * hop + .11 * listening - .19 * roll + .07 * despair : 0, bounce);
        const laugh = chuckle * (reduced ? .48 : .45 + .55 * Math.pow(Math.sin(t * 13.8), 2));
        j.position.y = lerp(j.position.y, -.028 * laugh - .022 * stunned - .026 * alarm - .022 * despair, bounce);
        q.scale.x = lerp(q.scale.x, 1 + .12 * sly - .37 * alarm - .30 * stunned - .27 * roll, bounce);
        q.scale.y = lerp(q.scale.y, .68 + .74 * sly + 1.55 * laugh + 1.12 * alarm + 1.17 * stunned - .30 * roll + .67 * despair, bounce);
        const blinkWindow = (time + .31) % 3.27;
        const wink = active ? (smooth(ring - .30, ring - .22, t) - smooth(ring - .13, ring - .052, t)) : 0;
        const blinking = (active || hovering) && !reduced && blinkWindow < .12 ? 1 - Math.max(.045, Math.abs(blinkWindow - .06) / .06) : 0;
        e.scale.y = lerp(e.scale.y, (1 - .87 * blinking) * (1 - .24 * sly - .21 * wink + .26 * alarm + .25 * stunned - .18 * roll - .37 * despair), bounce);
        weights.current.grin = lerp(weights.current.grin, sly, bounce);
        weights.current.blink = Math.max(blinking, wink);
        eyebrows.current.forEach((g, i) => { if (g) {
            g.position.y = lerp(g.position.y, .026 * alarm + .021 * stunned + .015 * listening * (i === 0 ? 1 : -.50) - .010 * roll + .010 * reading * (i === 0 ? 1 : -.34), bounce);
            g.rotation.z = lerp(g.rotation.z, (i === 0 ? -1 : 1) * (.19 * alarm + .12 * stunned - .26 * roll), bounce);
        } });
        pupils.current.forEach(p => { if (p) {
            p.position.x = lerp(p.position.x, .019 * listening - .015 * roll + .011 * reading, bounce);
            p.position.y = lerp(p.position.y, .025 * roll + .007 * alarm + .006 * stunned, bounce);
        } });
        l.rotation.z = lerp(l.rotation.z, lerp(-.46 - .49 * rise + .70 * holding - .25 * wind - .12 * hop + .49 * pocket, -2.98, despair), bounce);
        r.rotation.z = lerp(r.rotation.z, lerp(.35 + .71 * rise + .20 * wind + .12 * hop + .51 * alarm + .78 * listening + .23 * stunned + .13 * casting + .05 * breath, 2.96, despair), bounce);
        l.rotation.x = lerp(l.rotation.x, lerp(.18 - .78 * holding - .30 * rise - .29 * alarm + .46 * pocket, .67, despair), bounce);
        r.rotation.x = lerp(r.rotation.x, lerp(.18 - .31 * rise - .24 * hop - .53 * listening - .36 * stunned, .64, despair), bounce);
        if (powder.current) {
            const u = powder.current.material.uniforms, age = t - .41;
            powder.current.visible = active && !reduced && age > 0 && age < 1;
            u.age.value = age;
        }
    });
    return _jsxs("group", { ref: root, children: [_jsx(GrinchTree, { state: state }), _jsxs("mesh", { ref: shadow, position: [0, -.013, .035], rotation: [-Math.PI / 2, 0, 0], renderOrder: -1, children: [_jsx("planeGeometry", { args: [.60, .31] }), _jsx("shaderMaterial", { transparent: true, depthWrite: false, uniforms: { amount: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float amount;void main(){float r=length((v-.5)*vec2(1.,1.));float a=(1.-smoothstep(.08,.5,r));gl_FragColor=vec4(.047,.054,.10,a*a*amount);}' })] }), _jsx(GrinchPowder, { powder: powder }), _jsxs("group", { ref: actor, position: [-.15, -.034, -.058], rotation: [-1.06, -.30, .15], scale: .81, children: [[-1, 1].map(side => _jsxs("group", { position: [side * .096, .014, -.008], rotation: [.22, 0, -side * .19], children: [_jsx(Shape, { p: [0, -.015, 0], s: [.065, .111, .075], m: colors.velvet }), _jsx(Shape, { p: [0, -.096, .036], s: [.066, .054, .096], m: colors.belt }), _jsx(Shape, { p: [0, -.123, .062], s: [.066, .021, .081], m: colors.shadow })] }, side)), _jsx(GrinchTailor, {}), _jsx(GrinchRitual, { state: state }), _jsx(Shape, { p: [0, .12, -.013], s: [.193, .064, .125], m: colors.velvet }), _jsx(GrinchWisp, { kind: "trim", cy: .091, rx: .179, rz: .109 }), _jsx(Shape, { p: [0, .181, .027], s: [.206, .054, .126], m: colors.belt }), _jsx(Shape, { p: [0, .189, .147], s: [.051, .045, .016], m: colors.gold }), _jsx(Shape, { p: [0, .189, .157], s: [.027, .023, .009], m: colors.belt }), _jsx(Shape, { p: [.007, .295, .116], s: [.012, .144, .012], m: colors.velvet }), [.242, .295, .347].map(y => _jsx(Shape, { p: [-.019, y, .129 + (y - .29) * -.16], s: [.012, .012, .007], m: colors.gold }, y)), _jsx(Collar, { y: .423, rx: .158, rz: .105 }), _jsx(GrinchWisp, { kind: "trim", cy: .423, rx: .158, rz: .105 }), _jsx(Hand, { side: -1, arm: v => { left.current = v; } }), _jsx(Hand, { side: 1, arm: v => { right.current = v; } }), _jsxs("group", { ref: face, position: [0, .613, .023], children: [_jsx(GrinchFaceSculpt, { weights: weights }), _jsx(GrinchWisp, { kind: "cheek" }), _jsx(GrinchWisp, { kind: "brow" }), _jsxs("group", { ref: mouth, position: [0, -.099, .149], scale: [1, .68, 1], children: [_jsx(Shape, { p: [0, .001, 0], s: [.108, .014, .025], m: colors.mouth }), _jsx(Shape, { p: [-.013, -.009, .020], s: [.052, .007, .007], m: colors.tongue }), [-1, 1].map(side => Array.from({ length: 8 }, (_, i) => _jsx(Shape, { p: [side * (.012 + i * .014), .001 + .032 * (i / 7) ** 1.8, .019 - .032 * (i / 7) ** 1.2], s: [.017, .0055 + .002 * i / 7, .009], r: [0, side * .33, side * (.05 + i * .073)], m: colors.mouth }, side * i + side * .1))), Array.from({ length: 10 }, (_, i) => _jsx(Shape, { p: [(i - 4.5) * .015, .007 + .0025 * Math.abs(i - 4.5), .022 - .002 * Math.abs(i - 4.5)], s: [.0083, .0045, .0068], r: [0, 0, (i - 4.5) * .065], m: colors.teeth }, i))] }), _jsx("group", { ref: jaw, children: _jsx(Shape, { p: [0, -.123, .133], s: [.092, .018, .024], m: colors.green }) }), _jsx(Shape, { p: [0, .019, .106], s: [.036, .058, .057], m: colors.light }), _jsx(Shape, { p: [0, -.012, .161], s: [.032, .024, .038], m: colors.nose }), _jsx(Shape, { p: [-.012, -.018, .187], s: [.009, .005, .006], m: colors.dark }), _jsx(Shape, { p: [.013, -.018, .187], s: [.009, .005, .006], m: colors.dark }), _jsx("group", { ref: eyes, position: [0, .037, .113], children: [-1, 1].map((side, i) => _jsxs("group", { position: [side * .072, 0, 0], rotation: [0, side * .31, side * .28], children: [_jsx(Shape, { p: [0, 0, 0], s: [.057, .042, .027], m: colors.shadow }), _jsx(Shape, { p: [0, -.003, .018], s: [.043, .026, .016], m: colors.eye }), _jsxs("group", { ref: v => { pupils.current[i] = v; }, children: [_jsx(Shape, { p: [-side * .01, -.002, .031], s: [.015, .023, .007], m: colors.pupil }), _jsx(Shape, { p: [-.009, .009, .038], s: [.006, .005, .004], m: colors.wink })] }), _jsxs("group", { ref: v => { eyebrows.current[i] = v; }, children: [_jsx(Shape, { p: [0, .028, .019], s: [.063, .019, .023], r: [0, 0, side * .16], m: colors.dark }), _jsx(Shape, { p: [side * .017, .043, .013], s: [.065, .019, .025], r: [0, 0, side * .25], m: colors.green })] })] }, side)) }), _jsx(GrinchTailor, { hat: true }), _jsx(Shape, { p: [.197, .176, -.04], s: [.053, .054, .046], m: colors.hem }), _jsx(Collar, { y: .111, rx: .151, rz: .106 }), _jsx(GrinchWisp, { kind: "trim", cy: .111, rx: .151, rz: .106 })] })] })] });
}
