import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, NormalBlending, Object3D, ShaderMaterial, Color } from 'three';
import { SoftShadow, settle } from './CameoHumanoid';
import { ManholeUltraModel } from './ManholeUltraModel';
const ramp = (a, b, t) => settle((t - a) / (b - a));
const tau = Math.PI * 2;
const rand = (i) => { const a = Math.sin(i * 12.971 + 14.2) * 16321.134; return a - Math.floor(a); };
const vSimple = `varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const lidF = `
 varying vec2 vUV;
 float hash(vec2 p){return fract(sin(dot(p,vec2(128.748,38.419)))*43758.55);}
 float n(vec2 p){vec2 b=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(b),hash(b+vec2(1.,0.)),f.x),mix(hash(b+vec2(0.,1.)),hash(b+1.),f.x),f.y);}
 void main(){
  vec2 p=vUV*2.-1.;float r=length(p);
  float aa=max(.010,min(.082,fwidth(r)));
  if(r>1.) discard;
  float iron=.70+.30*n(p*26.);
  float wear=n(p*8.)*.68+n(p*31.)*.24+n(p*93.)*.08;
  float border=1.-smoothstep(.007,.007+aa,abs(r-.87));
  float rim=1.-smoothstep(.009,.009+aa,abs(r-.964));
  vec2 cells=abs(fract(mat2(.809,-.588,.588,.809)*p*vec2(7.5,8.5))-.5);
  float hatch=(1.-smoothstep(.036,.073+aa,cells.x))*(1.-smoothstep(.195,.238+aa,cells.y))*(1.-smoothstep(.71,.83,r));
  vec2 dims=abs(vec2(abs(p.x)-.66,p.y+.10))/vec2(.085,.044);
  float grab=1.-smoothstep(.70,1.02,length(dims));
  float bolts=1.-smoothstep(.022,.038,abs(r-.916)+.12*abs(sin(atan(p.y,p.x)*4.0)));
  vec3 c=vec3(.040,.050,.073)*iron*(.79+.31*(-p.y+p.x*.6));
  c=mix(c,vec3(.014,.019,.027),border*.68+grab*.89);
  c+=vec3(.13,.116,.097)*(rim*.27+hatch*.13+bolts*.20);
  float edgeSnow=p.y+.74+.21*p.x+(n(p*5.7)-.50)*.29+(n(p*18.)-.50)*.11;
  float arc=(1.-smoothstep(.015,.22,edgeSnow))*(.42+.90*wear);
  arc+=.28*smoothstep(.22,.95,p.x)*smoothstep(.54,.91,r)*wear;
  float frost=smoothstep(.32,.54,arc+n(p*31.)*.105)*smoothstep(.25,.48,pow(max(r,0.),.65));
  float crystal=n(p*118.)*.22+n(p*13.)*.14;
  c=mix(c,vec3(.26,.32,.43)+crystal, clamp(frost,0.,.75));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`;
const pitF = `
 varying vec2 vUV;
 uniform float opened;
 void main(){
  vec2 p=vUV*2.-1.;float r=length(p);
  if(r>1.)discard;
  float bezel=smoothstep(.78,.89,r)*(1.-smoothstep(.915,1.,r));
  float damp=exp(-length((p-vec2(-.42,.24))*vec2(2.4,1.4))*2.6);
  float grille=smoothstep(.46,.79,r)*pow(max(0.,sin(atan(p.y,p.x)*11.)),8.);
  float edge=smoothstep(.019,.22,opened)*(.5+.5*bezel);
  gl_FragColor=vec4(vec3(.006,.010,.018)+(.033+opened*.115)*damp*vec3(.06,.68,1.)+vec3(.19,.132,.093)*(bezel*.23+grille*.095*edge),1.);
  #include <colorspace_fragment>
 }`;
const fxVertex = `
 attribute vec4 seed;
 uniform float time,age,hover,pixels,calm;
 varying float vFade,vHue,vSeed;
 void main(){
   float visible=0.;vec3 p=vec3(0.);
   bool live=age>=0.;
   float birth=.96+pow(seed.y,1.30)*2.65;
   float t=(age-birth)*mix(1.,.86,calm);
   float appear=smoothstep(.0,.13,t);
   visible=appear*(1.-smoothstep(.52,1.29,t))*step(0.,t);
   if(!live){
     t=fract(time*.84+seed.y)*1.13;
     visible=hover*step(seed.y,.22)*smoothstep(.0,.2,t)*(1.-smoothstep(.30,1.13,t))*.85;
   }
   float secs=max(t,0.), angle=seed.x*6.28318;
   vec2 axis=vec2(cos(angle),sin(angle));
   float r=live?(.095+secs*(.35+.47*seed.z)):(.09+secs*.14);
   p=vec3(axis.x*r,.043+secs*(.15+.18*seed.z),axis.y*r);
   p.x+=secs*secs*.18;
   p.z+=(-.12+.32*seed.w)*secs;
   vec4 vp=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*vp;
   float scale=length(modelViewMatrix[0].xyz);
   float sz=live?(.16+(1.-exp(-2.2*secs))*.42)*(.75+.42*seed.w):(.11+secs*.15);
   gl_PointSize=clamp(pixels*abs(projectionMatrix[1][1])*scale*sz*.5,1.,112.);
   vFade=visible*(1.-.44*calm);vHue=live?step(.49,seed.z):2.;vSeed=seed.y;
 }`;
const fxFragment = `
 varying float vFade,vHue,vSeed;
 uniform float time;
 void main(){
   vec2 p=(gl_PointCoord*2.-1.)*vec2(1.,1.08);
   float a=atan(p.y,p.x);float r=length(p);
   float edge=.72+.08*sin(a*3.+vSeed*17.+time)+.09*cos(a*5.+vSeed*4.-time*.6)+.06*sin(a*8.+r*5.);
   float alpha=(1.-smoothstep(edge*.08,edge+.17,r))*.29+exp(-dot(p+vec2(.20,-.16),p+vec2(.20,-.16))*5.2)*.24;
   vec3 tint=vHue>1.5?vec3(.56,.64,.70):mix(vec3(.20,.62,.94),vec3(1.,.32,.066),vHue);
   float lam=(.72+.25*(-p.y)+.08*cos(4.*r+a*2.+time*1.1));
   float fade=alpha*vFade*lam*(vHue>1.5?.92:1.28);
   if(fade<.005)discard;
   gl_FragColor=vec4(tint,fade);
   #include <colorspace_fragment>
 }`;
const ballV = `varying vec3 vLocal;varying vec3 vN;void main(){vLocal=normalize(position);vN=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const ballF = `
 varying vec3 vLocal;varying vec3 vN;
 void main(){
   vec3 p=abs(normalize(vLocal));
   vec3 v=normalize(vec3(0.,1.,1.618034));
   float edge=max(dot(p,v),max(dot(p,v.yzx),dot(p,v.zxy)));
   float dark=smoothstep(.939,.953,edge);
   float cut=1.-smoothstep(.005,.011,abs(p.x-p.y))*smoothstep(.006,.015,abs(p.z-p.x));
   vec3 c=mix(vec3(.65,.62,.55),vec3(.023,.037,.057),max(dark,cut*.29));
   c*=.52+.48*max(0.,dot(normalize(vN),normalize(vec3(-.2,.39,.87))));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`;
const flakes = Array.from({ length: 61 }, (_, i) => ({
    a: rand(i + 8) * tau, r: .27 + rand(i + 71) * .73, z: rand(i + 17) * .40, birth: .98 + rand(i + 24) * 2.12,
    life: .63 + rand(i + 188) * .92, scale: .018 + rand(i + 318) * .043, spin: rand(i + 36) * 16 - 8,
    col: i % 6 === 0 ? '#e1cc91' : i % 3 === 0 ? '#d55827' : i % 3 === 1 ? '#168fb5' : '#eec365',
}));
export function ManholeUltra({ state }) {
    const shell = useRef(null), confetti = useRef(null), football = useRef(null), banner = useRef(null);
    const u = useMemo(() => {
        const lid = new ShaderMaterial({ name: 'Manhole Ultra / cast snow-worn steel', vertexShader: vSimple, fragmentShader: lidF, toneMapped: false });
        const pit = new ShaderMaterial({ name: 'Manhole Ultra / inset shaft', vertexShader: vSimple, fragmentShader: pitF, toneMapped: false, uniforms: { opened: { value: 0 } } });
        const ball = new ShaderMaterial({ name: 'Manhole Ultra / leather match ball', vertexShader: ballV, fragmentShader: ballF, toneMapped: false });
        const s = new ShaderMaterial({ name: 'Manhole Ultra / street powder', vertexShader: fxVertex, fragmentShader: fxFragment, depthWrite: false, transparent: true, toneMapped: false,
            blending: NormalBlending, uniforms: { time: { value: 0 }, age: { value: -1 }, hover: { value: 0 }, pixels: { value: 1 }, calm: { value: 0 } } });
        const points = new BufferGeometry(), data = Array.from({ length: 34 * 4 }, (_, i) => rand(i + 22));
        points.setAttribute('position', new Float32BufferAttribute(new Float32Array(34 * 3), 3));
        points.setAttribute('seed', new Float32BufferAttribute(data, 4));
        return { lid, pit, ball, s, points, temp: new Object3D(), color: new Color() };
    }, []);
    useEffect(() => {
        if (confetti.current)
            for (let i = 0; i < flakes.length; i++)
                confetti.current.setColorAt(i, u.color.set(flakes[i].col));
        if (confetti.current?.instanceColor)
            confetti.current.instanceColor.needsUpdate = true;
        return () => { u.lid.dispose(); u.pit.dispose(); u.ball.dispose(); u.s.dispose(); u.points.dispose(); };
    }, [u]);
    const puffs = useRef(null);
    useFrame(({ size, gl }) => {
        const st = state.current, t = st.elapsed, active = st.phase === 'active', near = st.phase === 'hover', reduced = st.reduced;
        const soft = reduced ? .26 : 1;
        const track = active ? ramp(.95, 1.45, t) * (1 - ramp(3.84, 4.27, t)) : 0;
        const kick = active ? ramp(.96, 1.10, t) * (1 - ramp(1.11, 1.54, t)) : 0;
        const slam = active ? ramp(4.29, 4.33, t) * (1 - ramp(4.33, 4.49, t)) : 0;
        const build = active ? ramp(.20, .96, t) * (1 - ramp(.96, 1.04, t)) : 0;
        const tease = near ? ramp(0, .27, t) * (.70 + .30 * Math.sin(st.time * 6.6)) : 0;
        const sk = .011 + .043 * build * soft + .023 * tease;
        const pressure = build * Math.sin(t * 56.) * soft * .010;
        if (shell.current) {
            shell.current.position.set(track * (-.460) + pressure, .020 + sk * (tease + build) + kick * .62 * soft + track * .080 + slam * .013, track * .131);
            shell.current.rotation.set(.075 * tease + kick * .61 * soft + .11 * track, 0, track * (-.58) + kick * .79 * soft + pressure * 5);
        }
        u.pit.uniforms.opened.value = track;
        u.s.uniforms.time.value = st.time;
        u.s.uniforms.age.value = active ? t : -1;
        u.s.uniforms.hover.value = tease;
        u.s.uniforms.pixels.value = size.height * gl.getPixelRatio();
        u.s.uniforms.calm.value = reduced ? 1 : 0;
        if (puffs.current)
            puffs.current.visible = (active && t > .90 && t < 4.96) || near;
        if (football.current) {
            const b = ramp(1.10, 1.57, t), c = ramp(1.87, 2.34, t);
            football.current.visible = active && !reduced && t > 1.10 && t < 2.34;
            football.current.position.set(.13 + b * .70, .06 + Math.sin(b * Math.PI) * .68, .17 + b * .47);
            football.current.scale.setScalar(.091 * (1 - c));
            football.current.rotation.set(t * 9., t * 7., t * 5.);
        }
        if (banner.current) {
            const a = ramp(1.18, 1.72, t), b = ramp(2.14, 2.69, t);
            banner.current.visible = active && !reduced && t > 1.18 && t < 2.69;
            banner.current.position.set(-.31 - a * .48, .12 + a * .44 - b * .31, .07 + a * .23);
            banner.current.scale.setScalar((1 - b) * (.42 + a * .58));
            banner.current.rotation.y = .71 + t * .62;
            banner.current.rotation.z = -.42 - .27 * Math.cos(t * 7.);
        }
        const mesh = confetti.current;
        if (!mesh)
            return;
        mesh.visible = active && !reduced && t > .95 && t < 4.77;
        if (!mesh.visible)
            return;
        const o = u.temp;
        for (const [i, p] of flakes.entries()) {
            const age = t - p.birth, q = Math.max(0, age / p.life), s = age < .0 || q > 1 ? 0 : ramp(.0, .10, q) * (1 - ramp(.66, 1., q));
            const r = .08 + p.r * Math.min(1., q) * 1.06, x = Math.cos(p.a) * r + .22 * q * q, z = Math.sin(p.a) * r;
            o.position.set(x, .023 + Math.sin(Math.PI * Math.min(1, q)) * (.24 + p.z), z);
            o.scale.set(p.scale * s, p.scale * s * (i % 4 === 0 ? .60 : .38), 1);
            o.rotation.set(-1.0 + age * p.spin, .61 + age * (p.spin - 2), p.a + age * (p.spin + 3));
            o.updateMatrix();
            mesh.setMatrixAt(i, o.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
    });
    return _jsxs("group", { name: "Manhole Ultra / under the stands", children: [_jsxs("group", { scale: [.76, 1, .76], name: "Flush street iron and opening", children: [_jsx(SoftShadow, { s: [.32, .25], o: .40, p: [.007, .001, .017] }), _jsxs("mesh", { position: [0, .009, 0], children: [_jsx("cylinderGeometry", { args: [.221, .240, .025, 42] }), _jsx("meshStandardMaterial", { color: "#4d4a52", roughness: .96, metalness: .12 })] }), _jsx("mesh", { "rotation-x": -Math.PI / 2, position: [0, .027, 0], material: u.pit, children: _jsx("planeGeometry", { args: [.426, .426] }) }), _jsxs("group", { ref: shell, position: [0, .020, 0], children: [_jsxs("mesh", { position: [0, .014, 0], children: [_jsx("cylinderGeometry", { args: [.200, .210, .033, 48] }), _jsx("meshStandardMaterial", { color: "#373d47", metalness: .38, roughness: .78 })] }), _jsx("mesh", { "rotation-x": -Math.PI / 2, position: [0, .032, 0], material: u.lid, children: _jsx("planeGeometry", { args: [.401, .401] }) })] })] }), _jsx(ManholeUltraModel, { state: state }), _jsx("points", { ref: puffs, material: u.s, geometry: u.points, visible: false, frustumCulled: false, renderOrder: 19, raycast: () => null }), _jsxs("instancedMesh", { ref: confetti, args: [undefined, undefined, flakes.length], visible: false, frustumCulled: false, raycast: () => null, children: [_jsx("planeGeometry", { args: [1, 1] }), _jsx("meshBasicMaterial", { side: 2, color: "#ffffff", toneMapped: false })] }), _jsx("mesh", { ref: football, material: u.ball, visible: false, children: _jsx("sphereGeometry", { args: [1, 24, 16] }) }), _jsxs("group", { ref: banner, visible: false, children: [_jsxs("mesh", { position: [.017, .11, 0], children: [_jsx("cylinderGeometry", { args: [.009, .008, .38, 6] }), _jsx("meshStandardMaterial", { color: "#c6a066", roughness: .58 })] }), _jsxs("mesh", { position: [.083, .209, 0], children: [_jsx("planeGeometry", { args: [.143, .136] }), _jsx("meshStandardMaterial", { color: "#2283ac", roughness: .84, side: 2 })] }), _jsxs("mesh", { position: [.085, .211, .003], children: [_jsx("circleGeometry", { args: [.036, 12] }), _jsx("meshStandardMaterial", { color: "#f0bc65", roughness: .84, side: 2 })] })] })] });
}
