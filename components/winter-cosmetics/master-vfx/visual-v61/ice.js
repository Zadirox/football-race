import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Mesh, Object3D, PlaneGeometry, Points, ShaderMaterial } from 'three';
/** Glacier breach: asymmetric hand-shaped cold glass, rime and a directional freeze
 * front. Coordinates are normalized token radii. All surfaces are original and
 * shade their own facets; no captured scene texture/refraction and no extra pass. */
const half = Math.PI;
const sat = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const u = sat((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const param = (value) => ({ value });
const nop = () => null;
const paint = [
    ['#6bd1ea', '#e9ffff', '#78bfdc'], ['#66b9e8', '#dcf9ff', '#80eff8'],
    ['#79c4f1', '#f0ffff', '#95dcef'], ['#55aadc', '#c6f2ff', '#84d3f0'],
];
const facetsVertex = `
attribute float faceKey;
varying vec3 vPos,vNorm,vTint;
varying float vFace;
void main(){
 vPos=position;vNorm=normal;vFace=faceKey;
 #ifdef USE_INSTANCING_COLOR
 vTint=instanceColor;
 #else
 vTint=vec3(1.);
 #endif
 vec4 local=vec4(position,1.);
 #ifdef USE_INSTANCING
 local=instanceMatrix*local;
 #endif
 gl_Position=projectionMatrix*modelViewMatrix*local;
}`;
const facetsFragment = `
uniform float clock,kick,freeze,lod,plate;
uniform vec3 deep,sea,ice;
varying vec3 vPos,vNorm,vTint;
varying float vFace;
float hash(float n){return fract(sin(n*94.73)*43758.54);}
float thin(float x,float w,float e){return 1.-smoothstep(w,w+e,abs(x));}
void main(){
 vec3 n=normalize(vNorm);
 float f=smoothstep(.04,.94,abs(dot(n,normalize(vec3(.57,.72,.4)))));
 float key=hash(vFace*7.37+.17);
 float height=smoothstep(.17,1.65,vPos.y);
 float h=.62*f+.30*key+.22*height;
 float rib=thin(fract(vPos.y*3.1+vPos.x*1.6+key*.35)-.5,.015,.07)*height;
 // Fine branching veins follow the cut, not the camera. Never claim background refraction.
 float fracture=abs(vPos.x+.38*vPos.z+.037*sin(vPos.y*22.+key*17.)+.032*sin(vPos.y*45.));
 float crack=thin(fract(fracture*4.8)-.5,.010,.038)*lod*.72;
 float fizz=thin(sin(vPos.y*17.4+vPos.z*11.3+key*8.3),.038,.14)*crack;
 float highlight=pow(max(0.,sin(clock*.91+key*5.2+vPos.y*.5)),5.);
 float glint=highlight*(.22+.26*height)+freeze*.26+kick*.15;
 vec3 c=mix(deep,sea,smoothstep(.06,.68,h));
 c=mix(c,ice,clamp(.24+.35*height+glint+rib*.31+fizz*.38,0.,.94));
 c=mix(c,vTint,.19+.10*plate);
 // Strong dark side faces separate icy shapes from white snow, not bloom.
 float shadow=(1.-smoothstep(.06,.91,h))*.42;
 c=mix(c,deep,shadow);
 float alpha=mix(.96,clamp(.34+.23*f+.19*rib+.18*glint,.31,.78),plate);
 gl_FragColor=vec4(c,alpha);
 #include <colorspace_fragment>
}`;
/** Each input ring is a distinct, irregular rock fracture. The tilted crown
 * has three off-axis points, so even straight above the material shows volume. */
function cutShape(plate) {
    const pos = [], key = [];
    const bands = plate ? [
        [[-.94, .02, -.25], [-.34, .04, -.58], [.90, .00, -.37], [1.04, .05, .22], [.30, .02, .56], [-.69, .062, .36]],
        [[-.79, .18, -.34], [-.46, .23, -.52], [.79, .16, -.32], [.96, .12, .17], [.53, .28, .45], [-.54, .20, .43]],
        [[-.37, .44, -.13], [-.32, .62, -.23], [.68, .56, -.11], [.68, .28, .13], [.23, .42, .25], [-.22, .31, .22]]
    ] : [
        [[-.63, .04, -.28], [-.24, -.01, -.63], [.48, .018, -.53], [.68, .02, .14], [.24, .06, .65], [-.54, .04, .45]],
        [[-.62, .31, -.34], [-.33, .24, -.65], [.40, .32, -.53], [.76, .46, .17], [.33, .41, .61], [-.48, .32, .50]],
        [[-.24, 1.11, -.62], [.09, 1.31, -.76], [.53, 1.18, -.56], [.75, 1.02, -.05], [.47, 1.27, .28], [.09, 1.08, -.06]]
    ];
    const triangle = (a, b, c, tag) => { pos.push(...a, ...b, ...c); key.push(tag, tag, tag); };
    for (let i = 0; i < bands.length - 1; i++)
        for (let j = 0; j < 6; j++) {
            const n = (j + 1) % 6, a = bands[i][j], b = bands[i][n], c = bands[i + 1][j], d = bands[i + 1][n];
            if (j % 2) {
                triangle(a, c, b, i * 14 + j * 2);
                triangle(b, c, d, i * 14 + j * 2 + 1);
            }
            else {
                triangle(a, c, d, i * 14 + j * 2);
                triangle(a, d, b, i * 14 + j * 2 + 1);
            }
        }
    const apex = plate ? [.23, .68, -.08] : [.78, 1.98, -.84];
    for (let j = 0; j < 6; j++)
        triangle(bands[2][j], apex, bands[2][(j + 1) % 6], 30 + j);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('faceKey', new BufferAttribute(new Float32Array(key), 1));
    g.computeVertexNormals();
    return g;
}
const flowVertex = `
varying vec2 vP;
void main(){vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const flowFragment = `
uniform float clock,kick,freeze,speed,lod,dir,px;
varying vec2 vP;
float edge(float d,float w,float j){return 1.-smoothstep(w,w+j,abs(d));}
float rimeBank(vec2 p,vec2 c,vec2 axes,float rot){
 p-=c;float u=cos(rot),v=sin(rot);
 p=mat2(u,-v,v,u)*p;
 float r=length(p/axes);
 float fac=sin(p.x*24.+p.y*19.)*.038+sin(p.x*57.-p.y*47.)*.027;
 return 1.-smoothstep(.68+fac,1.04+fac,r);
}
void main(){
 vec2 p=vP;float rr=length(p);
 if(rr<1.005||rr>2.25)discard;
 float outer=1.-smoothstep(2.07,2.25,rr);
 float clear=smoothstep(1.02,1.14,rr)*outer;
 float theta=atan(p.y,p.x);
 float minpx=1.-smoothstep(4.,12.,px);
 // Three unequal frostbanks under the real cuts; ground remains readable in the gaps.
 float bankA=rimeBank(p,vec2(-1.39,.38),vec2(.65,.38)+vec2(.15,.16)*minpx,-.52);
 float bankB=rimeBank(p,vec2(1.22,-.69),vec2(.62,.27)+vec2(.16,.18)*minpx,.72);
 float bankC=rimeBank(p,vec2(.65,1.42),vec2(.49,.23)+vec2(.15,.12)*minpx,-1.11)*.72;
 float banks=max(bankC,max(bankA,bankB));
 float roll=fract(clock*.186+.17);
 float cyc=smoothstep(.06,.29,roll)*(1.-smoothstep(.54,.87,roll));
 float wavex=p.x*cos(dir)+p.y*sin(dir);
 float lane=1.-smoothstep(.80,1.,abs(sin(theta-dir+.18)));
 float feed=edge(wavex-(-1.70+roll*3.33)-.14*sin(theta*5.+clock*.72),.10+.12*minpx,.16);
 float shed=edge(rr-(1.14+(1.-freeze)*.77+.062*sin(theta*9.)),.10+.065*minpx,.155)*freeze;
 float fingers=edge(sin(theta*12.+.31*sin(theta*44.)-rr*4.),.095,.19);
 float travelling=feed*cyc*(.14+.24*speed)*(.38+.62*lane);
 float wave=max(shed*(.31+.46*fingers)*(.48+.52*lane),travelling*max(.33,banks));
 float filament=edge(sin(p.x*19.+p.y*14.+clock*.75),.03,.12)*(1.-smoothstep(.36,1.,abs(cos(p.y*8.-p.x*4.))));
 float crystalDust=banks*filament*lod;
 float rim=clamp(banks*.65+wave*.94,0.,1.);
 float frosted=pow(banks,1.94)*minpx;
 float al=clear*(.56*rim+.18*crystalDust+.25*banks*minpx);
 if(al<.025)discard;
 // Non-additive dark backing + icy flowing highlight, so grey roads and snow work.
 vec3 c=mix(vec3(.020,.083,.15),vec3(.11,.40,.65),clamp(rim*.78+minpx*.16,0.,1.));
 c=mix(c,vec3(.71,.95,1.),clamp(crystalDust*.45+wave*.48+.13*kick+.37*frosted,0.,.79));
 gl_FragColor=vec4(c,al);
 #include <colorspace_fragment>
}`;
const flakeVert = `
uniform float clock,kick,freeze,dir,speed,px;
attribute vec4 seed;
varying float fade,rime;
void main(){
 float a=seed.x*6.2831853+clock*(.21+seed.w*.52);
 float ph=fract(seed.y+clock*(.34+seed.w*.24));
 float r=1.28+.47*seed.z+.21*ph+.27*freeze*ph;
 float y=.11+.82*(1.-ph)*seed.w;
 vec3 v=vec3(cos(a)*r+.065*speed*cos(dir),y,sin(a)*r+.065*speed*sin(dir));
 float clip=1.-smoothstep(2.07,2.22,length(v.xz));
 fade=smoothstep(.01,.20,ph)*(1.-smoothstep(.59,.96,ph))*clip;
 rime=seed.w;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
 gl_PointSize=clamp(1.25+px*.09+seed.w*1.35,1.0,5.1);
}`;
const flakeFrag = `
uniform float lod;
varying float fade,rime;
void main(){
 vec2 g=gl_PointCoord*2.-1.;
 float diag=abs(g.x)+abs(g.y),r=length(g);
 float k=1.-smoothstep(.36,.86,diag);
 if(rime>.70){k=max(k,.56*(1.-smoothstep(.11,.35,min(abs(g.x),abs(g.y))))*(1.-smoothstep(.34,.97,r)));}
 float alpha=k*fade*(.40+.44*lod);
 if(alpha<.025)discard;
 gl_FragColor=vec4(mix(vec3(.16,.53,.78),vec3(.84,.96,1.),k),alpha);
 #include <colorspace_fragment>
}`;
/** Authored uneven glacier groups. Primary, secondary and falling slivers each
 * have independent clocks. [azimuth, radius, profile, height, pitch, roll, seed]. */
const stones = [
    [-2.99, 1.39, .43, .71, -.28, -.43, .17],
    [.06, 1.43, .36, .82, .39, .61, .41],
    [1.32, 1.40, .33, .62, .65, -.42, .82],
    [-2.71, 1.57, .26, .54, -.27, -.63, .65],
    [-.38, 1.49, .22, .59, .63, .36, .24],
    [1.65, 1.64, .24, .50, .29, .35, .92],
    [2.78, 1.64, .21, .54, -.45, .27, .54],
    [-1.56, 1.65, .20, .59, .42, -.34, .04],
    [.56, 1.60, .16, .51, .51, .64, .31],
    [-2.20, 1.55, .14, .56, -.58, .41, .78],
    [1.04, 1.71, .13, .43, .64, .06, .25],
    [2.21, 1.72, .12, .47, .47, -.37, .72],
];
const panes = [
    [-2.77, 1.53, .30, .80, -.08, .24, .37],
    [.19, 1.55, .27, .72, .11, .41, .61],
    [1.58, 1.58, .23, .70, .13, -.36, .91],
    [-1.37, 1.64, .20, .53, -.25, .33, .12],
    [2.45, 1.61, .18, .62, .38, .42, .58],
];
function glass(kind, size) {
    const geo = cutShape(!!kind);
    const u = { clock: param(0), kick: param(0), freeze: param(0), lod: param(0), plate: param(kind),
        deep: { value: new Color('#22416b') }, sea: { value: new Color('#3790c4') }, ice: { value: new Color('#edffff') } };
    const material = new ShaderMaterial({ vertexShader: facetsVertex, fragmentShader: facetsFragment, uniforms: u, transparent: !!kind,
        depthTest: true, depthWrite: !kind, toneMapped: false, side: DoubleSide, forceSinglePass: true });
    const mesh = new InstancedMesh(geo, material, size);
    mesh.raycast = nop;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = kind ? 35 : 32;
    const c = new Color();
    for (let i = 0; i < size; i++) {
        c.set(paint[(i * 3) % paint.length][(i % 3)]);
        mesh.setColorAt(i, c);
    }
    return { mesh, u, dispose() { mesh.dispose(); geo.dispose(); material.dispose(); } };
}
function flakes(amount) {
    const geo = new BufferGeometry(), data = new Float32Array(amount * 4);
    let key = 3421;
    for (let i = 0; i < data.length; i++) {
        key = (Math.imul(key, 1664525) + 1013904223) | 0;
        data[i] = (key >>> 0) / 4294967296;
    }
    geo.setAttribute('position', new BufferAttribute(new Float32Array(3 * amount), 3));
    geo.setAttribute('seed', new BufferAttribute(data, 4));
    const u = { clock: param(0), kick: param(0), freeze: param(0), speed: param(0), lod: param(0), dir: param(0), px: param(6) };
    const mat = new ShaderMaterial({ vertexShader: flakeVert, fragmentShader: flakeFrag, uniforms: u, depthWrite: false, transparent: true, toneMapped: false });
    const points = new Points(geo, mat);
    points.name = 'Ice61.RimeChips';
    points.raycast = nop;
    points.frustumCulled = false;
    points.renderOrder = 37;
    return { points, u, geo, dispose() { mat.dispose(); geo.dispose(); } };
}
export function createIce61() {
    const group = new Group();
    group.name = 'Ice61.GlacierBreach';
    const shards = glass(0, stones.length), plates = glass(1, panes.length), flecks = flakes(38);
    shards.mesh.name = 'Ice61.UnevenGlacialShards';
    plates.mesh.name = 'Ice61.IceGlassPlates';
    const geo = new PlaneGeometry(4.5, 4.5).rotateX(-half / 2);
    const u = { clock: param(0), kick: param(0), freeze: param(0), speed: param(0), lod: param(0), dir: param(0), px: param(6) };
    const mat = new ShaderMaterial({ vertexShader: flowVertex, fragmentShader: flowFragment, uniforms: u, depthWrite: false,
        transparent: true, side: DoubleSide, forceSinglePass: true, toneMapped: false });
    const rime = new Mesh(geo, mat);
    rime.name = 'Ice61.BrokenFrostFront';
    rime.position.y = .036;
    rime.renderOrder = 29;
    rime.raycast = nop;
    group.add(rime, shards.mesh, plates.mesh, flecks.points);
    const obj = new Object3D(), weatherBlocks = [u, flecks.u], cutBlocks = [shards.u, plates.u];
    const hull = (mesh) => {
        const p = mesh.geometry.getAttribute('position'), seen = new Set(), xs = [];
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = x + ':' + y + ':' + z;
            if (!seen.has(k)) {
                seen.add(k);
                xs.push(x, y, z);
            }
        }
        return new Float32Array(xs);
    };
    const crystalHull = hull(shards.mesh), plateHull = hull(plates.mesh);
    // Constrain the actual animated mesh footprint, not only its transform
    // origin. Preserve all skewed facets and height; compress only projected
    // horizontal radial/tangential components against the avatar/route guard.
    function fitFootprint(points, a, d) {
        const n = Math.cos(a), e = Math.sin(a), m = obj.matrix.elements;
        let min = 0, max = 0, cross = 0;
        for (let i = 0; i < points.length; i += 3) {
            const x = points[i], y = points[i + 1], z = points[i + 2];
            const tx = m[0] * x + m[4] * y + m[8] * z, tz = m[2] * x + m[6] * y + m[10] * z;
            const radial = tx * n + tz * e, tangent = -tx * e + tz * n;
            min = Math.min(min, radial);
            max = Math.max(max, radial);
            cross = Math.max(cross, Math.abs(tangent));
        }
        const tangentCap = Math.min(cross, .67);
        const inward = min < 0 ? (d - 1.045) / (-min) : 1;
        const outward = max > 0 ? (Math.sqrt(2.24 * 2.24 - tangentCap * tangentCap) - d) / max : 1;
        const sr = Math.max(0, Math.min(1, inward, outward)), st = cross > 0 ? Math.min(1, .67 / cross) : 1;
        for (let j = 0; j <= 8; j += 4) {
            const x = m[j], z = m[j + 2], rad = (x * n + z * e) * sr, tan = (-x * e + z * n) * st;
            m[j] = rad * n - tan * e;
            m[j + 2] = rad * e + tan * n;
        }
    }
    let alive = true, clock = 0, angle = 0;
    function update(f) {
        if (!alive)
            return;
        const dt = Math.max(0, Math.min(.075, Number.isFinite(f.dt) ? f.dt : 0));
        const pace = f.reduced ? .29 : 1;
        clock += dt * pace;
        const moment = clock, px = Math.max(1, f.px), lod = sat(f.lod), go = sat(f.speed), bloom = sat(f.start) * (f.reduced ? .52 : 1), set = sat(f.stop) * (f.reduced ? .48 : 1);
        const fresh = f.heading - angle, shortest = Math.atan2(Math.sin(fresh), Math.cos(fresh));
        angle += shortest * Math.min(1, dt * 4.0);
        for (const block of weatherBlocks) {
            block.clock.value = moment;
            block.kick.value = bloom;
            block.freeze.value = set;
            block.lod.value = lod;
            block.dir.value = angle;
            block.speed.value = go;
            block.px.value = px;
        }
        for (const block of cutBlocks) {
            block.clock.value = moment;
            block.kick.value = bloom;
            block.freeze.value = set;
            block.lod.value = lod;
        }
        const compact = 1. - smooth(5.2, 12.0, px);
        const boldCount = px < 9 ? 6 : px < 16 ? 9 : stones.length;
        shards.mesh.count = boldCount;
        for (let i = 0; i < boldCount; i++) {
            const [base, d, scale, height, pitch, roll, seed] = stones[i];
            const rhythm = .38 + .21 * seed;
            const trick = moment * rhythm + seed * 9.3;
            const appear = .80 + .20 * Math.sin(trick);
            const phase = base + .12 * Math.sin(trick * .58) + seed * .10 * Math.sin(trick * .29) + .09 * bloom;
            const front = .5 + .5 * Math.cos(base - angle);
            const distance = d + .041 * Math.sin(trick * 1.82) + .12 * bloom * front + .09 * set;
            const lift = .034 + .07 * appear + .08 * bloom * (.48 + front) + .15 * lod * (i >= 6 ? seed : 0);
            obj.position.set(distance * Math.cos(phase), lift, distance * Math.sin(phase));
            obj.rotation.set(pitch + (.1 + .08 * go) * Math.sin(trick) + .18 * bloom, phase + i * .63 + (.42 + .37 * seed) * Math.sin(trick * .58) + .31 * go * front, roll + .19 * Math.sin(trick * 1.41));
            const bulk = scale * (1 + .19 * compact + .10 * set) * (.88 + .12 * appear);
            obj.scale.set(bulk, (height * (.73 + .27 * appear) + .18 * bloom + .18 * set) * (i >= 6 ? .69 : 1), bulk * (.79 + .14 * front));
            obj.updateMatrix();
            fitFootprint(crystalHull, phase, distance);
            shards.mesh.setMatrixAt(i, obj.matrix);
        }
        shards.mesh.instanceMatrix.needsUpdate = true;
        plates.mesh.visible = px > 9.2;
        if (plates.mesh.visible) {
            for (const [i, [base, d, scale, height, pitch, roll, seed]] of panes.entries()) {
                const tick = moment * (.44 + seed * .29) + i * 2.7;
                const a = base + .16 * Math.sin(tick * .56) + .19 * go * Math.sin(base - angle);
                const r = d + .065 * Math.cos(tick * .54) + .08 * bloom;
                obj.position.set(Math.cos(a) * r, .12 + .12 * (.5 + .5 * Math.sin(tick)) + .10 * set, Math.sin(a) * r);
                obj.rotation.set(pitch + .31 * Math.sin(tick), a + .46 * Math.cos(tick * .61) + 1.4, roll + .22 * Math.sin(tick * .7));
                const reveal = .27 + .73 * smooth(9.2, 16.3, px);
                obj.scale.set(scale * reveal, (height + .22 * bloom) * reveal, scale * .78 * reveal);
                obj.updateMatrix();
                fitFootprint(plateHull, a, r);
                plates.mesh.setMatrixAt(i, obj.matrix);
            }
            plates.mesh.instanceMatrix.needsUpdate = true;
        }
        const quota = Math.floor(38 * smooth(8.5, 23, px) * (f.reduced ? .55 : 1));
        flecks.points.visible = quota > 0;
        flecks.geo.setDrawRange(0, quota);
    }
    update({ dt: 1 / 60, time: 0, px: 6, lod: 0, speed: 0, start: 0, stop: 0, reduced: false, heading: 0 });
    function dispose() {
        if (!alive)
            return;
        alive = false;
        group.clear();
        geo.dispose();
        mat.dispose();
        shards.dispose();
        plates.dispose();
        flecks.dispose();
    }
    return { group, update, dispose };
}
