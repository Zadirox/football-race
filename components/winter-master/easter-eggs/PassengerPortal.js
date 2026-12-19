'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, DynamicDrawUsage, TextureLoader, Vector3, } from 'three';
const worldURL = '/art/map/environment/chapter-02/chapter-02-city-night.jpg';
const BASE = '/art/map/easter-eggs/models/';
const MODEL = BASE + 'passenger-model-v32.glb';
/** Foot placement on the station entrance landing, not on the printed roof.
 * The spectral siding follows the pedestrian apron west of the clock stairs.
 * Absolute board UVs; neither the interactive route nor the V3 train moves. */
export const EXPRESS_ANCHOR = [.224, .328, .42];
export const EXPRESS_UV = [
    [.214, .334], [.203, .337], [.192, .339], [.179, .341],
    [.167, .342], [.158, .343], [.149, .341], [.142, .337],
];
const [U, V, SCALE] = EXPRESS_ANCHOR;
const P = EXPRESS_UV.map(([u, v], i) => new Vector3((u - U) * 20 / SCALE, .085 + i * .004, (v - V) * 10 / SCALE));
const curve = new CatmullRomCurve3(P, false, 'centripetal');
const arcLength = curve.getLength();
const localGate = P[0];
const LEADS = [0, 1.31, 2.54];
const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const clamp = (x) => Math.max(0, Math.min(1, x));
const hash = (n) => { const p = Math.sin(n * 127.1 + 371.11) * 43758.5453; return p - Math.floor(p); };
const TAU = Math.PI * 2;
const initialTangent = curve.getTangentAt(0);
const gateYaw = Math.atan2(initialTangent.x, initialTangent.z);
const portalVertex = `
 varying vec2 U; varying vec2 Map;
 void main(){
  U=uv;
  vec3 W=(modelMatrix*vec4(position,1.)).xyz;
  Map=vec2(.5+W.x/20.,.5-W.z/10.);
  gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);
 }
`;
const gateFrag = `
 varying vec2 U; varying vec2 Map;
 uniform sampler2D boardMap;
 uniform float Time, Open, Reduced;
 float line(float d,float w){return exp2(-pow(d/w,2.));}
 void main(){
  vec2 p=(U-.5)*2.;
  float r=length(p);
  float a=atan(p.y,p.x);
  float beat=.58+.42*sin(a*12.7-Time*5.);
  float warp=(.023*sin(a*7.+Time*5.)+.015*sin(a*14.-Time*7.))*(1.-Reduced*.64);
  float outer=r-.646-warp;
  float inner=r-.492+warp*.45;
  float rim=line(outer,.021)*(.66+beat*.34)+line(inner,.018)*(.22+.22*sin(a*26.+Time*4.));
  float glimmer=line(r-.75,.139)*(.49+.51*beat);
  float k=1.-smoothstep(.66,.93,r);
  float filament=sin(a*15.+Time*3.1-r*16.+sin(a*5.+Time*1.1))*sin(a*7.-Time*2.+r*28.);
  float n=.5+.5*filament;
  vec2 pull=p*(.0075+.007*line(outer,.22))*Open*(1.-Reduced*.7);
  pull+=vec2(.006,.009)*sin(vec2(a*9.+Time*5.,a*6.-Time*6.))*k*Open;
  vec3 scene=texture2D(boardMap,Map+vec2(.49,-1.)*pull*k).rgb;
  vec3 low=vec3(.035,.025,.18),violet=vec3(.37,.080,.83),azure=vec3(.050,.61,1.);
  vec3 tint=mix(violet,azure,smoothstep(.22,.86,beat));
  vec3 inside=mix(scene,low,.68)*(.78+.36*n)+tint*.34*n;
  vec3 c=mix(inside,tint,max(smoothstep(.36,.86,r),rim*.9));
  c+=mix(vec3(.35,.25,1.),vec3(.69,.94,1.),n)*rim*.71;
  float alpha=Open*((1.-smoothstep(.38,.66,r))*(.36+.32*n)+rim*.78+glimmer*.30);
  alpha*=1.-smoothstep(.88,1.0,r);
  if(alpha<.006) discard;
  gl_FragColor=vec4(c,min(.93,alpha));
  #include <colorspace_fragment>
 }
`;
const groundFrag = `
 varying vec2 U; varying vec2 Map;
 uniform sampler2D boardMap;
 uniform float Time,Open,Reduced;
 void main(){
  vec2 p=(U-.5)*2.;
  float r=length(p),a=atan(p.y,p.x);
  float halo=exp2(-r*r*5.5)*(1.-smoothstep(.55,1.,r));
  float warp=sin(a*7.+Time*3.-r*13.)*.006*(1.-Reduced*.65)*halo*Open;
  vec2 delta=vec2(p.x*.008,p.y*.015)*halo*Open+vec2(warp,-warp*1.7);
  vec3 terrain=texture2D(boardMap,Map+delta).rgb;
  vec3 ice=mix(vec3(.05,.18,.76),vec3(.38,.07,.87),.5+.5*sin(a*3.+Time*1.6));
  float contour=exp2(-pow((r-.61-.029*sin(a*11.-Time*4.))/.026,2.));
  float alpha=Open*(halo*.66+contour*.14)*(1.-smoothstep(.75,1.,r));
  if(alpha<.005) discard;
  gl_FragColor=vec4(terrain*.61+ice*(halo*.57+contour*.54),alpha);
  #include <colorspace_fragment>
 }
`;
const trailVertex = `
 attribute float energy;
 varying float E; varying vec2 U;
 void main(){E=energy; U=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const trailFrag = `
 varying float E; varying vec2 U;
 uniform float t;
 void main(){
  float x=abs(U.y-.5)*2.;
  float spine=exp2(-x*x*10.);
  float left=exp2(-pow((U.y-.23)/.055,2.));
  float right=exp2(-pow((U.y-.77)/.055,2.));
  float shimmer=.49+.51*sin(U.x*17.-t*9.);
  float aa=E*(spine*.22+(left+right)*(.32+.16*shimmer))*max(0.,1.-x*x);
  vec3 cold=mix(vec3(.38,.14,.95),vec3(.12,.77,1.),clamp(spine+shimmer*.25,0.,1.));
  if(aa<.004) discard;
  gl_FragColor=vec4(cold,aa);
  #include <colorspace_fragment>
 }
`;
const sparkVertex = `
 attribute float energy, width, tint;
 varying float E,C;
 uniform float pixels;
 void main(){
  E=energy; C=tint;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_PointSize=clamp(width*pixels,1.,21.);
 }
`;
const sparkFrag = `
 varying float E,C;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=length(p);
  float core=exp2(-d*d*12.);
  float star=max(0.,1.-abs(p.x)*6.)*max(0.,1.-abs(p.y))
    +max(0.,1.-abs(p.y)*6.)*max(0.,1.-abs(p.x));
  float f=(.57*exp2(-d*d*3.)+star*.18+core*.55)*E*(1.-smoothstep(.77,1.,d));
  if(f<.004) discard;
  vec3 col=mix(vec3(.23,.48,1.),vec3(.59,.44,1.),C);
  col=mix(col,vec3(.82,.94,1.),core*.69);
  gl_FragColor=vec4(col,f);
  #include <colorspace_fragment>
 }
`;
const samples = 40, nSpark = 88;
const trailGeo = () => {
    const g = new BufferGeometry();
    const vertices = new Float32Array(samples * 6), ints = new Float32Array(samples * 2);
    const uv = new Float32Array(samples * 4), faces = [];
    for (let i = 0; i < samples; i++) {
        uv[i * 4] = i / (samples - 1);
        uv[i * 4 + 1] = 0;
        uv[i * 4 + 2] = uv[i * 4];
        uv[i * 4 + 3] = 1;
        if (i < samples - 1) {
            const j = i * 2;
            faces.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
        }
    }
    const pos = new BufferAttribute(vertices, 3).setUsage(DynamicDrawUsage);
    const eng = new BufferAttribute(ints, 1).setUsage(DynamicDrawUsage);
    g.setIndex(faces);
    g.setAttribute('position', pos);
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setAttribute('energy', eng);
    return { g, pos, eng };
};
const sparkGeo = () => {
    const g = new BufferGeometry();
    const p = new BufferAttribute(new Float32Array(nSpark * 3), 3).setUsage(DynamicDrawUsage);
    const e = new BufferAttribute(new Float32Array(nSpark), 1).setUsage(DynamicDrawUsage);
    const w = new BufferAttribute(new Float32Array(nSpark), 1).setUsage(DynamicDrawUsage);
    const c = new BufferAttribute(Float32Array.from({ length: nSpark }, (_, i) => hash(i + 1)), 1);
    g.setAttribute('position', p);
    g.setAttribute('energy', e);
    g.setAttribute('width', w);
    g.setAttribute('tint', c);
    g.setDrawRange(0, nSpark);
    return { g, p, e, w };
};
const sCurve = (time) => {
    // Brief emergence at quarter speed, then a clearly accelerating express pass.
    const out = clamp((time - 2.45) / 5.7);
    return smooth(0, 1, out) * .30 + Math.pow(out, 1.43) * .70;
};
const fadeTrain = (time) => 1 - smooth(7.25, 8.24, time);
const aperture = (time) => smooth(1.70, 2.54, time) * (1 - smooth(7.38, 8.65, time));
const prep = (root) => {
    const materials = new Map();
    const axles = [];
    root.traverse(n => {
        if (n.name.includes('Wheel') && !n.isMesh)
            axles.push(n);
        const m = n;
        if (!m.isMesh)
            return;
        const base = m.material;
        const key = base;
        let mat = materials.get(key);
        if (!mat) {
            mat = base.clone();
            materials.set(key, mat);
            mat.transparent = true;
            mat.depthWrite = true;
            mat.emissive = new Color(mat.emissive).lerp(new Color('#3066c8'), .18);
            mat.emissiveIntensity = Math.max(1, mat.emissiveIntensity);
        }
        m.material = mat;
        m.renderOrder = 51;
    });
    return { materials: [...materials.values()], axles };
};
function GhostTrain({ state }) {
    const asset = useLoader(GLTFLoader, MODEL);
    const cars = useMemo(() => {
        const engine = asset.scene.getObjectByName('Locomotive');
        const wagon = asset.scene.getObjectByName('Coach');
        if (!engine || !wagon)
            return [];
        return [engine, wagon, wagon].map(node => { const car = node.clone(true); car.visible = false; return { car, ...prep(car) }; });
    }, [asset]);
    const work = useMemo(() => ({ p: new Vector3(), d: new Vector3() }), []);
    useEffect(() => () => cars.forEach(x => x.materials.forEach(m => m.dispose())), [cars]);
    useFrame(() => {
        const f = state.current, e = f.elapsed, dist = arcLength * sCurve(e);
        cars.forEach(({ car, axles, materials }, i) => {
            const at = dist - LEADS[i];
            const strength = smooth(.03, .52, at) * fadeTrain(e) * (f.reduced ? .77 : .95);
            car.visible = f.phase === 'active' && e > 2.42 && e < 8.24 && strength > .008;
            if (!car.visible)
                return;
            const u = clamp(at / arcLength);
            curve.getPointAt(u, work.p);
            curve.getTangentAt(u, work.d);
            car.position.copy(work.p);
            car.position.y += (f.reduced ? 0 : Math.sin(e * 11.5 + i * 2.) * .022) + .025 * i;
            const ease = smooth(.035, .52, at);
            car.scale.setScalar(.68 + ease * .20);
            car.rotation.set(0, Math.atan2(work.d.x, work.d.z), f.reduced ? 0 : Math.sin(e * 6.6 + i * .6) * .024);
            const roll = dist / (i ? .116 : .164);
            axles.forEach(axle => { axle.rotation.x = roll; });
            materials.forEach(m => { m.opacity = strength; });
        });
    });
    return _jsx("group", { name: "Christmas Express \u00B7 PBR locomotive and two coaches", children: cars.map(({ car }, i) => _jsx("primitive", { object: car, dispose: null }, i)) });
}
export function PassengerPortal({ state }) {
    const map = useLoader(TextureLoader, worldURL);
    const refs = { a: useRef(null), b: useRef(null), trail: useRef(null), sparks: useRef(null) };
    const uniforms = useMemo(() => ({
        gate: { boardMap: { value: map }, Time: { value: 0 }, Open: { value: 0 }, Reduced: { value: 0 } },
        ground: { boardMap: { value: map }, Time: { value: 0 }, Open: { value: 0 }, Reduced: { value: 0 } },
        trail: { t: { value: 0 } }, spark: { pixels: { value: 1 } },
    }), [map]);
    const { g, pos, eng } = useMemo(trailGeo, []);
    const sparks = useMemo(sparkGeo, []);
    const work = useMemo(() => ({ p: new Vector3(), d: new Vector3() }), []);
    useEffect(() => () => { g.dispose(); sparks.g.dispose(); }, [g, sparks]);
    useFrame(({ size, gl }) => {
        const f = state.current, e = f.elapsed, live = f.phase === 'active';
        const gate = live ? aperture(e) : 0;
        const charge = live ? smooth(1.46, 2.26, e) * (1 - smooth(8.0, 8.68, e)) : 0;
        const small = f.reduced;
        const a = refs.a.current, b = refs.b.current, track = refs.trail.current, ps = refs.sparks.current;
        if (a) {
            a.visible = gate > .006;
            if (a.visible) {
                const puff = small ? 0 : .034 * Math.sin(e * 4.4);
                a.scale.set((.38 + .61 * gate) * (1. + puff), (.40 + .81 * gate) * (1. - puff), 1);
                uniforms.gate.Time.value = e;
                uniforms.gate.Open.value = gate;
                uniforms.gate.Reduced.value = small ? 1 : 0;
            }
        }
        if (b) {
            b.visible = charge > .006;
            if (b.visible) {
                uniforms.ground.Open.value = charge * (small ? .65 : 1);
                uniforms.ground.Time.value = e;
                uniforms.ground.Reduced.value = small ? 1 : 0;
            }
        }
        const visible = live && e > 2.49 && e < 9.06;
        const dist = sCurve(e) * arcLength;
        const drain = 1 - smooth(7.70, 9.06, e);
        if (track) {
            track.visible = visible && dist > .06;
            if (track.visible) {
                uniforms.trail.t.value = e;
                const front = Math.max(0, dist - .035), back = Math.max(0, dist - (small ? 2.16 : 3.42));
                for (let i = 0; i < samples; i++) {
                    const v = i / (samples - 1), u = clamp((back + (front - back) * v) / arcLength);
                    curve.getPointAt(u, work.p);
                    curve.getTangentAt(u, work.d);
                    const w = (.38 + .21 * loadNoise(v, e)) * smooth(0, .29, v);
                    const j = i * 2, z = work.p.z, x = work.p.x, y = .032 + v * .046;
                    pos.setXYZ(j, x - work.d.z * w, y, z + work.d.x * w);
                    pos.setXYZ(j + 1, x + work.d.z * w, y, z - work.d.x * w);
                    const fade = smooth(0, .20, v) * (1 - smooth(.92, 1, v)) * drain * (small ? .65 : .91);
                    eng.setX(j, fade);
                    eng.setX(j + 1, fade);
                }
                pos.needsUpdate = eng.needsUpdate = true;
            }
        }
        if (!ps)
            return;
        ps.visible = charge > .005 || visible;
        if (!ps.visible)
            return;
        const count = small ? 38 : nSpark;
        sparks.g.setDrawRange(0, count);
        uniforms.spark.pixels.value = size.height * gl.getPixelRatio() * Math.abs(ps.matrixWorld.elements[0] || SCALE);
        for (let i = 0; i < count; i++) {
            const h = hash(i + 3), j = hash(i + 17.9), n = hash(i + .77);
            if (i < 28 || !visible) {
                const ang = h * TAU + e * (.44 + j * 1.38), r = .22 + .61 * j + .35 * gate;
                const y = .43 + .19 * Math.sin(ang * 1.33) + .48 * n;
                sparks.p.setXYZ(i, localGate.x + Math.cos(ang) * r, y, localGate.z + Math.sin(ang) * r * .62);
                sparks.e.setX(i, charge * (.39 + .44 * h) * (.61 + .39 * Math.cos(e * 9.1 + i)));
                sparks.w.setX(i, .014 + .010 * j);
            }
            else {
                const life = (e * .62 + h) % 1;
                const d = Math.max(0, dist - (life * 1.4 + j * .65 + .17) * (small ? 1.27 : 1.75));
                curve.getPointAt(clamp(d / arcLength), work.p);
                curve.getTangentAt(clamp(d / arcLength), work.d);
                const v = (j - .5) * (1.02 + life * .35);
                const dy = .10 + .55 * n * life + .24 * Math.sin(life * Math.PI);
                sparks.p.setXYZ(i, work.p.x + work.d.z * v, dy, work.p.z - work.d.x * v);
                sparks.e.setX(i, drain * smooth(0, .11, life) * (1 - smooth(.66, 1, life)) * (.38 + .61 * n) * smooth(.04, .65, d));
                sparks.w.setX(i, .012 + .014 * j * life);
            }
        }
        sparks.p.needsUpdate = sparks.e.needsUpdate = sparks.w.needsUpdate = true;
    });
    return _jsxs("group", { name: "Spectral station siding", children: [_jsxs("mesh", { ref: refs.b, visible: false, position: [localGate.x, .031, localGate.z], rotation: [-Math.PI / 2, 0, 0], renderOrder: 29, children: [_jsx("planeGeometry", { args: [2.35, 1.90] }), _jsx("shaderMaterial", { uniforms: uniforms.ground, vertexShader: portalVertex, fragmentShader: groundFrag, transparent: true, depthWrite: false, toneMapped: false })] }), _jsx("group", { position: [localGate.x, .67, localGate.z], rotation: [0, gateYaw, 0], children: _jsxs("mesh", { ref: refs.a, visible: false, rotation: [-.91, 0, -.20], renderOrder: 46, children: [_jsx("planeGeometry", { args: [1.64, 1.68] }), _jsx("shaderMaterial", { uniforms: uniforms.gate, vertexShader: portalVertex, fragmentShader: gateFrag, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide })] }) }), _jsx("mesh", { ref: refs.trail, visible: false, geometry: g, frustumCulled: false, renderOrder: 36, children: _jsx("shaderMaterial", { uniforms: uniforms.trail, vertexShader: trailVertex, fragmentShader: trailFrag, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, blending: AdditiveBlending }) }), _jsx("points", { ref: refs.sparks, visible: false, geometry: sparks.g, renderOrder: 49, frustumCulled: false, children: _jsx("shaderMaterial", { uniforms: uniforms.spark, vertexShader: sparkVertex, fragmentShader: sparkFrag, transparent: true, depthWrite: false, toneMapped: false, blending: AdditiveBlending }) }), _jsx(Suspense, { fallback: null, children: _jsx(GhostTrain, { state: state }) })] });
}
function loadNoise(v, e) { return Math.sin(v * 13. - e * 5) * .51 + Math.cos(v * 16. + e * 3) * .33; }
