'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color } from 'three';
import { SoftShadow } from './CameoHumanoid';
import { MagicFir } from './MagicFir';
const vert = `
 varying vec3 vNormal; varying vec3 vPosition;
 void main(){
   vec4 p=modelViewMatrix*vec4(position,1.0);
   vNormal=normalize(normalMatrix*normal);
   vPosition=p.xyz;
   gl_Position=projectionMatrix*p;
 }
`;
const frag = `
 uniform vec3 ink; uniform float cut,shine,quiet;
 varying vec3 vNormal; varying vec3 vPosition;
 void main(){
   vec3 N=normalize(vNormal);
   vec3 L=normalize(vec3(-.55,.59,.78));
   vec3 H=normalize(L+normalize(-vPosition));
   float l=max(dot(N,L),0.);
   float rim=pow(1.-clamp(N.z,0.,1.),2.3);
   float spec=pow(max(0.,dot(H,N)),20.+cut*14.);
   vec3 c=ink*(.25+.75*l)+(vec3(1.,.73,.34)*spec*.69+ink*rim*.22)+ink*shine;
   c=mix(c, c*vec3(.59,.66,.76)*(.55+l*.26),quiet);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }
`;
const glowFrag = `
 uniform float strength;
 varying vec2 uv0;
 void main(){
   float d=length((uv0-.5)*2.);
   float a=exp2(-7.*d*d)*(1.-smoothstep(.72,1.,d))*strength;
   if(a<.003) discard;
   gl_FragColor=vec4(.90,.59,.18,a);
   #include <colorspace_fragment>
 }
`;
const glowVert = `
 varying vec2 uv0;
 void main(){uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const palette = {
    old: '#634930', bronze: '#bf8745', rim: '#e6bc7e', mint: '#2e665f',
    pale: '#8cb99c', enamel: '#142e30', slate: '#202c35',
};
const shading = (ink, cut = 0, shine = 0) => ({
    ink: { value: new Color(ink) }, cut: { value: cut }, shine: { value: shine }, quiet: { value: 1 },
});
const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const fins = Array.from({ length: 6 }, (_, i) => Math.PI * 2 * i / 6 + Math.PI / 6);
const engrave = Array.from({ length: 12 }, (_, i) => Math.PI * 2 * i / 12);
const DECAY = 12.2;
/** Small weathered, brass-inlay waystone. It does not look like a UI marker. */
export function Magic({ state }) {
    const shell = useRef(null), ornament = useRef(null), core = useRef(null);
    const traces = useRef(null), glow = useRef(null);
    const pose = useRef(0);
    const panels = useRef([]);
    const u = useMemo(() => ({
        glow: { strength: { value: 0 } }, rim: shading(palette.rim, .9), old: shading(palette.old, .25),
        bronze: shading(palette.bronze, .66), stone: shading(palette.slate, .36),
        enamel: shading(palette.enamel, .3), leaves: shading(palette.mint, 1), jewel: shading(palette.pale, 1),
    }), []);
    useFrame((_, dt) => {
        const s = state.current, t = s.time;
        const on = s.phase === 'active', near = s.phase === 'hover';
        const a = on ? s.elapsed : 0;
        const entrance = on ? smooth(.03, .78, a) : 0;
        const retreat = on ? 1 - smooth(9.40, DECAY, a) : 1;
        const beat = on ? .72 + .19 * smooth(1.45, 1.90, a) + .09 * smooth(5.6, 6.4, a) : 1;
        const target = on ? entrance * retreat * beat : near ? .26 : 0;
        const reveal = pose.current += (target - pose.current) * (1 - Math.exp(-Math.min(.10, dt) * 13));
        const still = s.reduced;
        const oscillation = still || (!near && !on) ? 0 : Math.sin(t * 1.9);
        const finish = 1 - smooth(0, .68, reveal);
        u.rim.quiet.value = u.old.quiet.value = u.bronze.quiet.value = u.stone.quiet.value = u.enamel.quiet.value = u.leaves.quiet.value = u.jewel.quiet.value = finish;
        if (ornament.current)
            ornament.current.rotation.y = still || (!near && !on) ? .20 : .20 + t * .16 * reveal;
        if (shell.current) {
            shell.current.position.set(-.12 + reveal * .63, .018 + reveal * .034, .02 - reveal * .023);
            shell.current.scale.set(1.05, .72 + reveal * .28, .92);
        }
        if (core.current) {
            core.current.position.y = .115 + reveal * .365 + oscillation * .017 * reveal;
            core.current.scale.setScalar(.53 + reveal * .80);
            core.current.rotation.y = still || (!on && !near) ? 0 : (t * .36 + a * .29) * reveal;
            core.current.rotation.z = .10 + oscillation * .08 * reveal;
        }
        panels.current.forEach((g, i) => {
            if (!g)
                return;
            const theta = fins[i];
            const shift = .19 + reveal * .20;
            g.position.set(Math.sin(theta) * shift, .055 + reveal * .05, -Math.cos(theta) * shift);
            g.rotation.y = -theta;
            g.rotation.x = (still ? 0 : Math.sin(t * 2.7 + i * .36) * .055 * reveal) - reveal * .92;
        });
        if (traces.current) {
            traces.current.visible = on;
            traces.current.rotation.y = still ? 0 : -t * .32;
            traces.current.scale.setScalar(.85 + reveal * .22);
        }
        if (glow.current)
            glow.current.visible = near || on;
        u.glow.strength.value = still ? reveal * .30 : reveal * (on ? .44 + oscillation * .06 : .24);
        u.jewel.shine.value = reveal * (on ? .42 + .2 * oscillation : .41);
    });
    return _jsxs("group", { name: "Secret waystone", children: [_jsx(MagicFir, { state: state }), _jsx(SoftShadow, { s: [.39, .33], o: .25, p: [.035, .006, .023] }), _jsxs("mesh", { ref: glow, visible: false, position: [0, .011, 0], rotation: [-Math.PI / 2, 0, 0], renderOrder: 16, children: [_jsx("planeGeometry", { args: [1.65, 1.65] }), _jsx("shaderMaterial", { vertexShader: glowVert, fragmentShader: glowFrag, uniforms: u.glow, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })] }), _jsxs("group", { ref: shell, position: [-.12, .018, .02], scale: [1.05, .72, .92], children: [_jsxs("mesh", { position: [0, .013, 0], children: [_jsx("cylinderGeometry", { args: [.21, .32, .060, 6, 1] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.stone })] }), _jsxs("mesh", { position: [0, .051, 0], children: [_jsx("cylinderGeometry", { args: [.251, .26, .029, 12, 1] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.old })] }), _jsxs("mesh", { position: [0, .067, 0], children: [_jsx("cylinderGeometry", { args: [.22, .241, .025, 12, 1] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.enamel })] }), _jsxs("mesh", { position: [0, .077, 0], rotation: [-Math.PI / 2, 0, 0], children: [_jsx("torusGeometry", { args: [.218, .014, 5, 45] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.bronze })] }), _jsx("group", { ref: ornament, children: engrave.map((theta, i) => _jsxs("mesh", { position: [Math.sin(theta) * .189, .085, -Math.cos(theta) * .189], rotation: [0, -theta, 0], scale: [i % 3 === 0 ? 1.5 : 1, .7, i % 3 === 0 ? 1.22 : 1], children: [_jsx("octahedronGeometry", { args: [.015, 0] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.rim })] }, theta)) }), fins.map((theta, i) => _jsxs("group", { ref: o => { panels.current[i] = o; }, children: [_jsxs("mesh", { position: [0, .073, .017], rotation: [-.31, 0, 0], scale: [.69, 1.02, .52], children: [_jsx("octahedronGeometry", { args: [.115, 0] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.bronze })] }), _jsxs("mesh", { position: [0, .10, .043], rotation: [-.31, 0, 0], scale: [.43, 1.06, .43], children: [_jsx("octahedronGeometry", { args: [.078, 0] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.leaves })] })] }, theta)), _jsxs("mesh", { ref: core, position: [0, .16, 0], scale: .65, children: [_jsx("dodecahedronGeometry", { args: [.135, 0] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.jewel })] })] }), _jsx("group", { ref: traces, visible: false, children: _jsxs("mesh", { position: [0, .02, 0], rotation: [-Math.PI / 2, 0, 0], children: [_jsx("torusGeometry", { args: [.344, .007, 4, 43, Math.PI * 1.72] }), _jsx("shaderMaterial", { vertexShader: vert, fragmentShader: frag, uniforms: u.rim })] }) })] });
}
