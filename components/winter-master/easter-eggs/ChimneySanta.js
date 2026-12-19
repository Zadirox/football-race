'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, SRGBColorSpace, TextureLoader } from 'three';
import { SantaSack, SantaSculpted, useSantaSculpt } from './ChimneySantaArt';
const sat = (x) => Math.max(0, Math.min(1, x));
const ramp = (a, b, x) => { const u = sat((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const hash = (n) => { const m = Math.sin(n * 638.87 + .34) * 24731.97; return m - Math.floor(m); };
const release = 1.94, land = 3.72, end = 6.35;
const snowX = 1.127, snowZ = .805;
const shadowVert = 'varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const shadowFrag = 'varying vec2 vUV;uniform float power;void main(){vec2 p=vUV*2.-1.;float q=dot(p,p);float a=exp(-q*4.)*(1.-smoothstep(.59,1.,q));gl_FragColor=vec4(.051,.082,.135,a*power);}';
const dustVert = `
 attribute vec4 grain;
 uniform float age;uniform float gain;uniform float pixelScale;uniform float burst;
 varying vec2 v;
 void main(){
  float u=max(0.,age),d=1.-exp(-u*3.8);
  vec3 p=position;
  p.xz+=vec2(cos(grain.x),sin(grain.x))*grain.y*d*(.53+burst*.42);
  p.y+=grain.y*(u*1.25-u*u*.62);
  p.z+=u*u*.14;
  v=vec2(gain*pow(max(0.,1.-u/grain.z),1.25),grain.w);
  vec4 q=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*q;
  gl_PointSize=clamp(pixelScale*(.11+grain.w*.115)*(1.+u*.46),1.,48.);
 }`;
const dustFrag = `
 varying vec2 v;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;float a=atan(p.y,p.x);float q=length(p);
  q*=1.+.11*cos(a*7.+v.y*9.)+.08*cos(a*11.-v.y*14.);
  float halo=exp(-q*q*4.8)*(1.-smoothstep(.76,1.,q));
  float chip=(1.-smoothstep(.34,.82,q))*smoothstep(.5,.8,v.y)*.86;
  gl_FragColor=vec4(mix(vec3(.69,.80,.89),vec3(.99,.97,.91),1.-q),v.x*max(halo*.83,chip));
 }`;
const sackX = (t) => 1.02 + t * .46;
const sackZ = (t) => -.33 + t * 1.22;
const sackY = (t, soft) => (soft ? .80 : 1.40) * (1 - t * t) + .18 * t * t + .21 * Math.sin(t * Math.PI) - t * .03;
function snowGeo() {
    const pos = new Float32Array(26 * 3), data = new Float32Array(26 * 4);
    for (let i = 0; i < 26; i++) {
        pos[i * 3] = (hash(i + 81) - .5) * .11;
        pos[i * 3 + 1] = .055 + hash(i + 51) * .095;
        pos[i * 3 + 2] = (hash(i + 71) - .5) * .11;
        data.set([hash(i + 13) * Math.PI * 2, .24 + hash(i + 31) * .62, .65 + hash(i + 111) * .66, hash(i + 131)], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('grain', new BufferAttribute(data, 4));
    return g;
}
export function ChimneySanta({ state, url = './art/map/easter-eggs/media/chimney-santa-mask.webp' }) {
    const a = useSantaSculpt(), [mask, setMask] = useState();
    useEffect(() => {
        let dead = false;
        const t = new TextureLoader().load(url, source => { if (dead) {
            source.dispose();
            return;
        } source.colorSpace = SRGBColorSpace; source.anisotropy = 4; setMask(source); }, undefined, () => { });
        return () => { dead = true; t.dispose(); };
    }, [url]);
    const refs = { body: useRef(null), head: useRef(null), left: useRef(null), right: useRef(null), legL: useRef(null), legR: useRef(null), jaw: useRef(null), eyes: useRef(null) };
    const bib = useRef(null), roof = useRef(null), bag = useRef(null), gifts = useRef(null), shade = useRef(null), dust = useRef(null);
    const dirt = useMemo(snowGeo, []);
    useEffect(() => () => { dirt.dispose(); }, [dirt]);
    const shadow = useMemo(() => ({ power: { value: 0 } }), []);
    const powder = useMemo(() => ({ age: { value: 0 }, gain: { value: 0 }, pixelScale: { value: 12 }, burst: { value: 0 } }), []);
    const parcelColors = useMemo(() => ['#0b5b54', '#71364e', '#bc7640'].map(x => new Color(x)), []);
    useFrame(({ camera, gl, size }) => {
        const s = state.current, t = s.elapsed, act = s.phase === 'active', near = s.phase === 'hover', soft = s.reduced;
        const body = refs.body.current, head = refs.head.current, face = refs.jaw.current, eyes = refs.eyes.current, l = refs.left.current, r = refs.right.current, legL = refs.legL.current, legR = refs.legR.current;
        if (!body || !head || !face || !eyes || !l || !r || !legL || !legR || !bib.current || !roof.current || !bag.current || !gifts.current || !shade.current || !dust.current)
            return;
        const w = near ? ramp(.02, .25, t) : 0;
        const shake = soft ? 0 : act ? ramp(.06, .35, t) * (1 - ramp(release - .08, release + .07, t)) * (.2 + .8 * ramp(.70, 1.78, t)) : w * .49;
        const bristle = (Math.sin(t * 44) + .26 * Math.sin(t * 76)) * shake;
        roof.current.visible = !!mask && !s.concealed;
        roof.current.position.x = .013 + bristle * .019;
        roof.current.position.z = .201 + Math.sin(t * 57) * shake * .012;
        roof.current.rotation.z = bristle * .026;
        bib.current.visible = !act || t < release + .045 || t > end - .36;
        bib.current.position.set(.007 + bristle * .018, .115, -.017 + bristle * .014);
        bib.current.rotation.y = .31 + bristle * .21;
        bib.current.rotation.x = -.59 + Math.sin(t * 31) * shake * .11;
        const on = act && t >= release && t < end - .29;
        body.visible = on;
        bag.current.visible = on && t < 5.92;
        gifts.current.visible = act && t >= 3.02 && t < 5.71;
        shade.current.visible = on;
        if (on) {
            const f = sat((t - release) / (land - release)), p = 1 - f;
            const impact = ramp(land, land + .15, t) * (1 - ramp(land + .31, land + .63, t));
            const seat = ramp(land + .15, land + .45, t) * (1 - ramp(5.58, 6.03, t));
            const sink = ramp(5.64, 6.06, t), speech = ramp(4.10, 4.23, t) * (1 - ramp(4.97, 5.27, t));
            const upset = speech * (.5 + .5 * Math.sin(t * 12));
            const arc = Math.sin(f * Math.PI);
            const x = 3 * p * p * f * .19 + 3 * p * f * f * 1.30 + f * f * f * snowX;
            const z = 3 * p * p * f * (-.78) + 3 * p * f * f * (-.75) + f * f * f * snowZ;
            const k = 1 + .22 * arc - (soft ? .08 : .30) * impact - .37 * sink;
            body.position.set(x, .055 + (soft ? .44 : 1.04) * arc - .34 * sink, z);
            const tumble = (soft ? .46 : 1) * ramp(.16, .88, f);
            const roll = soft ? .16 * arc : -2 * Math.PI * tumble;
            body.rotation.set(-.37 - arc * .38 + .49 * impact - .19 * seat + (soft ? 0 : upset * .06), .15 + .74 * arc - .62 * seat + (soft ? 0 : upset * .19), roll + .29 * arc + .56 * impact - .22 * seat);
            body.scale.set(k * (1 + .07 * impact), k * (1 - .13 * impact), k);
            const flail = soft ? 0 : Math.sin(f * 22) * arc;
            l.rotation.set(-.81 * arc - .50 * seat, -.17 * arc, -.33 - 1.10 * arc + .22 * flail - .27 * upset);
            r.rotation.set(-.89 * arc - .65 * seat, .20 * arc, .36 + 1.23 * arc - .16 * flail + .65 * upset);
            legL.rotation.set(-.49 * arc + flail * .42 - .81 * seat, 0, -.17 - .31 * arc - .12 * seat);
            legR.rotation.set(-.55 * arc - flail * .42 - .82 * seat, 0, .24 + .37 * arc + .20 * seat);
            head.rotation.set(-.54 - .09 * arc - .17 * seat + .10 * upset, Math.sin(t * 2.7) * arc * .21 + .10 * seat + upset * .12, .07 + .22 * arc - .14 * seat);
            const blink = ramp(4.04, 4.09, t) * (1 - ramp(4.13, 4.19, t));
            eyes.scale.y = Math.max(.31, 1 - (soft ? 0 : blink * .64) + .16 * arc);
            const talk = soft ? .32 : speech * (.28 + Math.abs(Math.sin(t * 21.6)) * .68);
            face.scale.set(1 + .15 * seat, Math.max(.24, .43 + .70 * arc + .86 * talk), 1);
            shade.current.position.set(x, .027, z + .095);
            shade.current.scale.set(1.05 + arc * .50, .69 + arc * .29, 1);
            shadow.power.value = (.39 - .23 * arc) * (1 - sink);
            if (t < 2.77) {
                bag.current.position.set(x + .29 + arc * .13, body.position.y + .31, z - .05 + .17 * arc);
                bag.current.rotation.set(-.21 + arc * .65, -.34, arc * 2.5 + .4);
                bag.current.scale.setScalar(.68);
            }
            else {
                const j = sat((t - 2.77) / .91);
                bag.current.position.set(sackX(j), sackY(j, soft) - .225 * sink, sackZ(j));
                bag.current.rotation.set(.34 + j * 1.31, -.34 + j * .92, .66 + j * 1.37);
                bag.current.scale.setScalar(.68 * (1 - .82 * sink));
            }
            for (let i = 0; i < gifts.current.children.length; i++) {
                const parcel = gifts.current.children[i], j = sat((t - 3.02 - i * .09) / (.51 + i * .12));
                parcel.visible = j > 0;
                const q = sat((.25 + i * .09) / .91), bounce = Math.sin(Math.PI * j) * (.20 + i * .07) + .074 * Math.max(0, Math.sin((t - 3.54 - i * .09) * 15)) * (1 - ramp(3.62 + i * .07, 4.05 + i * .07, t)) * ramp(3.54 + i * .09, 3.59 + i * .09, t);
                parcel.position.set(sackX(q) + j * (.15 + .18 * i) - i * .052, sackY(q, soft) * (1 - j * j) + .10 * j * j + bounce - .20 * sink, sackZ(q) + j * (.60 + i * .22));
                parcel.rotation.set(i * .8 + j * (1.9 + i * .7), i + j * (3.3 + i * .2), .36 + i + j * 2);
                parcel.scale.setScalar((.085 + .012 * i) * (1 - .88 * sink));
            }
        }
        const at = t >= 5.76 ? 5.76 : t >= land ? land : t >= release ? release : -10, age = t - at;
        const hoverSmoke = near && t > .09 && t < .62 && !soft;
        dust.current.visible = (act && age >= 0 && age < 1.42 && !soft) || hoverSmoke;
        if (dust.current.visible) {
            dust.current.position.set(at >= land ? snowX : 0, .10, at >= land ? snowZ : 0);
            powder.age.value = hoverSmoke ? t * .56 : age;
            powder.gain.value = (hoverSmoke ? .13 : (at === release ? .62 : .87)) * (1 - ramp(1.02, 1.40, age));
            powder.burst.value = at === release ? 0 : 1;
            const span = ('top' in camera && 'bottom' in camera) ? Number(camera.top) - Number(camera.bottom) : 10;
            powder.pixelScale.value = Math.min(96, size.height * gl.getPixelRatio() * .42 / Math.max(1, span));
        }
    });
    return _jsxs("group", { name: "Chimney Santa \u2014 southwest rooftop", children: [_jsxs("mesh", { ref: shade, "rotation-x": -Math.PI / 2, visible: false, renderOrder: 26, children: [_jsx("planeGeometry", { args: [.83, .77] }), _jsx("shaderMaterial", { vertexShader: shadowVert, fragmentShader: shadowFrag, uniforms: shadow, transparent: true, depthWrite: false, toneMapped: false })] }), _jsxs("mesh", { ref: roof, position: [.013, .134, .201], "rotation-x": -Math.PI / 2, renderOrder: 45, visible: !!mask, children: [_jsx("planeGeometry", { args: [.510, .885] }), _jsx("meshBasicMaterial", { map: mask, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, side: DoubleSide })] }), _jsxs("group", { ref: bib, position: [.007, .115, -.017], name: "Tiny red cloth at chimney mouth", children: [_jsx("mesh", { geometry: a.furGeo, material: a.red, position: [.013, .014, 0], scale: [.039, .044, .032], "rotation-z": -.26 }), _jsx("mesh", { geometry: a.furGeo, material: a.bright, position: [.019, .030, -.004], scale: [.025, .022, .021], "rotation-z": .18 }), _jsx("mesh", { geometry: a.furGeo, material: a.fur, position: [.019, .019, .027], scale: [.034, .009, .014], "rotation-z": -.21 })] }), _jsx(SantaSculpted, { a: a, r: refs }), _jsx("group", { ref: bag, visible: false, children: _jsx(SantaSack, { a: a }) }), _jsx("group", { ref: gifts, visible: false, children: parcelColors.map((c, i) => _jsxs("group", { children: [_jsxs("mesh", { children: [_jsx("boxGeometry", { args: [1.54, 1.12, 1.27] }), _jsx("meshStandardMaterial", { color: c, roughness: .71 })] }), _jsx("mesh", { material: a.gold, children: _jsx("boxGeometry", { args: [.21, 1.14, 1.30] }) }), _jsx("mesh", { material: a.cream, children: _jsx("boxGeometry", { args: [1.56, 1.15, .20] }) })] }, i)) }), _jsx("group", { ref: dust, visible: false, children: _jsx("points", { geometry: dirt, frustumCulled: false, renderOrder: 44, children: _jsx("shaderMaterial", { vertexShader: dustVert, fragmentShader: dustFrag, uniforms: powder, transparent: true, depthWrite: false, toneMapped: false }) }) })] });
}
