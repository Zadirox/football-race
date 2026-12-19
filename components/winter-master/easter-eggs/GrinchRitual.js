'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, MeshStandardMaterial, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import { DEFAULT_KLYK_TIMES } from './klyk';
export const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / Math.max(.0001, b - a))); return u * u * (3 - 2 * u); };
export function grinchTimes(state) {
    return state.klykTimes ?? DEFAULT_KLYK_TIMES;
}
export function grinchCoda(times) {
    const gap = times.reactionAt - times.voiceAt;
    return { put: times.voiceAt + Math.min(.62, gap * .46), stored: times.reactionAt + .10 };
}
const design = () => {
    const cloth = new MeshStandardMaterial({ color: '#664637', roughness: .94, side: DoubleSide });
    const mouth = new MeshStandardMaterial({ color: '#191618', roughness: 1 });
    const rim = new MeshStandardMaterial({ color: '#a17945', roughness: .68, metalness: .18 });
    const thread = new MeshStandardMaterial({ color: '#e4bc73', roughness: .58, metalness: .22 });
    const profile = [[.003, -.182], [.059, -.174], [.108, -.145], [.125, -.099], [.134, -.036], [.129, .013], [.111, .055], [.087, .086], [.093, .111], [.110, .122], [.103, .110], [.081, .091], [.071, .058], [.063, .014], [.048, -.015], [.001, -.034]];
    const bag = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 40);
    const p = bag.attributes.position;
    for (let j = 0; j < p.count; j++) {
        const x = p.getX(j), y = p.getY(j), z = p.getZ(j), a = Math.atan2(z, x);
        const crease = 1 + (.075 + .03 * Math.abs(y) * 4) * (Math.cos(a * 7 + y * 12) + .33 * Math.sin(a * 11 - y * 27));
        p.setXYZ(j, x * crease * (1 + .08 * Math.sin(y * 31)), y + .009 * Math.sin(a * 3 + y * 10), z * crease * .76);
    }
    bag.computeVertexNormals();
    bag.computeBoundingSphere();
    const hole = new CylinderGeometry(.041, .037, .008, 20);
    const lip = new TorusGeometry(.091, .011, 7, 30).rotateX(-Math.PI / 2).scale(1, 1, .77).translate(0, .091, 0);
    const leash = new TorusGeometry(.078, .0056, 7, 24).rotateX(-Math.PI / 2).scale(1, 1, .77).translate(0, .066, 0);
    return { fixed: [bag, hole.translate(0, -.021, 0), lip, leash], paints: [cloth, mouth, rim, thread] };
};
const starVertex = `
 uniform float t,power,dpr,quiet;
 attribute float seed;
 varying float alpha, hue;
 void main(){
  float id=seed;float a=id*2.39996323+t*(1.9+mod(id,4.)*.24);
  float life=fract(t*(.67+mod(id,5.)*.044)+id*.61803399);
  float brake=(1.-quiet*.66);
  float r=(.090+.235*life+.067*mod(id,2.))*brake;
  vec3 p=vec3(cos(a)*r,.01+sin(a*.71)*r*.60+life*.20,sin(a)*r);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp(dpr*(1.5+mod(id,5.)*.55)*(1.+power*.30)/max(.25,abs(mv.z)*.18),1.,10.);
  alpha=smoothstep(.02,.15,life)*(1.-smoothstep(.59,1.,life))*power*(.35+.65*mod(id,3.)/2.);
  hue=mod(id,7.)/6.;
 }`;
const starFrag = `
 varying float alpha,hue;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;float rr=dot(p,p);
  float halo=exp2(-rr*5.)*(1.-smoothstep(.46,1.,rr));
  float core=max(0.,1.-abs(p.x)*4.3)*max(0.,1.-abs(p.y)*1.21)+max(0.,1.-abs(p.y)*4.3)*max(0.,1.-abs(p.x)*1.21);
  float a=alpha*(halo*.44+core*.58);
  if(a<.006) discard;
  vec3 c=mix(vec3(.18,.93,.35),vec3(.86,.95,.42),hue*hue);
  gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
 }`;
/** Left-hand parcel model + 28 shader-only flecks; absent from all idle draws. */
export function GrinchRitual({ state }) {
    const rig = useRef(null), parcel = useRef(null), flecks = useRef(null);
    const { fixed, paints } = useMemo(design, []);
    const field = useMemo(() => {
        const g = new BufferGeometry();
        const n = 28;
        g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute('seed', new BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1));
        return g;
    }, []);
    const u = useMemo(() => ({ t: { value: 0 }, power: { value: 0 }, dpr: { value: 1 }, quiet: { value: 0 } }), []);
    useEffect(() => () => { fixed.forEach(g => g.dispose()); paints.forEach(m => m.dispose()); field.dispose(); }, [field, fixed, paints]);
    useFrame(({ gl }) => {
        const s = state.current, t = s.elapsed, k = grinchTimes(s);
        const { ringAt: ring, pickupAt: pickup, revealAt: reveal } = k;
        const p = rig.current, o = parcel.current, fx = flecks.current;
        if (!p || !o || !fx)
            return;
        const { put, stored: done } = grinchCoda(k);
        const take = smooth(.37, .91, t), store = smooth(put, done, t);
        p.visible = s.phase === 'active' && t > .37 && t < done;
        if (!p.visible)
            return;
        // Ring breaks the crescendo instantly; a short pop punctuates the later portrait reveal.
        const stirring = smooth(.63, k.warningsAt[0] + .19, t) * .23;
        const buildup = smooth(k.warningsAt[0] + .01, ring - .14, t) * .77;
        const charge = (stirring + buildup) * (1 - smooth(ring - .035, ring + .065, t));
        const impact = smooth(reveal - .03, reveal + .10, t) * (1 - smooth(reveal + .17, reveal + .86, t));
        const tremble = s.reduced ? 0 : charge * (.008 + .007 * smooth(ring - 1.10, ring - .12, t)) + impact * .009;
        const surprise = smooth(ring - .02, ring + .19, t) * (1 - smooth(pickup + .18, pickup + .54, t));
        p.position.set(-.27 + .25 * (1 - take) + .19 * store, .18 - .06 * (1 - take) - .13 * store, .242 - .132 * (1 - take) - .135 * store);
        o.scale.setScalar(Math.max(.02, take * (1 - store)));
        const open = smooth(.78, 1.92, t) * (1 - smooth(put - .16, done, t));
        o.position.set(tremble * Math.sin(t * 56.), tremble * Math.cos(t * 42.) - .028 * surprise, tremble * Math.cos(t * 49.));
        o.rotation.set(-.42 + .70 * open + surprise * .17, tremble * 8. * Math.sin(t * 46.) - .19, .06 + tremble * 7. * Math.sin(t * 57.) + store * .44);
        o.scale.x = Math.max(.02, take * (1 - store)) * (.84 + .16 * open);
        o.scale.z = Math.max(.02, take * (1 - store)) * (.76 + .24 * open);
        const power = (charge * .86 + impact * .95) * (s.reduced ? .44 : 1);
        fx.visible = power > .009;
        if (!fx.visible)
            return;
        field.setDrawRange(0, s.reduced ? 10 : 28);
        u.quiet.value = s.reduced ? 1 : 0;
        u.power.value = power;
        u.t.value = t;
        u.dpr.value = gl.getPixelRatio();
    });
    return _jsxs("group", { ref: rig, visible: false, name: "Stolen Christmas \u00B7 empty sack", children: [_jsx("group", { ref: parcel, children: fixed.map((g, i) => _jsx("mesh", { geometry: g, material: paints[i], dispose: null }, i)) }), _jsx("points", { ref: flecks, geometry: field, visible: false, renderOrder: 34, frustumCulled: false, dispose: null, children: _jsx("shaderMaterial", { uniforms: u, vertexShader: starVertex, fragmentShader: starFrag, transparent: true, depthWrite: false, toneMapped: false, blending: AdditiveBlending }) })] });
}
