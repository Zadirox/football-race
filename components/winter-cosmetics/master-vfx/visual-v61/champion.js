import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Group, Mesh, NormalBlending, Object3D, PlaneGeometry, ShaderMaterial, TubeGeometry, Vector3, } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const leafCount = 22;
const forgeVertex = /*glsl*/ `
 attribute vec3 aGold;
 varying vec3 vNorm,vWorld,vGold;
 void main(){
  vec4 p=vec4(position,1.0);vec3 n=normal;
  #ifdef USE_INSTANCING
   p=instanceMatrix*p;
   n=mat3(instanceMatrix)*n;
  #endif
  vWorld=(modelMatrix*p).xyz;
  vNorm=normalize(mat3(modelMatrix)*n);
  vGold=aGold;
  gl_Position=projectionMatrix*modelViewMatrix*p;
 }
`;
const forgeFragment = /*glsl*/ `
 varying vec3 vNorm,vWorld,vGold;
 uniform float uTime,uLod,uFlash;
 void main(){
  vec3 n=normalize(vNorm);
  vec3 v=normalize(cameraPosition-vWorld);
  vec3 q=reflect(-v,n);
  float side=dot(n,normalize(vec3(-.72,.92,-.45)));
  float sheen=pow(max(0.,dot(q,normalize(vec3(-.64,.77,.21)))),8.);
  float rim=pow(max(0.,dot(q,normalize(vec3(.29,.80,-.53)))),17.);
  float dark=smoothstep(-.40,.75,side);
  float card=exp(-19.*pow(q.x+.34-.18*sin(uTime*.72),2.))*(.44+.56*smoothstep(-.33,.75,q.y));
  // Local studio cards mimic a brushed trophy finish; no HDR dependency,
  // no animated global lighting, and enough contrast on amber/snow.
  vec3 tone=vGold*(.41+.48*dark)+vec3(.99,.53,.17)*sheen*.41;
  tone=mix(tone,vec3(1.,.88,.55),min(.68,rim*.53+card*.28));
  tone+=vec3(.23,.16,.055)*uFlash*(.38+.49*pow(1.-clamp(dot(n,v),0.,1.),1.8));
  gl_FragColor=vec4(tone,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`;
const groundVertex = /*glsl*/ `
 varying vec2 vGround;
 void main(){vGround=uv*4.44-2.22;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
const groundFragment = /*glsl*/ `
 varying vec2 vGround;
 uniform float uTime,uLod,uGlow,uFlash,uSettle,uMotion;
 float band(float q,float a,float b){return 1.-smoothstep(a,b,abs(q));}
 float rnd(float f){return fract(sin(f*46.76+126.31)*6458.3);}
 void main(){
  vec2 xz=vec2(vGround.x,-vGround.y);
  float r=length(xz),x=abs(xz.x),z=xz.y;
  // Paired forged banners under the leaves, not a closed ring. Empty center.
  float tip=1.-smoothstep(1.19,1.64,abs(z+.03));
  float stem=.61+1.00*pow(clamp(1.-pow((z-.04)/1.62,2.),0.,1.),.67);
  float taper=.17+.15*tip+.05*uFlash;
  float opacity=band(x-stem,taper*.66,taper+.10)*tip;
  float sweep=pow(.5+.5*sin(z*7.9+uTime*2.35+sign(xz.x)*1.25-uMotion*.66),3.);
  float foil=band(x-stem+.094+.032*sin(3.2*z+uTime*1.65),.058+.022*(1.-uLod),.13)*tip;
  float brace=(1.-smoothstep(.48,.72,abs(z-1.39)))*band(x-(.57+(1.45-z)*.43),.055,.16);
  float line=max(foil*(.60+.40*sweep),brace*.59);
  float ping=band(z-(1.4-uSettle*2.7),.125,.37)*uSettle*foil;
  float slot=(z+1.62)*5.5;
  float serial=floor(slot),p=rnd(serial+sign(xz.x)*.31),phase=fract(slot)-.48;
  float speck=band(x-stem+(p-.48)*.55,.03,.065)*band(phase,.12,.25)*uLod*tip;
  speck*=.43+.56*pow(.5+.5*sin(uTime*3.1+serial*1.7),3.);
  float corona=band(z+1.50,.27,.54)*band(x,.36,.72)*.66;
  float gap=smoothstep(1.03,1.26,r)*(1.-smoothstep(2.04,2.22,r));
  float weight=max(opacity*.61+line*.40,max(corona, max(ping*.73,speck*.52)));
  float alpha=weight*gap*(.75+.16*uGlow+.09*uFlash);
  if(alpha<.006)discard;
  vec3 ink=vec3(.16,.073,.035), brass=vec3(.46,.22,.059), hot=vec3(1.0,.72,.316);
  vec3 col=mix(ink,brass,min(.9,line*.77+foil*.16));
  col=mix(col,hot,min(.89,line*.72+ping*.68+speck*.71));
  gl_FragColor=vec4(col,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`;
const c = (value) => new Color(value);
const gold = c('#d2a153'), blond = c('#f1c673'), blackGold = c('#7c431f'), edgeGold = c('#ffe9ad'), red = c('#b86627');
const attr = (data, size) => new BufferAttribute(new Float32Array(data), size);
function castLeaf(longitudinal = 12, lat = 8) {
    // Curved stamped leaf: rounded asymmetrical blade, central high ridge,
    // concave rear body and rolled outer edge, no flat shape or billboard.
    const p = [], colors = [], ix = [];
    const tone = new Color();
    for (let underside = 0; underside < 2; underside++) {
        for (let i = 0; i <= longitudinal; i++) {
            const v = i / longitudinal, thick = Math.pow(Math.max(.001, Math.sin(v * Math.PI)), .77) * (.72 + .48 * v), bend = .105 * Math.sin(v * Math.PI * .92);
            for (let j = 0; j <= lat; j++) {
                const u = j / lat * 2 - 1;
                const x = u * .34 * thick + .132 * v * v, y = (underside ? -.023 : .158 * (1 - Math.pow(Math.abs(u), .91))) * thick + .055 * v * v;
                p.push(x, y + bend, v - .47);
                const ribs = Math.pow(.5 + .5 * Math.cos((v + .39 * Math.abs(u)) * Math.PI * 10.8), 12) * .23;
                if (underside)
                    tone.copy(blackGold).lerp(gold, .31 + (1 - Math.abs(u)) * .16);
                else
                    tone.copy(blackGold).lerp(blond, .39 + .39 * (1 - Math.abs(u)) * (.5 + .5 * Math.sin(v * 2.2)) + ribs);
                tone.lerp(edgeGold, (1 - Math.min(1, Math.abs(u) * 4)) * .24 + Math.pow(Math.abs(u), 8) * .21);
                colors.push(tone.r, tone.g, tone.b);
            }
        }
        const b = underside * (longitudinal + 1) * (lat + 1);
        for (let i = 0; i < longitudinal; i++)
            for (let j = 0; j < lat; j++) {
                const n = b + i * (lat + 1) + j, next = n + lat + 1;
                if (underside)
                    ix.push(n, n + 1, next, n + 1, next + 1, next);
                else
                    ix.push(n, next, n + 1, n + 1, next, next + 1);
            }
    }
    const wing = (longitudinal + 1) * (lat + 1);
    for (let i = 0; i < longitudinal; i++) {
        const n = i * (lat + 1), q = n + lat + 1;
        ix.push(n, wing + n, q, q, wing + n, wing + q, n + lat, q + lat, wing + n + lat, q + lat, wing + q + lat, wing + n + lat);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', attr(p, 3));
    g.setAttribute('aGold', attr(colors, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
}
function castTube(nodes, thick, s, material) {
    const g = new TubeGeometry(new CatmullRomCurve3(nodes.map(p => new Vector3(...p))), s, thick, 6, false);
    const color = new Float32Array(g.getAttribute('position').count * 3);
    const t = new Color();
    for (let i = 0; i < color.length / 3; i++) {
        t.copy(material).lerp(blond, (.50 + .50 * Math.sin(i / 7 * .14)) * .30);
        t.toArray(color, i * 3);
    }
    g.setAttribute('aGold', new BufferAttribute(color, 3));
    g.deleteAttribute('uv');
    return g;
}
function castCup(sides = 32) {
    // A real hollow hand-forged rim, sectional bowl with deep curvature and
    // fluted ridge, stem, foot and open Rococo handles. Local z is the vertical
    // axis of the insignia on the overhead field; y gives physical depth.
    const sections = [
        [-.458, .326, .100], [-.422, .358, .105], [-.394, .325, .092], [-.315, .308, .085],
        [-.207, .276, .079], [-.107, .203, .069], [-.022, .126, .055], [.042, .070, .049],
        [.096, .054, .047], [.15, .048, .045], [.212, .062, .060], [.266, .106, .066],
        [.295, .164, .073], [.333, .185, .073], [.389, .189, .080], [.416, .204, .082],
    ];
    const p = [], ix = [], colors = [], tone = new Color();
    for (let i = 0; i < sections.length; i++) {
        const [z, w, d] = sections[i];
        for (let j = 0; j <= sides; j++) {
            const a = j / sides * Math.PI * 2, f = Math.cos(a * 11) * .030 * (i > 2 && i < 7 ? 1 : .26);
            p.push(Math.cos(a) * w * (1 + f), Math.sin(a) * d * (1 + f), z);
            const face = Math.sin(a), fillet = Math.pow(.5 + .5 * Math.cos(a * 11), 2.8);
            tone.copy(i === 0 || i === 1 || i === 14 ? edgeGold : gold).lerp(blackGold, clamp(.24 + (.30 - .26 * face) * .73 - .136 * fillet, 0, .68));
            if (i >= 11)
                tone.lerp(red, .16);
            colors.push(tone.r, tone.g, tone.b);
        }
    }
    for (let i = 0; i < sections.length - 1; i++)
        for (let j = 0; j < sides; j++) {
            const n = i * (sides + 1) + j, q = n + sides + 1;
            ix.push(n, n + 1, q, n + 1, q + 1, q);
        }
    const bowl = new BufferGeometry();
    bowl.setAttribute('position', attr(p, 3));
    bowl.setAttribute('aGold', attr(colors, 3));
    bowl.setIndex(ix);
    bowl.computeVertexNormals();
    const parts = [bowl];
    for (const sign of [-1, 1]) {
        const n = (v) => [v[0] * sign, v[1], v[2]];
        parts.push(castTube([[.292, .01, -.324], [.392, .015, -.370], [.477, .024, -.294], [.465, .016, -.185], [.367, .012, -.093], [.186, 0, -.082]].map(n), .040, sides < 16 ? 8 : 18, blackGold));
        parts.push(castTube([[.304, .048, -.338], [.399, .071, -.370], [.477, .072, -.294], [.465, .060, -.187], [.367, .041, -.093], [.192, .028, -.078]].map(n), .018, sides < 16 ? 8 : 18, edgeGold));
        if (sides >= 16)
            parts.push(castTube([[.044, .101, .20], [.057, .115, .084], [.104, .126, -.08], [.149, .141, -.275], [.172, .132, -.357]].map(n), .013, 16, blond));
    }
    const sidesJoined = mergeGeometries(parts, false);
    for (const g of parts)
        g.dispose();
    return sidesJoined;
}
function stemPath(sign) {
    return new CatmullRomCurve3([[.53, .036, 1.48], [.96, .053, 1.23], [1.45, .077, .63],
        [1.71, .105, -.18], [1.53, .108, -.90], [1.17, .102, -1.22]].map(p => new Vector3(p[0] * sign, p[1], p[2])));
}
export function createChampion61() {
    const group = new Group();
    group.name = 'V61.Champion.Tribune';
    const uniforms = { uTime: { value: 0 }, uLod: { value: 0 }, uFlash: { value: 0 } };
    const forge = new ShaderMaterial({ vertexShader: forgeVertex, fragmentShader: forgeFragment, uniforms, toneMapped: false, side: DoubleSide, forceSinglePass: true });
    const bowl = castCup(), cupSimple = castCup(14);
    const cup = new Mesh(bowl, forge);
    cup.name = 'Champion.EmbossedCup';
    cup.position.set(0, .15, -1.55);
    cup.renderOrder = 10;
    cup.raycast = () => { };
    const blade = castLeaf(), bladeSimple = castLeaf(5, 4), leaves = new InstancedMesh(blade, forge, leafCount);
    leaves.instanceMatrix.setUsage(DynamicDrawUsage);
    leaves.frustumCulled = false;
    leaves.name = 'Champion.ForgedLaurels';
    leaves.renderOrder = 10;
    leaves.raycast = () => { };
    const splines = [stemPath(-1), stemPath(1)];
    const sprigs = splines.map(s => castTube(s.getPoints(8).map(pt => [pt.x, pt.y, pt.z]), .048, 28, blackGold));
    const stems = new Mesh(mergeGeometries(sprigs, false), forge);
    for (const g of sprigs)
        g.dispose();
    stems.name = 'Champion.RolledGoldStems';
    stems.renderOrder = 10;
    stems.raycast = () => { };
    const ground = new PlaneGeometry(4.44, 4.44);
    ground.rotateX(-Math.PI / 2);
    const goldFlow = new ShaderMaterial({ vertexShader: groundVertex, fragmentShader: groundFragment, transparent: true, side: DoubleSide, forceSinglePass: true,
        depthTest: true, depthWrite: false, blending: NormalBlending, toneMapped: false,
        uniforms: { uTime: { value: 0 }, uLod: { value: 0 }, uGlow: { value: 0 }, uFlash: { value: 0 }, uSettle: { value: 0 }, uMotion: { value: 0 } } });
    const flow = new Mesh(ground, goldFlow);
    flow.name = 'Champion.PairedGoldBanners';
    flow.position.y = .018;
    flow.renderOrder = 9;
    flow.raycast = () => { };
    group.add(flow, stems, leaves, cup);
    const stamp = new Object3D();
    const authored = Array.from({ length: leafCount }, (_, i) => {
        const side = i < leafCount * .5 ? -1 : 1, slot = i % (leafCount / 2), path = splines[side < 0 ? 0 : 1], s = .078 + slot * .086;
        const p = path.getPoint(s), q = path.getTangent(s);
        return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(q.x, q.z), side, slot, s, flip: slot % 2 ? 1 : -1 };
    });
    let brace = 0;
    function update(f) {
        const reduced = f.reduced ? .27 : 1;
        const born = clamp(f.start, 0, 1) * reduced, settle = clamp(f.stop, 0, 1) * reduced;
        const t = f.time * (f.reduced ? .23 : 1);
        const target = (f.speed * .14 + born * .11 - settle * .06) * reduced;
        brace += (target - brace) * (1 - Math.exp(-Math.max(0, Math.min(.15, f.dt)) * 9));
        uniforms.uTime.value = t;
        uniforms.uLod.value = f.lod;
        uniforms.uFlash.value = born * .67 + settle * .42;
        const glow = goldFlow.uniforms;
        glow.uTime.value = t;
        glow.uLod.value = f.lod;
        glow.uGlow.value = .48 + .35 * Math.sin(t * 1.2);
        glow.uFlash.value = born;
        glow.uSettle.value = settle;
        glow.uMotion.value = f.speed;
        cup.position.y = .14 + .029 * Math.sin(t * 1.9) + born * .18 + settle * .085;
        cup.rotation.set(.053 * Math.sin(t * 1.2) + born * .14, .043 * Math.sin(t * 1.4) + brace * .21 + Math.sin(f.heading) * f.speed * .065, -.055 * Math.cos(t * 1.43));
        cup.scale.setScalar(1.09 - .12 * f.lod + born * .048);
        cup.geometry = f.lod < .18 ? cupSimple : bowl;
        leaves.geometry = f.lod < .28 ? bladeSimple : blade;
        stems.scale.set(1 + brace * .16, 1, 1);
        stems.visible = f.lod > .16;
        for (let i = 0; i < leafCount; i++) {
            const { x, y, z, side, slot, s, yaw, flip } = authored[i];
            const cx = x * (1 + brace * .16), wave = .5 + .5 * Math.sin(t * 1.9 + slot * .74);
            const rhythm = (wave - .5) * .064 * reduced;
            const foil = .435 + .075 * Math.sin(s * 3.2) + .052 * (1 - f.lod);
            const spread = .017 + .024 * Math.sin(s * 1.7);
            stamp.position.set(cx + side * spread, y + .002 + rhythm + born * .15 * (.67 + .33 * wave), z);
            stamp.rotation.set(-.049 + .15 * flip * reduced + born * .23, yaw - side * (.55 + .25 * flip) + rhythm * 3 + brace * side * .17, side * (.13 + .14 * flip) + rhythm);
            stamp.scale.set(foil * (.86 + .25 * (1 - f.lod)), foil * (1.00 + .19 * wave), foil * (1 + .11 * born));
            stamp.updateMatrix();
            leaves.setMatrixAt(i, stamp.matrix);
        }
        leaves.instanceMatrix.needsUpdate = true;
    }
    return { group, update, dispose() {
            bowl.dispose();
            cupSimple.dispose();
            stems.geometry.dispose();
            blade.dispose();
            bladeSimple.dispose();
            leaves.dispose();
            ground.dispose();
            forge.dispose();
            goldFlow.dispose();
            group.clear();
        } };
}
