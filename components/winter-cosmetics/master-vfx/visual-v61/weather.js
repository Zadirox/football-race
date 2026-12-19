import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, Group, LinearFilter, Mesh, Points, RGBAFormat, ShaderMaterial, UnsignedByteType, } from 'three';
const sat = (x) => Math.max(0, Math.min(1, x));
const hash = (n) => { const a = Math.sin(n * 127.1 + 41.83) * 43758.5453; return a - Math.floor(a); };
const smooth = (a, b, x) => { const z = sat((x - a) / (b - a)); return z * z * (3 - 2 * z); };
function grid(x, y, seed) {
    const i = Math.floor(x), j = Math.floor(y), p = smooth(0, 1, x - i), q = smooth(0, 1, y - j);
    const at = (a, b) => hash(a * 17.61 + b * 53.7 + seed * 3.1);
    const a = at(i, j) * (1 - p) + at(i + 1, j) * p, b = at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p;
    return a * (1 - q) + b * q;
}
/** Original deterministic linear masks, no files or HTTP: brushed silk grain, silk-wide
 * opacity channels + shadow/cat's-paw height for atmospheric cells. */
function paintedAtlas(kind) {
    const w = 256, h = 96, data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const u = x / (w - 1), v = y / (h - 1), k = 4 * (x + y * w);
            if (kind === 'silk') {
                const curl = .075 * Math.sin(u * 19 + v * 5) + .055 * Math.cos(u * 49 - v * 3.4);
                const soft = .53 * grid(u * 10, v * 3, 11) + .29 * grid(u * 27, v * 4, 2) + .18 * grid(u * 55, v * 6, 7);
                const fibers = .54 * grid((u + curl * .24) * 145, v * 1.6, 5) + .26 * grid((u + curl * -.14) * 82, v * 3, 7) + .20 * grid(u * 41, v * 12, 4);
                const crepe = .58 * grid(u * 39, v * 9, 13) + .42 * grid(u * 105, v * 17, 23);
                data[k] = Math.round(soft * 255);
                data[k + 1] = Math.round(fibers * 255);
                data[k + 2] = Math.round(crepe * 255);
            }
            else {
                const a = grid(u * 5.2, v * 3.6, 82), b = grid(u * 11 + grid(u * 3.9, v * 5.1, 1) * 2.1, v * 7.7, 62);
                const fine = grid(u * 26, v * 15, 61) * .71 + grid(u * 54, v * 36, 33) * .29;
                const storm = .53 * a + .33 * b + .14 * fine;
                data[k] = Math.round(storm * 255);
                data[k + 1] = Math.round((.57 * b + .43 * fine) * 255);
                data[k + 2] = Math.round(fine * 255);
            }
            data[k + 3] = 255;
        }
    const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
    t.name = 'V6.1 • ' + kind + ' • original procedural paint masks';
    t.minFilter = t.magFilter = LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
}
const textures = new Map();
function acquireTexture(kind) {
    const cached = textures.get(kind) ?? { texture: paintedAtlas(kind), refs: 0 };
    if (!cached.refs)
        textures.set(kind, cached);
    cached.refs++;
    let released = false;
    return { texture: cached.texture, release() {
            if (released)
                return;
            released = true;
            if (--cached.refs === 0) {
                textures.delete(kind);
                cached.texture.dispose();
            }
        } };
}
const sharedUniforms = () => ({
    uT: { value: 0 }, uLod: { value: 0 }, uSize: { value: 16 }, uBurst: { value: 0 },
    uSettle: { value: 0 }, uReduced: { value: 0 }, uFlow: { value: 0 }, uHeading: { value: 0 },
});
function set(u, f) {
    u.uT.value = f.reduced ? .32 : f.time;
    u.uLod.value = sat(f.lod);
    u.uSize.value = Math.max(2, f.px);
    u.uBurst.value = f.reduced ? .15 * sat(f.start) : sat(f.start);
    u.uSettle.value = f.reduced ? .15 * sat(f.stop) : sat(f.stop);
    u.uReduced.value = f.reduced ? 1 : 0;
    u.uFlow.value = f.reduced ? 0 : sat(f.speed);
    u.uHeading.value = f.heading;
}
const geometry = (p, uv, info, ix) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 4));
    if (ix)
        g.setIndex(ix);
    return g;
};
const colorOutput = '#include <colorspace_fragment>';
const transparent = { transparent: true, depthWrite: false, depthTest: true, toneMapped: false };
const angles = [
    [3.49, 2.60, 1.44, .018], [.61, 2.00, 1.51, -.035], [4.16, 1.27, 1.96, .17],
];
const auroraVS = `
 attribute vec4 aInfo;
 uniform float uT,uSize,uLod,uFlow,uBurst,uSettle,uHeading;
 varying vec2 vUV;
 varying vec3 vFilm;
 void main(){
  float s=uv.x,w=uv.y,tag=aInfo.w;
  float t=uT*(.68+.26*uFlow);
  float headingInfluence=.072*sin(uHeading-aInfo.x)*uFlow;
  float stroke=pow(max(0.,sin(s*3.14159265)),.61);
  float drive=uBurst*.084+uSettle*.039;
  float fold=sin(s*13.7-t*.92+tag*2.7)*.078+sin(s*29.+t*.70+tag*1.7)*.041;
  float a=aInfo.x+s*aInfo.y+headingInfluence+
    (.09*sin(s*7.+t*.72+tag)+.17*fold)*stroke+w*(.19*fold+(tag<.5?.22:-.13))*stroke;
  float shape=sin(s*6.28+.9+tag)*.076+sin(s*13.4-1.6+tag*2.)*.025;
  float band=mix(.68,.69,smoothstep(8.,29.,uSize))*stroke;
  float outer=.62+(.38*pow(max(0.,sin(s*11.3-t*.56+tag*2.)),2.));
  float r=aInfo.z+shape+(w-.25)*band*outer+fold*(.52+.62*w)+drive*w;
  if(tag>1.5)r+=.076*sin(s*9.5-t*.68);
  r=clamp(r,1.14,2.245);
  vec3 p=vec3(cos(a)*r,.063+aInfo.w*.009+w*(.39+.40*stroke)+fold*.32,sin(a)*r);
  vUV=uv;vFilm=vec3(stroke,fold,tag);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const auroraFS = `
 uniform sampler2D uPaint;
 uniform float uT,uSize,uLod,uBurst,uSettle;
 varying vec2 vUV;
 varying vec3 vFilm;
 void main(){
  float s=vUV.x,h=vUV.y,tag=vFilm.z;
  float roll=uT*.39;
  float far=1.-smoothstep(8.,25.,uSize);
  float ends=smoothstep(.018,.19,s)*(1.-smoothstep(.76,.985,s));
  vec2 warp=vec2(fract(.88*s+.061*sin(6.283*s+.41*roll+tag)+tag*.187),clamp(.05+h*.88,.005,.995));
  vec3 d=texture2D(uPaint,warp).rgb;
  vec3 silky=texture2D(uPaint,vec2(fract(warp.x*.79+.07+.033*sin(roll+s*9.)),clamp(.81-h*.57,.005,.995))).rgb;
  float fibers=smoothstep(.19,.85,d.g*.82+silky.g*.20)*(.47+.53*d.r);
  float wisps=.57+.43*pow(max(0.,.5+.5*sin(s*31.4-roll*1.36+d.r*4.9)),1.6);
  float toe=.15+.11*silky.r+.045*sin(s*12.6-roll)+.14*vFilm.y;
  float peak=toe+( .87+.27*sin(s*12.6-roll*.76+tag))*fibers;
  float filament=smoothstep(0.,.10,h)*(1.-smoothstep(peak,peak+.25,h));
  float silk=smoothstep(.01,.19,h)*(1.-smoothstep(.54,.995,h))*(.44+.56*fibers);
  float under=smoothstep(.004,.071,h)*(1.-smoothstep(.79,.997,h));
  float drape=(silk*.87+filament*.59*wisps)*(1.-.20*far)+under*.25*far;
  float phase=smoothstep(-.74,.84,sin(s*8.6+tag*2.21-roll*.52)*.69+(d.r-.53)*.76+h*.94-.31);
  vec3 mint=vec3(.090,.89,.54),marine=vec3(.032,.64,.91),violet=vec3(.31,.102,.75);
  vec3 ink=mix(mint,marine,phase);
  ink=mix(ink,violet,smoothstep(.40,.98,h+.29*silky.r)*(.27+.66*phase));
  float pale=exp(-abs(h-toe)*10.)*wisps*(.41+.59*silky.b);
  vec3 core=mix(ink,vec3(.55,1.,.88),pale*(.46+.33*uBurst));
  float strength=ends*(tag>1.5?.55:1.)*(.94+.19*uBurst+.14*uSettle);
  float vivid=drape*strength;
  float deep=under*ends*(.20+.13*far)*(tag>1.5?.38:1.);
  float a=min(.82,vivid*.73+deep);
  vec3 rgb=(core*vivid*.73+vec3(.007,.045,.086)*deep)/max(.001,a);
  if(a<.009)discard;
  gl_FragColor=vec4(rgb,a);
  ${colorOutput}
 }`;
function silkGeometry() {
    const p = [], uv = [], meta = [], ix = [];
    const N = 46, M = 5;
    for (const [j, g] of angles.entries()) {
        const base = p.length / 3;
        for (let i = 0; i <= N; i++)
            for (let k = 0; k <= M; k++) {
                p.push(0, 0, 0);
                uv.push(i / N, k / M);
                meta.push(g[0] + g[3], g[1], g[2], j);
            }
        for (let i = 0; i < N; i++)
            for (let k = 0; k < M; k++) {
                const a = base + i * (M + 1) + k, b = a + M + 1;
                ix.push(a, b, a + 1, b, b + 1, a + 1);
            }
    }
    return geometry(p, uv, meta, ix);
}
const moteVS = `
 attribute vec4 aInfo;
 uniform float uT,uSize,uLod,uBurst,uSettle,uKind,uReduced;
 varying float vAlpha,vSalt,vTwist;
 void main(){
  float chance=aInfo.x,salt=aInfo.y;
  float cycle=fract(chance+uT*(.23+salt*.17+(uKind>.5?.34:0.)));
  float theta=aInfo.z+(cycle-.5)*aInfo.w;
  float r=(uKind>.5?1.365:1.425)+chance*.49+(.105+.118*uBurst)*sin(cycle*3.14159);
  vec3 p=vec3(cos(theta)*r,.1+cycle*(.38+.23*(1.-uKind)),sin(theta)*r);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  gl_PointSize=clamp((.9+uSize*.068)*(1.+.39*salt+uBurst*.20),1.24,5.4);
  vAlpha=smoothstep(.01,.20,cycle)*(1.-smoothstep(.46,1.,cycle))*(.41+.38*salt)*
    (.62+.21*uBurst+.17*uSettle)*(1.-uReduced*.52);
  vSalt=salt;vTwist=theta+cycle*2.9;
 }`;
const moteFS = `
 uniform float uKind;
 varying float vAlpha,vSalt,vTwist;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float cir=dot(p,p);
  vec2 n=vec2(cos(vTwist),sin(vTwist));
  vec2 q=vec2(dot(p,n),dot(p,vec2(-n.y,n.x)));
  float star=exp(-dot(q*q,vec2(4.,15.)));
  float core=exp(-cir*7.);
  float alpha=max(core,star*.73)*vAlpha*(1.-smoothstep(.57,1.,cir));
  vec3 col=uKind>.5?mix(vec3(.25,.62,1.),vec3(.85,.89,1.),vSalt):mix(vec3(.20,.89,.85),vec3(.66,1.,.81),vSalt);
  if(alpha<.012)discard;
  gl_FragColor=vec4(col,alpha);
  ${colorOutput}
 }`;
function motes(parent, u, isStorm) {
    const N = isStorm ? 25 : 32, p = [], m = [];
    for (let i = 0; i < N; i++) {
        const wing = angles[i % 2], s = hash(81 + i * 2.7);
        const center = isStorm ? (i % 2 === 0 ? 4.12 : .64) : wing[0] + .06;
        m.push(hash(i * 7.1 + 4.), hash(i * 4.29 + 97), center + (isStorm ? 1.21 : wing[1] - .12) * s, (.25 + hash(i + 37) * .68) * (isStorm ? 1.4 : 1.));
        p.push(0, 0, 0);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute('aInfo', new BufferAttribute(new Float32Array(m), 4));
    const mat = new ShaderMaterial({ uniforms: { ...u, uKind: { value: isStorm ? 1 : 0 } }, vertexShader: moteVS, fragmentShader: moteFS, ...transparent });
    const points = new Points(g, mat);
    points.frustumCulled = false;
    points.renderOrder = 33;
    parent.add(points);
    return {
        update(f) { const n = f.reduced ? 0 : Math.round(smooth(8, 19, f.px) * (7 + sat(f.lod) * (N - 7))); g.setDrawRange(0, n); points.visible = n > 0; },
        dispose() { parent.remove(points); g.dispose(); mat.dispose(); },
    };
}
export function createAurora61() {
    const group = new Group(), u = sharedUniforms(), tex = acquireTexture('silk'), g = silkGeometry();
    group.name = '01 • Полярное сияние / открытые полотна';
    const mat = new ShaderMaterial({ uniforms: { ...u, uPaint: { value: tex.texture } }, vertexShader: auroraVS, fragmentShader: auroraFS, side: DoubleSide, forceSinglePass: true, ...transparent });
    const mesh = new Mesh(g, mat);
    mesh.name = 'Полярное сияние • шёлк, складки, пряди';
    mesh.frustumCulled = false;
    mesh.renderOrder = 30;
    group.add(mesh);
    const spark = motes(group, u, false);
    return { group, update(f) { set(u, f); spark.update(f); }, dispose() { spark.dispose(); group.remove(mesh); g.dispose(); mat.dispose(); tex.release(); } };
}
const cloudVS = `
 attribute vec4 aInfo;
 uniform float uT,uFlow,uBurst,uSettle,uSize;
 varying vec2 vUV,vWorld;
 varying vec4 vCell;
 void main(){
  float phase=uT*.28+aInfo.z*.83;
  vec2 p=position.xz;
  p+=vec2(.038*sin(phase+.31),.051*cos(phase+.81));
  p+=(uv-.5)*(.16*uBurst+.08*uSettle+.045*sin(phase*1.33));
  vUV=uv;vWorld=p;vCell=aInfo;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,position.y,p.y,1.);
 }`;
const cloudsFS = `
 uniform sampler2D uPaint;
 uniform float uT,uLod,uBurst,uSettle,uSize,uReduced;
 varying vec2 vUV,vWorld;
 varying vec4 vCell;
 float lobe(vec2 p,vec2 at,vec2 size){vec2 z=(p-at)/size;return 1.-smoothstep(.42,1.04,dot(z,z));}
 void main(){
  float r=length(vWorld),fence=smoothstep(1.11,1.24,r)*(1.-smoothstep(2.06,2.245,r));
  if(fence<.006)discard;
  vec2 q=vUV*2.-1.;
  float close=smoothstep(10.,28.,uSize);
  float bounds=(1.-smoothstep(.86,1.,max(abs(q.x),abs(q.y))));
  float t=uT*.118;
  vec2 direction=vec2(sin(t+vCell.z),cos(t+vCell.z));
  vec2 drift=.035*direction;
  vec3 n=texture2D(uPaint,clamp(vec2(.12, .16)+vUV*vec2(.76,.62)+drift,0.,1.)).rgb;
  vec3 finer=texture2D(uPaint,clamp(vec2(.71,.12)+vUV*vec2(-.49,.72)-drift*.51,0.,1.)).rgb;
  vec2 adv=q+vec2(n.r-.48,finer.r-.46)*(.71+.21*close);
  float base=lobe(adv,vec2(-.10,.09),vec2(.85,.43))*.94;
  float crown=lobe(adv,vec2(-.27,-.28),vec2(.61,.50))*.80;
  float tail=lobe(adv,vec2(.46,-.08),vec2(.50,.37))*.65;
  float low=lobe(adv,vec2(.03,.41),vec2(.69,.42))*.62;
  float form=max(max(base,crown),max(tail,low));
  float turbulence=.61*n.r+.25*finer.g+.14*n.g;
  float density=smoothstep(.13,.56,form*(.71+turbulence*.54))*bounds*fence;
  float relief=smoothstep(.20,.86,(.66*n.g+.34*finer.r)+.16*adv.y+.08*adv.x);
  float split=.54+.46*sin(uT*1.28+vCell.z*2.97);
  float between=1.-smoothstep(.21,.60,abs(adv.x*.73-adv.y*.32+.10*sin(adv.y*9.+vCell.z)+n.r*.21));
  float charge=between*between*(.70+.30*finer.g)*(.082+.12*split+.19*uBurst+.10*uSettle);
  charge*=1.-uReduced*.48;
  vec3 lead=vec3(.015,.026,.057),shadow=vec3(.031,.063,.133),rim=vec3(.073,.18,.38);
  vec3 rgb=mix(lead,shadow,relief);
  rgb=mix(rgb,rim,pow(relief,3.8)*.70)+charge*vec3(.21,.60,1.);
  float alpha=density*(vCell.w*.84+.09*split)*(1.-.04*close);
  if(alpha<.009)discard;
  gl_FragColor=vec4(rgb,min(.77,alpha));
  ${colorOutput}
 }`;
function cloudGeometry() {
    const p = [], uv = [], meta = [], ix = [];
    const cells = [
        // x,z, angle, width, length, elevation, opacity
        [-1.25, -.89, .59, 1.37, .86, .12, .87],
        [1.32, .81, -.65, 1.21, .85, .138, .96],
        [.92, -1.29, -.40, 1.21, .69, .095, .64],
        [-.63, 1.49, -.35, .86, .60, .096, .60],
    ];
    for (const [j, [x, z, a, w, h, y, alpha]] of cells.entries()) {
        const start = p.length / 3, c = Math.cos(a), s = Math.sin(a);
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
            const dx = (u - .5) * w, dz = (v - .5) * h;
            p.push(x + dx * c - dz * s, y, z + dx * s + dz * c);
            uv.push(u, v);
            meta.push(x, z, j + 1, alpha);
        }
        ix.push(start, start + 2, start + 1, start, start + 3, start + 2);
    }
    return geometry(p, uv, meta, ix);
}
function narrowed(p) { return { ...p, r: Math.max(1.22, Math.min(2.162, p.r)) }; }
const cart = (p) => ({ x: Math.cos(p.a) * p.r, y: p.y, z: Math.sin(p.a) * p.r });
/** Midpoint displacement generates parent leaders and tree forks. One fixed topology
 * per arc, no per-frame mesh creation and no scheduled all-screen flashes. */
function forkPath(a, b, n, seed, jitter) {
    const run = [a, b];
    for (let level = 0; level < n; level++) {
        const next = [run[0]], scale = jitter * Math.pow(.55, level);
        for (let i = 1; i < run.length; i++) {
            const l = run[i - 1], r = run[i], v = seed + i * .781 + level * 52.73;
            next.push(narrowed({
                a: (l.a + r.a) * .5 + (hash(v) - .5) * scale * .78,
                r: (l.r + r.r) * .5 + (hash(v + 8.78) - .5) * scale,
                y: (l.y + r.y) * .5 + (hash(v + 129) - .5) * scale * .68,
                s: (l.s + r.s) * .5
            }), r);
        }
        run.splice(0, run.length, ...next);
    }
    return run;
}
function arcGeometry() {
    const p = [], uv = [], meta = [], next = [], ix = [];
    const arc = (a, phase, weight, twist) => {
        const xyz = a.map(cart), o = p.length / 3;
        for (let j = 0; j < a.length; j++) {
            const c = xyz[j], pre = xyz[Math.max(0, j - 1)], following = xyz[Math.min(xyz.length - 1, j + 1)];
            const width = weight * (.88 + .20 * hash(twist + j * 6.17)) * (.45 + .55 * Math.sin(Math.PI * (.1 + .77 * j / (a.length - 1))));
            for (const side of [0, 1]) {
                p.push(c.x, c.y, c.z);
                uv.push(a[j].s, side);
                meta.push(phase, width, twist, weight);
                next.push(following.x - pre.x, following.z - pre.z);
            }
            if (j) {
                const k = o + j * 2;
                ix.push(k - 2, k, k - 1, k, k + 1, k - 1);
            }
        }
    };
    const schedule = [
        [3.90, .92, 1.82, 1.45, .08, 17.2], [.53, 1.06, 1.53, 1.98, .49, 57.2],
        [5.10, .64, 1.97, 1.50, .68, 72.0], [2.12, .50, 1.97, 1.48, .29, 39.9],
        [4.15, -.85, 1.44, 1.98, .78, 11.3], [.77, -.88, 1.91, 1.38, .19, 73.8]
    ];
    for (const [a, sw, r1, r2, phase, id] of schedule) {
        const A = { a, r: r1, y: .32 + .13 * hash(id), s: 0 }, B = { a: a + sw, r: r2, y: .29 + .14 * hash(id + 17), s: 1 };
        const tree = forkPath(A, B, 4, id, .42);
        arc(tree, phase, .99, id);
        for (const [k, n] of [3, 6, 9, 12].entries()) {
            const split = tree[n], direction = k % 2 === 0 ? -1 : 1, salt = id + k * 7.12;
            const far = narrowed({ a: split.a + Math.sign(sw) * (.13 + .27 * hash(salt)) * direction,
                r: split.r + direction * (.19 + .23 * hash(salt + 1)), y: split.y + .055 + .08 * hash(salt + 10), s: Math.min(1, split.s + .23 + .14 * hash(salt + 7)) });
            const branch = forkPath(split, far, 3, salt, .25);
            arc(branch, phase, .55 * k * .01 + .54, salt);
            if (k % 2 === 0) {
                const small = branch[3], end = narrowed({ a: small.a - .11 * Math.sign(sw), r: small.r + .17 * direction, y: small.y - .04, s: Math.min(1, small.s + .17) });
                arc(forkPath(small, end, 2, salt + 8.2, .12), phase, .29, salt + 22.);
            }
        }
    }
    const g = geometry(p, uv, meta, ix);
    g.setAttribute('aDir', new BufferAttribute(new Float32Array(next), 2));
    return g;
}
const arcVS = `
 attribute vec4 aInfo;
 attribute vec2 aDir;
 uniform float uT,uSize,uLod,uFlow,uBurst;
 varying vec2 vUV;
 varying vec4 vArc;
 void main(){
  vec3 p=position;
  float drift=.022*sin(uT*1.6+position.x*5.+aInfo.x*11.)+.022*uFlow;
  p.xz*=1.+drift*(.49+.51*aInfo.w);
  p.y+=.023*sin(uT+aInfo.x*8.1+uv.x*2.9);
  vec2 side=normalize(vec2(-aDir.y,aDir.x)+vec2(.0001));
  float base=(.065+.031*uBurst)*(aInfo.y*.59+.41);
  float px=max(4.,uSize);
  float minWidth=(1.61+.28*aInfo.w)/px;
  float w=max(base,minWidth);
  p.xz+=side*(uv.y-.5)*2.*w;
  float rad=length(p.xz);
  p.xz*=clamp(rad,1.105,2.245)/max(.1,rad);
  vUV=uv;vArc=aInfo;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const arcFS = `
 uniform float uT,uSize,uLod,uBurst,uSettle,uReduced;
 varying vec2 vUV;
 varying vec4 vArc;
 void main(){
  float t=fract(uT*.302+vArc.x);
  // Long rounded pulse, no instantaneous white flash. Different local arcs peak separately.
  float envelope=smoothstep(.02,.17,t)*(1.-smoothstep(.25,.63,t));
  float passing=smoothstep(.02,.29,t-vUV.x*.083)*(1.-smoothstep(.29,.64,t-vUV.x*.047));
  float rest=.085+.093*uBurst+.096*uSettle;
  float power=max(rest,envelope*(.68+.46*passing));
  if(uReduced>.5)power=.23+.17*smoothstep(.48,.99,vArc.w);
  float minor=smoothstep(.32,.68,vArc.w);
  float far=1.-smoothstep(8.,23.,uSize);
  float crossFade=mix(.41,1.,minor)*mix(.79,1.,1.-far);
  float x=abs(vUV.y-.5)*2.;
  float edge=smoothstep(.89,1.,x);
  float plasma=exp(-x*x*7.4),faint=exp(-x*x*3.85);
  float core=exp(-x*x*24.);
  float n=.5+.5*sin(vUV.x*49.7+uT*3.7+vArc.z);
  float tears=mix(.67,1.,n)*(1.-.41*smoothstep(.74,1.,vUV.x));
  float a=(faint*.35+plasma*.41+core*.53)*(1.-edge)*power*tears*crossFade;
  vec3 insulator=vec3(.051,.14,.53),neon=vec3(.22,.67,1.),white=vec3(.93,.98,1.);
  vec3 col=mix(insulator,neon,plasma*.84);
  col=mix(col,white,core*(.65+.24*n));
  if(a<.013)discard;
  gl_FragColor=vec4(col,min(.79,a));
  ${colorOutput}
 }`;
export function createStorm61() {
    const group = new Group(), u = sharedUniforms(), tex = acquireTexture('storm');
    group.name = '04 • Грозовой фронт / заряженные кучевые облака';
    const cloud = cloudGeometry(), branches = arcGeometry();
    const cm = new ShaderMaterial({ uniforms: { ...u, uPaint: { value: tex.texture } }, vertexShader: cloudVS, fragmentShader: cloudsFS, side: DoubleSide, forceSinglePass: true, ...transparent });
    const lm = new ShaderMaterial({ uniforms: u, vertexShader: arcVS, fragmentShader: arcFS, side: DoubleSide, forceSinglePass: true, ...transparent });
    const clouds = new Mesh(cloud, cm), lines = new Mesh(branches, lm);
    clouds.frustumCulled = lines.frustumCulled = false;
    clouds.renderOrder = 28;
    lines.renderOrder = 31;
    clouds.name = 'Гроза • локальные облака';
    lines.name = 'Гроза • лидеры и ветви';
    group.add(clouds, lines);
    const spark = motes(group, u, true);
    return { group, update(f) { set(u, f); spark.update(f); }, dispose() { spark.dispose(); group.remove(clouds, lines); cloud.dispose(); branches.dispose(); cm.dispose(); lm.dispose(); tex.release(); } };
}
