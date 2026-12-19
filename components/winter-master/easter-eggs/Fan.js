import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, ShaderMaterial, Vector3 } from 'three';
import { FanStadium } from './FanStadium';
import { Bead, Box, CameoBatch, Rod, SoftShadow, Zip, poseRod, settle, useWardrobe } from './CameoHumanoid';
const colors = {
    parkaCoat: '#a72531', tailCoat: '#6f1726', contrastCloth: '#1d293f', sleeveCoat: '#8a2031',
    pants: '#18263a', boot: '#211925', sole: '#999399', hatKnit: '#8f2235', whiteKnit: '#e7d6ba',
    chin: '#c98768', skin: '#e2ad8d', blush: '#d78871', brow: '#352125', eye: '#120f15',
    mittCloth: '#142340', pinGold: '#eaca78', zip: '#b3a68e', puff: '#bca5a0',
};
const profile = [
    [.17, .00], [.219, .018], [.263, .08], [.274, .18], [.246, .33], [.269, .403], [.266, .492], [.232, .56], [.148, .586], [.073, .58],
];
// Tailored surfaces of revolution with asymmetric contour and gathered fabric.
function fitted(rows, form, segments = 40) {
    const pos = [], tri = [];
    for (const [r, y, depth = .75, z = 0] of rows) {
        for (let i = 0; i < segments; i++) {
            const a = i / segments * Math.PI * 2, k = r * form(a, y);
            pos.push(Math.sin(a) * k, y, Math.cos(a) * k * depth + z);
        }
    }
    for (let j = 0; j < rows.length - 1; j++)
        for (let i = 0; i < segments; i++) {
            const a = j * segments + i, b = j * segments + (i + 1) % segments;
            tri.push(a, b, a + segments, b, b + segments, a + segments);
        }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setIndex(tri);
    geo.computeVertexNormals();
    return geo;
}
const X = new Vector3(1, 0, 0);
const scarfV = `
uniform float clock,lift,swing;
varying vec2 vUV;
varying vec3 vSurface;
void main(){
 vUV=uv;vec3 p=position;
 float u=vUV.x,y=vUV.y-.5;
 float slack=4.*u*(1.-u);
 float phase=clock*4.-u*14.;
 float travel=sin(phase)+sin(phase*1.52+.92)*.27;
 p.y-=slack*(.125-.095*lift);
 p.y+=slack*(travel*.014+swing*.019)*(.64+.36*lift);
 p.z+=slack*(.022+travel*.031+swing*.041);
 float fold=slack*sin(u*21.-clock*4.7+y*4.);
 p.z+=y*(smoothstep(.0,.35,u)*(1.-smoothstep(.65,1.,u))*(.095*travel+.15*swing)+fold*.047);
 p.x+=y*.014*travel;
 vec4 vp=modelViewMatrix*vec4(p,1.);
 vSurface=vp.xyz;
 gl_Position=projectionMatrix*vp;
}`;
const scarfF = `
varying vec2 vUV;
varying vec3 vSurface;
float stripe(float x,float a,float b){return smoothstep(a,a+.011,x)*(1.-smoothstep(b-.011,b,x));}
void main(){
 float u=vUV.x,y=vUV.y;
 vec3 red=vec3(.30,.021,.048), navy=vec3(.017,.041,.087), cream=vec3(.82,.59,.32);
 float bands=stripe(y,.11,.235)+stripe(y,.765,.891);
 float endBands=stripe(u,.05,.10)+stripe(u,.90,.949);
 float seams=stripe(y,.037,.058)+stripe(y,.942,.964);
 float fiber=sin(u*732.+y*344.+sin(y*447.)*.43)*sin(y*339.);
 float rib=sin(u*409.+sin(y*181.)*.18);
 float stitch=.53+.47*sin(u*209.);
 vec3 c=mix(red,navy,clamp(bands+endBands*.91,0.,1.));
 c=mix(c,cream,clamp(seams*stitch+endBands*.85,0.,1.));
 // Twin stars and a stitched central diamond: no real-world club crest.
 float d=abs(u-.5)*2.6+abs(y-.5)*.51;
 float seal=smoothstep(.096,.109,d)*(1.-smoothstep(.144,.151,d));
 float wing=abs(abs(u-.5)-.17)*4.+abs(y-.5)*1.45;
 float stars=1.-smoothstep(.069,.09,wing);
 c=mix(c,cream,clamp(seal+stars,0.,1.));
 if((u<.039||u>.961)&&fract(y*15.+(u>.95?.1:0.))<.32)discard;
 vec3 n=normalize(cross(dFdx(vSurface),dFdy(vSurface)));
 float lam=.53+.47*abs(dot(n,normalize(vec3(-.25,.43,.84))));
 gl_FragColor=vec4(c*(lam+.056*fiber+.055*rib),1.);
 #include <colorspace_fragment>
}`;
export function Fan({ state }) {
    const m = useWardrobe(colors);
    const root = useRef(null), look = useRef(null), jaw = useRef(null), legs = useRef(null);
    const leftUpper = useRef(null), rightUpper = useRef(null);
    const leftFore = useRef(null), rightFore = useRef(null);
    const lGlove = useRef(null), rGlove = useRef(null), cloth = useRef(null);
    const jacket = useMemo(() => fitted([...profile, [0, .56]], (a, y) => 1 + .026 * Math.sin(a * 7. + y * 31.) + .031 * Math.sin(a * 3. - y * 12.) + .034 * Math.pow(Math.sin(a), 6)), []);
    const head = useMemo(() => fitted([[.006, .032, .8, .034], [.057, .042, .86, .053], [.103, .073, .96, .036], [.127, .112, 1.03, .024], [.146, .156, .99, .015], [.143, .200, .93, .013], [.122, .241, .91, .01], [.101, .273, .9, .008], [.005, .308, .88, .008]], (a, y) => 1 + .098 * Math.pow(Math.max(Math.cos(a * 2.), 0), 3) * Math.exp(-((y - .145) ** 2) / .003)), []);
    const hat = useMemo(() => fitted([[.154, .001, .891], [.177, .018, .92], [.176, .063, .93], [.163, .086, .94], [.143, .133, .97], [.115, .165, .99], [.075, .193, .99, .005], [.013, .207, 1, .007]], (a, y) => 1 + .028 * Math.sin(a * 19.) + .036 * Math.cos(a * 3. + y * 12)), []);
    useEffect(() => () => { jacket.dispose(); head.dispose(); hat.dispose(); }, [jacket, head, hat]);
    const bodyVectors = useMemo(() => Array.from({ length: 7 }, () => new Vector3()), []);
    const loft = useRef(0), yaw = useRef(0);
    const scarf = useMemo(() => new ShaderMaterial({
        vertexShader: scarfV, fragmentShader: scarfF,
        uniforms: { clock: { value: 0 }, lift: { value: 0 }, swing: { value: 0 } },
        side: DoubleSide, toneMapped: false,
    }), []);
    useEffect(() => () => scarf.dispose(), [scarf]);
    useFrame((_, d) => {
        const f = state.current, t = f.time, hover = f.phase === 'hover', live = f.phase === 'active', e = f.elapsed;
        const action = live ? settle((e - .14) / .58) * (1 - settle((e - 4.47) / .60)) : 0;
        const reduce = f.reduced ? .32 : 1;
        const chant = live && e < 3.80 ? Math.pow(.5 + .5 * Math.cos((e - .63) * Math.PI * 2 / .53), 3) * action : 0;
        const cheer = live ? settle((e - 3.63) / .32) * (1 - settle((e - 4.48) / .46)) : 0;
        const want = live ? action : hover ? .27 : 0;
        const k = 1 - Math.exp(-Math.min(.10, d) * 11);
        loft.current += (want - loft.current) * k;
        const rise = loft.current;
        const aim = Math.atan2(f.aimX, (f.aimX || f.aimZ) ? f.aimZ : 1);
        const headYaw = (live ? -.42 * Math.sin(e * 1.56) : hover ? Math.max(-1.04, Math.min(1.04, aim)) * .74 : .22 * Math.sin(t * .83 + .9)) * reduce;
        yaw.current += (headYaw - yaw.current) * k;
        if (look.current) {
            look.current.rotation.y = yaw.current;
            look.current.rotation.x = .066 * Math.sin(t * 1.14) * reduce - .10 * rise - .155 * cheer - .08 * chant;
        }
        const stomp = (chant * .53 + cheer * .81) * reduce;
        if (root.current) {
            root.current.rotation.x = -.44 - stomp * .07 - .017 * Math.sin(t * 1.57);
            root.current.rotation.y = cheer * Math.sin(e * 6.4) * .13 * reduce;
            root.current.rotation.z = .026 * Math.sin(t * 1.29) * reduce + stomp * .061;
            root.current.position.y = stomp * .034;
            root.current.scale.y = 1 + .028 * chant - .026 * cheer * Math.sin(e * 10.4) * reduce;
        }
        if (legs.current)
            legs.current.rotation.z = .033 * Math.sin(e * 3.4) * rise * reduce;
        if (jaw.current) {
            jaw.current.scale.y = .39 + chant * 1.42 + cheer * .45;
            jaw.current.position.y = .112 * (1 - jaw.current.scale.y) - .018 * chant;
        }
        scarf.uniforms.clock.value = f.reduced ? t * .21 : t;
        scarf.uniforms.lift.value = rise * reduce;
        scarf.uniforms.swing.value = (chant * .62 + cheer * Math.sin(e * 7.)) * reduce;
        const [sl, sr, el, er, hl, hr, q] = bodyVectors;
        const lean = reduce * (.031 * Math.sin(e * 5.2) * rise);
        sl.set(-.231, 1.08 + lean, .007);
        sr.set(.231, 1.08 - lean, .007);
        hl.set(-(.325 + rise * .125), .95 + rise * .561 + chant * .092 + cheer * .054, .259 - rise * .017);
        hr.set(.343 + rise * .104, .89 + rise * .612 + chant * .040 + cheer * .129, .263 - rise * .035);
        el.set(-(.326 + rise * .051), .957 + rise * .305 + chant * .071, .099 + rise * .067);
        er.set(.337 + rise * .058, .934 + rise * .313 + cheer * .073, .103 + rise * .049);
        poseRod(leftUpper.current, sl, el);
        poseRod(rightUpper.current, sr, er);
        poseRod(leftFore.current, el, hl);
        poseRod(rightFore.current, er, hr);
        if (lGlove.current) {
            lGlove.current.position.copy(hl);
            lGlove.current.rotation.z = .20 + rise * .30;
        }
        if (rGlove.current) {
            rGlove.current.position.copy(hr);
            rGlove.current.rotation.z = -.20 - rise * .30;
        }
        if (cloth.current) {
            q.subVectors(hr, hl);
            cloth.current.position.copy(hl).addScaledVector(q, .5);
            cloth.current.position.z += .009;
            cloth.current.scale.x = q.length() * .99;
            cloth.current.quaternion.setFromUnitVectors(X, q.normalize());
            cloth.current.rotateX(-.56 - rise * .33);
        }
    });
    return _jsxs("group", { name: "Fan sculpt \u00B7 football scarf", children: [_jsx(FanStadium, { state: state }), _jsx(SoftShadow, { s: [.42, .37], o: .38, p: [.015, .005, .074] }), _jsx(SoftShadow, { s: [.18, .225], o: .34, p: [-.118, .006, .056] }), _jsx(SoftShadow, { s: [.18, .225], o: .32, p: [.118, .006, .117] }), _jsxs("group", { ref: root, rotation: [-.37, 0, 0], children: [_jsx("group", { ref: legs, children: _jsx(CameoBatch, { children: ([-1, 1]).map((a, i) => _jsxs("group", { position: [a * .118, 0, i === 0 ? -.029 : .032], rotation: [0, a * -.14, a * .064], children: [_jsx(Bead, { p: [0, .126, .055], s: [.109, .112, .166], m: m.boot }), _jsx(Bead, { p: [0, .044, .089], s: [.116, .038, .183], m: m.sole }), _jsx(Bead, { p: [0, .063, .095], s: [.112, .024, .180], m: m.boot }), _jsx(Bead, { p: [0, .366, -.018], s: [.097, .259, .110], m: m.pants }), _jsx(Box, { p: [.001, .145, .159], s: [.11, .017, .041], m: m.zip, r: [.11, 0, 0] }), _jsx(Box, { p: [.001, .161, .148], s: [.092, .014, .028], m: m.zip, r: [.11, 0, 0] })] }, a)) }) }), _jsx("mesh", { position: [0, .595, 0], geometry: jacket, material: m.parkaCoat }), _jsxs(CameoBatch, { children: [[.67, .75, .843, .931, 1.012].map((y, i) => _jsx("group", { position: [0, y, 0], children: [-1, 1].map(a => _jsx(Bead, { p: [a * (.129 + i * .001), 0, .142], s: [.119, .026, .043], rotate: [0, -a * .52, -a * .045], m: m.parkaCoat }, a)) }, y)), _jsx(Bead, { p: [0, .63, .009], s: [.232, .068, .168], m: m.tailCoat }), _jsx(Bead, { p: [0, 1.15, .011], s: [.176, .10, .126], m: m.puff }), _jsx(Bead, { p: [0, 1.177, .027], s: [.163, .031, .13], m: m.contrastCloth }), _jsx("group", { position: [0, .63, 0], children: _jsx(Zip, { h: .417, d: .194, m: m.zip }) }), _jsx(Box, { p: [-.153, .83, .148], s: [.114, .035, .016], m: m.tailCoat, r: [0, -.52, -.30] }), _jsx(Box, { p: [.148, .83, .149], s: [.112, .034, .016], m: m.tailCoat, r: [0, .52, .30] }), _jsx(Box, { p: [.153, .99, .158], s: [.093, .102, .018], m: m.contrastCloth, r: [0, .54, 0] }), _jsx(Bead, { p: [.153, .99, .175], s: [.036, .042, .013], m: m.pinGold }), _jsx(Box, { p: [.149, .981, .192], s: [.033, .014, .012], m: m.tailCoat, r: [0, .54, 0] })] }), _jsxs("group", { ref: look, position: [0, 1.155, .017], children: [_jsx("mesh", { geometry: head, material: m.skin }), _jsx("mesh", { position: [0, .25, .013], geometry: hat, material: m.hatKnit }), _jsxs(CameoBatch, { children: [_jsx(Bead, { p: [0, .094, .069], s: [.122, .086, .102], m: m.chin }), [-1, 1].map(a => _jsxs("group", { children: [_jsx(Bead, { p: [a * .144, .144, .034], s: [.037, .045, .031], m: m.skin }), _jsx(Bead, { p: [a * .083, .146, .150], s: [.036, .024, .017], m: m.blush }), _jsx(Bead, { p: [a * .058, .187, .153], s: [.025, .018, .012], m: m.whiteKnit }), _jsx(Bead, { p: [a * .054, .187, .162], s: [.011, .013, .008], m: m.eye }), _jsx(Box, { p: [a * .063, .218, .153], s: [.056, .017, .016], m: m.brow, r: [0, 0, -a * .17] }), _jsx(Box, { p: [a * .082, .116, .14], s: [.062, .018, .010], m: m.tailCoat, r: [0, a * .33, a * .49] }), _jsx(Box, { p: [a * .085, .113, .148], s: [.045, .007, .008], m: m.whiteKnit, r: [0, a * .33, a * .49] })] }, a)), _jsx(Bead, { p: [0, .163, .167], s: [.030, .025, .039], m: m.skin }), _jsx(Bead, { p: [0, .267, .025], s: [.178, .041, .161], m: m.whiteKnit }), _jsx(Bead, { p: [0, .274, .021], s: [.178, .019, .162], m: m.contrastCloth }), _jsx(Bead, { p: [.021, .444, .019], s: [.056, .053, .051], m: m.whiteKnit })] }), _jsx("group", { ref: jaw, children: _jsxs(CameoBatch, { children: [_jsx(Bead, { p: [0, .112, .166], s: [.067, .038, .020], m: m.brow }), _jsx(Bead, { p: [0, .132, .183], s: [.047, .012, .011], m: m.whiteKnit }), _jsx(Bead, { p: [0, .086, .174], s: [.033, .013, .012], m: m.blush })] }) })] }), _jsx(Rod, { rod: leftUpper, m: m.sleeveCoat, r0: .082, r1: .105 }), _jsx(Rod, { rod: rightUpper, m: m.sleeveCoat, r0: .082, r1: .105 }), _jsx(Rod, { rod: leftFore, m: m.parkaCoat, r0: .058, r1: .088 }), _jsx(Rod, { rod: rightFore, m: m.parkaCoat, r0: .058, r1: .088 }), _jsxs("group", { ref: lGlove, children: [_jsx(Bead, { s: [.069, .072, .054], m: m.mittCloth }), _jsx(Bead, { p: [.043, .010, .030], s: [.025, .036, .027], m: m.contrastCloth })] }), _jsxs("group", { ref: rGlove, children: [_jsx(Bead, { s: [.069, .072, .054], m: m.mittCloth }), _jsx(Bead, { p: [-.043, .010, .030], s: [.025, .036, .027], m: m.contrastCloth })] }), _jsx("mesh", { ref: cloth, material: scarf, frustumCulled: false, children: _jsx("planeGeometry", { args: [1, .215, 44, 10] }) })] })] });
}
