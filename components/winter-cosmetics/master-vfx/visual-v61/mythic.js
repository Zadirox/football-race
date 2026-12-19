import * as THREE from 'three';
const TAU = Math.PI * 2;
const sat = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => a + (b - a) * t;
const vertexGround = `
varying vec2 p;
void main(){
 p=position.xy;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const groundHead = `
uniform float clock,lod,motion,ignition,settle,px;
varying vec2 p;
float hash(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453);}
float haze(vec2 x){vec2 h=floor(x),u=fract(x);u=u*u*(3.-2.*u);return mix(mix(hash(h),hash(h+vec2(1.,0.)),u.x),mix(hash(h+vec2(0.,1.)),hash(h+vec2(1.,1.)),u.x),u.y);}
float gate(float r){return smoothstep(.91,1.08,r)*(1.-smoothstep(2.07,2.24,r));}
`;
// Two opposing accretion tongues, sculpted with spatial grain + shear.
// Opacity and the darkest ink are confined to the same footprint, not a whole disc.
const darkGround = groundHead + `
void main(){
 float r=length(p);
 float a=atan(p.y,p.x);
 float s=sin(2.*a-3.1*log(max(r,.32))+.36*clock);
 float arms=pow(.5+.5*s,1.62);
 float shear=2.3*a-5.8*r+.54*clock;
 vec2 flow=vec2(2.8*a-4.1*r,6.3*r-.34*clock);
 float storm=haze(flow+vec2(.31*clock,0.));
 float grain=haze(flow*2.7+vec2(1.,-.53*clock));
 float streak=pow(.5+.5*sin(shear*2.25+storm*2.8),4.);
 float grit=mix(1.,.80+.20*grain,lod);
 float arcFade=1.-smoothstep(1.95,2.22,r);
 float flowBody=pow(arms,1.05)*(.61+.39*storm)*arcFade;
 float rim=arms*streak*(.78+.22*storm)*arcFade;
 // A dark trough divided by an asymmetric electric seam suggests bent background light.
 float x=p.x*.91+p.y*.41;
 float y=p.y*.91-p.x*.41;
 float trace=abs(y+.14*sin(x*3.1+.63*clock)+.11*x*x*sign(x)+.035*sin(16.*x-.47*clock));
 float split=exp(-pow(trace/(.12+.05*(1.-lod)+.03*motion),2.))*smoothstep(.97,1.32,abs(x))*arcFade;
 float edge=exp(-pow((trace-.13)/(.052+.060*(1.-lod)),2.))*split;
 float cleave=(1.-smoothstep(.048,.22,trace))*smoothstep(.97,1.27,abs(x))*arcFade;
 float lane=pow(.5+.5*sin(shear*4.6+.43*sin(8.*p.y+5.*p.x)),7.)*flowBody;
 float corona=clamp(rim*.98+edge*.95+flowBody*.28+lane*.43-cleave*.38,0.,1.);
 float intensity=.88+.16*ignition+.14*settle+.10*motion;
 vec3 ink=mix(vec3(.010,.008,.040),vec3(.068,.022,.184),flowBody);
 vec3 energy=mix(vec3(.18,.18,.85),vec3(.78,.32,1.),clamp(grain*.78+edge*.48,0.,1.));
 vec3 c=mix(ink,energy,corona*intensity);
 float alpha=gate(r)*(.78*flowBody+.42*rim+.37*split+.38*edge+.37*cleave+.44*lane)*intensity*grit;
 if(alpha<.012)discard;
 gl_FragColor=vec4(c,min(.87,alpha));
 #include <colorspace_fragment>
}
`;
// Celestial rays deliberately fan out beneath the wings in two open flares.
// The azimuth harmonic is modulated independently of the 3D wing arcs.
const divineGround = groundHead + `
void main(){
 float r=length(p);
 vec2 ap=vec2(abs(p.x),p.y);
 float a=atan(ap.y,ap.x);
 float t=clock*.34;
 float fan=smoothstep(.57,.98,ap.x)*(1.-smoothstep(.68,1.21,abs(p.y+.17*sin(2.4*r))));
 float flare=pow(.5+.5*cos(17.*a+2.6*(r-1.06)+.73*sin(5.*a)+t),6.);
 float strand=flare*.76+pow(.5+.5*sin(37.*a-2.7*r-t),3.)*.25;
 float drift=haze(vec2(8.*a,4.7*r-t))*.43+.57;
 float contour=(1.-smoothstep(.04,.19,abs(ap.y-.43+.27*sin((ap.x-1.)*2.6))));
 float sun=(.52+.48*strand)*fan*drift+.32*contour*fan;
 vec3 pale=mix(vec3(.42,.24,.055),vec3(.91,.67,.29),strand);
 float hard=pow(clamp(sun,0.,1.),4.);
 pale=mix(pale,vec3(.95,.90,.70),hard*.78);
 float opacity=gate(r)*sun*(.35+.09*motion+.15*ignition+.13*settle);
 if(opacity<.012)discard;
 gl_FragColor=vec4(pale,opacity);
 #include <colorspace_fragment>
}
`;
const uniformMotion = () => ({ clock: { value: 0 }, lod: { value: 0 }, motion: { value: 0 }, ignition: { value: 0 }, settle: { value: 0 }, px: { value: 0 } });
function fill(mat, f) {
    const u = mat.uniforms;
    u.clock.value = f.reduced ? 0 : f.time;
    u.lod.value = sat(f.lod);
    u.motion.value = f.reduced ? 0 : sat(f.speed);
    u.ignition.value = f.reduced ? 0 : sat(f.start);
    u.settle.value = f.reduced ? 0 : sat(f.stop);
    u.px.value = f.px;
}
function floor(group, code) {
    const geo = new THREE.PlaneGeometry(4.5, 4.5);
    const mat = new THREE.ShaderMaterial({
        uniforms: uniformMotion(), vertexShader: vertexGround, fragmentShader: code,
        side: THREE.FrontSide, transparent: true, depthWrite: false, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI * .5;
    m.position.y = .045;
    m.renderOrder = 10;
    m.frustumCulled = false;
    group.add(m);
    return { geo, mat };
}
const commonInstanced = `
varying vec3 fn;
varying vec3 positionLocal;
varying vec2 tex;
varying float br;
uniform float clock,motion,ignition,settle,lod,px;
void main(){
 tex=uv;
 vec4 v=vec4(position,1.);
 vec3 n=normal;
 br=.5;
 #ifdef USE_INSTANCING
   v=instanceMatrix*v;
   n=mat3(instanceMatrix)*n;
   br=instanceMatrix[3].x*.37+instanceMatrix[3].z*.57;
 #endif
 fn=normalize(n);
 positionLocal=v.xyz;
 gl_Position=projectionMatrix*modelViewMatrix*v;
}
`;
const rockFrag = `
uniform float clock,motion,ignition,settle,lod,px;
varying vec3 fn;
varying vec3 positionLocal;
varying vec2 tex;
varying float br;
void main(){
 vec3 N=normalize(fn);
 float diffuse=.20+.80*max(0.,dot(N,normalize(vec3(-.25,.84,-.43))));
 float facet=step(.44,diffuse)*.55+.45*diffuse;
 float f=sin(tex.x*24.+tex.y*17.+br*11.);
 float fractal=pow(.5+.5*sin(f*1.35+tex.y*22.-tex.x*36.),7.);
 float seam=fract(tex.x*.47+tex.y*1.8+.41*sin(4.3*tex.x+br));
 float strata=(1.-smoothstep(.019,.10,abs(seam-.52)))*lod;
 float side=max(0.,dot(N,vec3(.72,.15,.46)));
 vec3 shadow=vec3(.028,.018,.079);
 vec3 cool=vec3(.24,.17,.57);
 vec3 coat=mix(shadow,cool,facet*.73);
 float energy=max(strata*.58,side*.44+fractal*.17);
 coat=mix(coat,mix(vec3(.29,.145,.83),vec3(.54,.30,.97),diffuse),energy*(.66+.23*ignition+.18*settle));
 gl_FragColor=vec4(coat,1.);
 #include <colorspace_fragment>
}
`;
const goldFrag = `
uniform float clock,motion,ignition,settle,lod,px;
varying vec3 fn;
varying vec3 positionLocal;
varying vec2 tex;
varying float br;
void main(){
 vec3 N=normalize(fn);
 float diffuse=clamp(dot(N,normalize(vec3(-.46,.75,-.33))),0.,1.);
 float spec=pow(max(0.,dot(N,normalize(vec3(-.09,.98,.18)))),6.);
 float engraving=pow(.5+.5*cos(43.*tex.x+18.*tex.y+2.*sin(18.*tex.y)),4.)*lod;
 vec3 c=mix(vec3(.11,.050,.016),vec3(.74,.37,.09),.20+.80*diffuse);
 c=mix(c,vec3(.99,.88,.57),.48*spec+.25*engraving*diffuse);
 gl_FragColor=vec4(c*(.89+.10*ignition+.06*settle),1.);
 #include <colorspace_fragment>
}
`;
const featherFrag = `
uniform float clock,motion,ignition,settle,lod,px;
varying vec3 fn;
varying vec3 positionLocal;
varying vec2 tex;
varying float br;
void main(){
 vec3 N=normalize(fn);
 float side=(tex.x-.5)*2.;
 float root=1.-smoothstep(0.,.26,tex.y);
 float tip=smoothstep(.53,1.,tex.y);
 float spine=exp(-pow(side/(.075+.05*(1.-lod)),2.));
 float darkOutline=smoothstep(.75,1.,abs(side)+.10*tip);
 float etch=pow(.5+.5*cos(106.*tex.y-16.*abs(side)+9.*pow(abs(side),1.25)),6.);
 float seams=etch*(.29+.42*lod)*(1.-tip)*smoothstep(.05,.46,abs(side));
 float lambert=clamp(dot(N,normalize(vec3(-.39,.86,-.29))),0.,1.);
 float beam=pow(.5+.5*sin(8.*tex.y+.45*br-1.0*clock),4.);
 float metal=clamp(.19+.52*lambert+.22*spine+.25*tip+.24*seams+.13*beam-.36*root,0.,1.);
 vec3 c=mix(vec3(.12,.067,.028),vec3(.97,.79,.43),metal);
 c=mix(c,vec3(.97,.94,.76),pow(metal,3.)*.66);
 c=mix(c,vec3(.16,.095,.044),darkOutline*.51);
 c+=vec3(.075,.067,.041)*(ignition+settle*.81)*beam;
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}
`;
function instance(group, geo, frag, max) {
    const mat = new THREE.ShaderMaterial({ uniforms: uniformMotion(), vertexShader: commonInstanced, fragmentShader: frag, side: THREE.DoubleSide, toneMapped: false });
    const m = new THREE.InstancedMesh(geo, mat, max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    group.add(m);
    return { m, mat, geo };
}
const dustVertex = `
attribute float key;
uniform float clock,lod,motion,ignition,settle,px;
varying float showPoint;
varying float phase;
void main(){
 float a=position.x+(clock*(.28+key*.69))+.19*sin(clock*.5+key*8.);
 float r=position.z+.1*sin(key*6.28-clock*.32);
 vec3 q=vec3(cos(a)*r,position.y+.09*sin(clock*.71+key*10.),sin(a)*r);
 phase=fract(clock*.36+key*2.3);
 showPoint=(.19+.57*sin(phase*3.14159265))*smoothstep(.84,1.16,r)*smoothstep(.25,.55,lod);
 gl_PointSize=clamp(px*.14,1.5,4.4)*(1.+.34*ignition+.4*settle)*(.66+key*.34);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
}
`;
const dustFrag = `
varying float showPoint,phase;
void main(){
 vec2 d=abs(gl_PointCoord-.5)*2.;
 float a=1.-smoothstep(.34,1.,d.x*.84+d.y);
 if(a<.03)discard;
 gl_FragColor=vec4(mix(vec3(.30,.21,.76),vec3(.63,.53,1.),phase),showPoint*a);
 #include <colorspace_fragment>
}
`;
function dust(group) {
    const count = 26;
    const positions = new Float32Array(count * 3), keys = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const k = ((i * 19) % 29) / 29, j = ((i * 17) % 27) / 27;
        positions[3 * i] = i * 2.399963;
        positions[3 * i + 1] = .11 + .32 * k;
        positions[3 * i + 2] = 1.20 + .82 * j;
        keys[i] = k;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('key', new THREE.BufferAttribute(keys, 1));
    const mat = new THREE.ShaderMaterial({ uniforms: uniformMotion(), vertexShader: dustVertex, fragmentShader: dustFrag, transparent: true, depthWrite: false, toneMapped: false });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = 12;
    points.frustumCulled = false;
    group.add(points);
    return { geo, mat, points };
}
function shardGeo() {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const p = geo.getAttribute('position'), uv = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        p.setXYZ(i, x * (1. + .19 * z) + .27 * y, y * (1. + .23 * x), z + .21 * x * x - .13 * y);
        uv.setXY(i, .5 + .43 * (x + .16 * y), .5 + .43 * (z - .31 * y));
    }
    geo.computeVertexNormals();
    return geo;
}
function faithJewel() {
    // Custom reliquary, 2 shoulders and a bevel, no circular ornament.
    const geo = new THREE.LatheGeometry([
        new THREE.Vector2(0, -1.03), new THREE.Vector2(.29, -.74), new THREE.Vector2(.43, -.29),
        new THREE.Vector2(.67, -.08), new THREE.Vector2(.67, .12), new THREE.Vector2(.37, .40),
        new THREE.Vector2(.29, .58), new THREE.Vector2(.40, .73), new THREE.Vector2(0, 1.13)
    ], 6);
    return geo;
}
function featherGeo() {
    // Author a curved, ribbed shaft with narrowing adjacent vanes. An actual curved surface,
    // instanced onto independent feather roots, rather than a wing-shaped planar cutout.
    const u = [-1, -.68, -.34, 0, .34, .68, 1];
    const n = 15, V = [], UV = [], I = [];
    for (let k = 0; k <= n; k++) {
        const t = k / n, taper = Math.max(.018, Math.pow(Math.sin(Math.PI * t), .78)) * (1.18 - .55 * t);
        const rip = .97 + .026 * Math.sin(66. * t) + .015 * Math.sin(124.7 * t);
        for (let j = 0; j < u.length; j++) {
            const s = u[j], bend = (.095 * Math.sin(t * 2.85) - .025 * t) * t;
            const x = s * taper * .25 * rip + bend, z = t;
            const y = .10 * Math.sin(t * 2.75) - .046 * t + .10 * t * t - .065 * s * s * taper + .016 * Math.sin(11. * t) * Math.abs(s) * taper;
            V.push(x, y, z);
            UV.push(.5 + s * .5, t);
            if (k < n && j < u.length - 1) {
                const a = k * u.length + j, b = a + u.length;
                I.push(a, b, a + 1, b, b + 1, a + 1);
            }
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    geo.setIndex(I);
    geo.computeVertexNormals();
    return geo;
}
function finish(group, items) {
    for (const child of group.children)
        if (child instanceof THREE.InstancedMesh)
            child.dispose();
    group.clear();
    for (const { geo, mat } of items) {
        geo.dispose();
        mat.dispose();
    }
}
export function createDark61() {
    const group = new THREE.Group();
    group.name = 'V6.1 • Deep-field accretion';
    const current = floor(group, darkGround);
    const debris = instance(group, shardGeo(), rockFrag, 15);
    const glints = dust(group);
    const tmp = new THREE.Object3D();
    let disposed = false;
    return { group, update(f) {
            if (disposed)
                return;
            const t = f.reduced ? 0 : f.time, m = sat(f.speed), pan = f.reduced ? 0 : m * .30, flare = f.reduced ? 0 : sat(f.start) * .08 + sat(f.stop) * .045;
            fill(current.mat, f);
            fill(debris.mat, f);
            fill(glints.mat, f);
            const b = sat(f.lod);
            group.rotation.y = .23 + f.heading * .18 * pan;
            debris.m.count = 7 + Math.ceil(b * 8);
            for (let i = 0; i < debris.m.count; i++) {
                const k = ((i * 23 + 14) % 31) / 31, j = ((i * 17 + 2) % 29) / 29, ch = i % 3;
                const a = i * 2.399963 + t * (.20 + .20 * k) + .21 * Math.sin(t * .69 + k * 9.);
                const ar = i < 6 ? 1.38 + ch * .275 + j * .04 : 1.28 + .67 * j;
                const y = .16 + .62 * k + .095 * Math.sin(t * .67 + i) + .09 * (f.reduced ? 0 : sat(f.stop));
                const size = i < 7 ? mix(.24, .31, j) : mix(.068, .165, j) * (.76 + .24 * b) * Math.max(.002, sat(b * 8 - (i - 7)));
                const r = Math.min(2.23 - size * 1.50, ar + .12 * Math.sin(t * .58 + k * 7.) + flare);
                tmp.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
                tmp.rotation.set(k * 7.1 + t * .61, a * .93 + t * .22, j * 3.7 - t * .39);
                tmp.scale.set(size * (.88 + .20 * k), size * (.84 + j * .55), size * (.61 + .28 * j));
                tmp.updateMatrix();
                debris.m.setMatrixAt(i, tmp.matrix);
            }
            debris.m.instanceMatrix.needsUpdate = true;
            glints.points.visible = b > .25 && !f.reduced;
            glints.geo.setDrawRange(0, Math.round(mix(8, 26, b)));
        }, dispose() { if (!disposed) {
            disposed = true;
            finish(group, [current, debris, glints]);
        } } };
}
const featherLayout = [
    [1.01, -.63, 1.12, 2.062, .54], [1.04, -.55, 1.10, 1.92, .56], [1.10, -.44, 1.02, 1.75, .52],
    [1.13, -.34, .99, 1.58, .48], [1.12, -.20, .95, 1.46, .44], [1.05, -.08, .96, 1.38, .40],
    [1.02, .04, .86, 1.17, .37], [.99, .18, .79, 1.05, .34], [.98, .33, .74, .92, .29],
    [.98, .44, .60, .81, .24], [1.02, .52, .45, .61, .20],
    [1.01, -.51, .60, 1.91, .66], [1.04, -.36, .63, 1.63, .65], [1.07, -.20, .58, 1.45, .62],
    [1.06, -.035, .52, 1.30, .58], [1.01, .14, .48, 1.07, .53], [1.00, .31, .36, 1.03, .47]
];
export function createDivine61() {
    const group = new THREE.Group();
    group.name = 'V6.1 • Celestial herald';
    const ground = floor(group, divineGround);
    const wings = instance(group, featherGeo(), featherFrag, 2 * featherLayout.length);
    const gems = instance(group, faithJewel(), goldFrag, 6);
    const tmp = new THREE.Object3D();
    let disposed = false;
    return { group, update(f) {
            if (disposed)
                return;
            const t = f.reduced ? 0 : f.time, l = sat(f.lod), move = f.reduced ? 0 : sat(f.speed), opening = f.reduced ? 0 : sat(f.start), landing = f.reduced ? 0 : sat(f.stop);
            fill(ground.mat, f);
            fill(wings.mat, f);
            fill(gems.mat, f);
            // Keep the wings optically spread on the live vertical view, not hidden edge-on on turns.
            group.rotation.y = .18 + Math.sin(f.heading) * move * .18;
            const feathers = 11 + Math.ceil(l * (featherLayout.length - 11));
            wings.m.count = 2 * feathers;
            for (let i = 0; i < feathers; i++) {
                const [x, z, len, angle, y] = featherLayout[i];
                const fanning = Math.sin(t * 1.30 - i * .135) * (.10 + .26 * move);
                for (let pair = 0; pair < 2; pair++) {
                    const side = pair === 0 ? 1 : -1;
                    const pulse = .038 * Math.sin(t * 1.51 + i * .21 + pair * .64);
                    const rx = x + .024 * pulse + .032 * opening, rz = z + fanning * .07, twist = angle + fanning * .18 + .102 * opening - .12 * landing;
                    const dot = rx * Math.sin(twist) + rz * Math.cos(twist);
                    const lengthCap = Math.sqrt(Math.max(0, dot * dot + 2.17 * 2.17 - rx * rx - rz * rz)) - dot;
                    tmp.position.set(side * rx, y + pulse + .07 * landing, rz);
                    tmp.rotation.set(-.07 + fanning * .25 - .16 * opening, side * twist, -.13 * side + side * fanning * .32);
                    const width = (i < 11 ? .94 : .87) * mix(1.15, 1, l);
                    const reveal = i < 11 ? 1 : Math.max(.002, sat(l * (featherLayout.length - 11) - (i - 11)));
                    tmp.scale.set(width * reveal, .68 * reveal, Math.min(lengthCap, len * (1. + .025 * opening)) * reveal);
                    tmp.updateMatrix();
                    wings.m.setMatrixAt(i * 2 + pair, tmp.matrix);
                }
            }
            wings.m.instanceMatrix.needsUpdate = true;
            gems.m.count = l > .5 ? 6 : 4;
            for (let i = 0; i < gems.m.count; i++) {
                const side = i % 2 === 0 ? 1 : -1, j = Math.floor(i / 2);
                const z = j === 0 ? -1.039 : j === 1 ? 1.02 : -.19, x = j === 2 ? 1.90 : j === 1 ? .76 : .74;
                const s = j === 0 ? .19 : j === 1 ? .154 : .112 * Math.max(.002, sat((l - .5) * 4));
                tmp.position.set(side * (x + .035 * Math.sin(t * 1.28 + j * 1.7)), .43 + .16 * j + .12 * Math.sin(t * 1.15 + i * .84) + .12 * landing, z + .055 * Math.sin(t * .79 + i * .53));
                tmp.rotation.set(.29 + Math.sin(t * .55 + i) * .16, t * (.55 + .06 * j) + i * .8, .30 * side);
                tmp.scale.set(s * .85, s * 1.40, s * .85);
                tmp.updateMatrix();
                gems.m.setMatrixAt(i, tmp.matrix);
            }
            gems.m.instanceMatrix.needsUpdate = true;
        }, dispose() { if (!disposed) {
            disposed = true;
            finish(group, [ground, wings, gems]);
        } } };
}
