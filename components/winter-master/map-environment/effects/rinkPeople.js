import { BoxGeometry, CapsuleGeometry, Color, DoubleSide, DynamicDrawUsage, InstancedMesh, LatheGeometry, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector2, Vector3, } from 'three';
/*
 * Three small, full-volume pose rigs using batched instances, not billboards.
 * A fixed oblique projection raises the actual 3D figures above their skating
 * feet in exactly the map's view while the board/cell camera stays orthographic.
 */
const modelVS = `
 varying vec3 vNorm,vCoat;
 void main(){
  mat3 m=mat3(instanceMatrix);
  vec3 n=normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
  vNorm=normalMatrix*(m*n);vCoat=instanceColor;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`;
const modelFS = `
 varying vec3 vNorm,vCoat;
 uniform float alpha,mirror,uV6;
 void main(){
  vec3 N=normalize(vNorm);
  float k=clamp(dot(N,normalize(vec3(-.62,.76,.45)))*.52+.57,.17,1.);
  float rim=max(0.,dot(N,normalize(vec3(.59,-.34,.66))));
  vec3 key=mix(vec3(.54,.65,.78),vec3(1.,.86,.66),k);
  vec3 ink=vCoat*key*(.45+k*.72)+vec3(.043,.079,.13)*rim*.61;
  if(uV6>.5){
   float satin=pow(max(0.,dot(N,normalize(vec3(-.25,.42,.88)))),6.);
   float cold=pow(1.-clamp(abs(N.z),0.,1.),2.5);
   ink=ink*.91+vCoat*(.24*satin)+vec3(.065,.108,.13)*(.54*cold)+vec3(.16,.105,.047)*satin*.19;
  }
  if(mirror>.5)ink=mix(ink,vec3(.069,.17,.29),.72);
  gl_FragColor=vec4(ink,alpha);
  #include <colorspace_fragment>
 }`;
const shadowVS = `
 varying vec2 vUV;
 void main(){
  vUV=uv*2.-1.;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`;
const shadowFS = `
 varying vec2 vUV;
 uniform float alpha;
 void main(){
  vec2 p=vUV;float d=dot(p,p);
  float g=exp(-d*4.5)*(1.-smoothstep(.59,1.0,d));
  gl_FragColor=vec4(.023,.055,.107,alpha*g);
  #include <colorspace_fragment>
 }`;
const skin = new Color('#d0a48f'), boot = new Color('#263b4f'), steel = new Color('#91b1c9');
const sets = [
    ['#7d2939', '#aa4b41', '#b08866', '#2f3c4f'],
    ['#27515f', '#57868b', '#b0c5c6', '#29383e'],
    ['#58446d', '#866b92', '#d1ab83', '#39404c'],
].map(l => l.map(c => new Color(c)));
const Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0);
const track = [
    // Lane envelopes are disjoint in x: [1239,1289], [1304,1338], [1351,1401].
    // Ice is visible around the route; none of the tracks crosses the rim.
    { x: 1264, y: 586, rx: 25, ry: 17, phase: .42, period: 19.2, d: 1 },
    { x: 1321, y: 584, rx: 17, ry: 21, phase: 2.9, period: 21.7, d: -1 },
    { x: 1376, y: 580, rx: 25, ry: 17, phase: 3.64, period: 23.6, d: 1 },
];
const TAU = Math.PI * 2;
const sat = (a) => Math.max(0, Math.min(1, a));
const smooth = (a) => { const u = sat(a); return u * u * (3 - 2 * u); };
const TILT = new Quaternion().setFromAxisAngle(X, -1.035);
export function makeSkaters(group) {
    const model = new ShaderMaterial({ vertexShader: modelVS, fragmentShader: modelFS, toneMapped: false,
        name: 'Articulated skater • cloth light and rim',
        uniforms: { alpha: { value: 1 }, mirror: { value: 0 }, uV6: { value: 0 } }, depthWrite: true });
    const reflection = new ShaderMaterial({ vertexShader: modelVS, fragmentShader: modelFS, toneMapped: false,
        name: 'Rink reflection • cool low-alpha mirror',
        uniforms: { alpha: { value: .16 }, mirror: { value: 1 }, uV6: { value: 0 } }, transparent: true, side: DoubleSide, depthTest: true, depthWrite: false, forceSinglePass: true });
    function batch(geo, n, name) {
        const a = new InstancedMesh(geo, model, n);
        const b = new InstancedMesh(geo, reflection, n);
        a.name = 'Rink skaters • ' + name;
        b.name = 'Ice reflection • ' + name;
        for (const ob of [a, b]) {
            ob.instanceMatrix.setUsage(DynamicDrawUsage);
            ob.frustumCulled = false;
            ob.count = 0;
            ob.setColorAt(0, skin);
            group.add(ob);
        }
        a.renderOrder = 12;
        b.renderOrder = 9;
        return { geo, body: a, mirror: b, index: 0 };
    }
    const batches = {
        torso: batch(new LatheGeometry([
            [.035, -.44], [.77, -.44], [.90, -.35], [.91, -.24], [.79, .02], [1.00, .24], [.88, .43], [.52, .47], [.025, .47],
        ].map(([x, y]) => new Vector2(x, y)), 12), 6, 'cut coat shell'),
        limb: batch(new CapsuleGeometry(.5, .46, 4, 9), 72, 'arms and knees'),
        round: batch(new SphereGeometry(1, 10, 7), 66, 'knits, mittens and boots'),
        blade: batch(new BoxGeometry(1, 1, 1), 9, 'ice blades'),
    };
    const shadowGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const shadowMat = new ShaderMaterial({ vertexShader: shadowVS, fragmentShader: shadowFS, transparent: true,
        depthTest: true, depthWrite: false, toneMapped: false, uniforms: { alpha: { value: .50 } } });
    const shadows = new InstancedMesh(shadowGeo, shadowMat, 3);
    shadows.name = 'Skater contact shadows';
    shadows.instanceMatrix.setUsage(DynamicDrawUsage);
    shadows.frustumCulled = false;
    shadows.renderOrder = 8;
    group.add(shadows);
    const root = new Matrix4(), M = new Matrix4(), base = new Matrix4(), sheet = new Matrix4();
    const mirrorAt = new Matrix4(), flip = new Matrix4().makeScale(.98, .04, -.76);
    const position = new Vector3(), scale = new Vector3(), world = new Vector3(), v = new Vector3(), w = new Vector3();
    const q = new Quaternion(), face = new Quaternion(), twist = new Quaternion(), legQ = new Quaternion(), identity = new Quaternion();
    let mirrored = false, disposed = false;
    function part(key, x, y, z, sx, sy, sz, c, r = identity) {
        const b = batches[key], k = b.index++;
        position.set(x, y, z);
        scale.set(sx, sy, sz);
        M.compose(position, r, scale).premultiply(root);
        b.body.setMatrixAt(k, M);
        b.body.setColorAt(k, c);
        if (mirrored) {
            M.premultiply(mirrorAt);
            b.mirror.setMatrixAt(k, M);
            b.mirror.setColorAt(k, c);
        }
    }
    function limb(a, b, wide, depth, ink) {
        v.subVectors(b, a);
        legQ.setFromUnitVectors(Y, w.copy(v).normalize());
        part('limb', (a.x + b.x) * .5, (a.y + b.y) * .5, (a.z + b.z) * .5, wide, v.length() * .72, depth, ink, legQ);
    }
    const hip = new Vector3(), knee = new Vector3(), foot = new Vector3();
    const shoulder = new Vector3(), elbow = new Vector3(), hand = new Vector3();
    function place(i, t, reduced, k) {
        const T = track[i];
        let a = T.phase + t / T.period * TAU * T.d;
        const onSpin = i === 1 && !reduced ? ((t + 4.0) % 31) : -1;
        const twirl = onSpin >= 18.5 && onSpin < 21.7 ? smooth((onSpin - 18.5) / 3.2) : 0;
        // Slow the middle skater in her short spin, without abrupt stop/start.
        if (i === 1 && !reduced) {
            const elapsed = t + 4, cycle = Math.floor(elapsed / 31), within = elapsed % 31;
            const lost = cycle * .88 + .88 * smooth((within - 18.5) / 3.2);
            a -= lost / T.period * TAU * T.d;
        }
        const x = T.x + T.rx * Math.cos(a), y = T.y + T.ry * Math.sin(a) - .11 * (x - T.x);
        const dx = -T.rx * Math.sin(a) * T.d, dy = (T.ry * Math.cos(a) + .11 * T.rx * Math.sin(a)) * T.d;
        const yaw = Math.atan2(-dx, -dy * 1.52) + TAU * twirl;
        const stroke = reduced ? 0 : Math.sin(t * (i === 0 ? 2.45 : i === 1 ? 2.17 : 2.28) + i * .89);
        const effort = reduced ? 0 : Math.abs(stroke);
        const curl = twirl > 0 ? Math.sin(twirl * Math.PI) : 0;
        const bend = .053 + effort * .050;
        const altitude = .048;
        const size = i === 1 ? .147 : .152;
        world.set(x / 80 - 10, altitude, y / 80 - 5);
        face.setFromAxisAngle(Y, yaw);
        q.copy(TILT).multiply(face);
        q.multiply(twist.setFromAxisAngle(Z, .075 * stroke * (1 - curl)));
        scale.set(size, size, size);
        root.compose(world, q, scale);
        // Reflection is an actual duplicated pose, mirrored around the contact
        // plane then flattened to the ice, not a second visible upright character.
        if (mirrored) {
            mirrorAt.makeTranslation(world.x, .033, world.z + .005);
            base.makeTranslation(-world.x, -world.y, -world.z);
            mirrorAt.multiply(flip).multiply(base);
        }
        position.copy(world);
        position.y = .026;
        q.setFromAxisAngle(Y, Math.atan2(-dx, -dy) - .14);
        scale.set(.120, .055, .201);
        sheet.compose(position, q, scale);
        shadows.setMatrixAt(k, sheet);
        const [coat, cap, scarf, slacks] = sets[i];
        const torsoY = .68 - bend;
        q.setFromAxisAngle(X, .12 + effort * .20);
        part('torso', 0, torsoY, -.018, .182, .397, .106, coat, q);
        part('round', 0, .512 - bend, -.018, .141, .056, .095, coat);
        // Face, ribbed cap/cuff, wool scarf and its trailing knot.
        part('round', .005, .939 - bend, -.025, .080, .091, .073, skin);
        part('round', .004, 1.000 - bend, -.017, .087, .080, .079, cap);
        part('round', .007, 1.062 - bend, -.013, .028, .028, .028, cap);
        part('round', .003, .854 - bend, -.041, .103, .039, .096, scarf);
        q.setFromAxisAngle(Z, -.35 + stroke * .10);
        part('round', .066, .815 - bend, -.091, .028, .086, .029, scarf, q);
        for (const sign of [-1, 1]) {
            const push = stroke * sign, extended = Math.max(0, push);
            const z = .06 * push + .108 * extended;
            hip.set(sign * .083, .495 - bend, .010);
            knee.set(sign * (.106 + .056 * extended) * (1 - .32 * curl), .235 - bend * .41, -.09 + z * .37);
            foot.set(sign * (.105 + .185 * extended) * (1 - .64 * curl), .062 + .017 * extended, z);
            limb(hip, knee, .091, .096, slacks);
            limb(knee, foot, .067, .070, slacks);
            q.setFromAxisAngle(Y, sign * (.09 + .25 * extended));
            part('round', foot.x, .061 + .017 * extended, foot.z - .036, .056, .050, .116, boot, q);
            part('blade', foot.x, .017 + .017 * extended, foot.z - .027, .025, .018, .162, steel, q);
            const armLift = .06 * push;
            shoulder.set(sign * .173, .82 - bend, -.013);
            elbow.set(sign * (.284 - .105 * curl), .702 - bend + armLift * .45, -.04 - push * .043);
            hand.set(sign * (.350 - .238 * curl), .60 - bend + armLift, -.105 - push * .09 - curl * .063);
            limb(shoulder, elbow, .083, .086, coat);
            limb(elbow, hand, .067, .074, coat);
            part('round', hand.x, hand.y, hand.z, .041, .053, .041, cap);
        }
    }
    return {
        update(f) {
            if (disposed)
                return;
            const count = f.quality === 'low' ? 2 : 3;
            const t = f.reduced ? .8 : f.time;
            const v6 = !!f.creativeEnvironment;
            const mirrorBlend = smooth(((f.mapPixels ?? 1600) - 1500) / 800);
            mirrored = f.quality !== 'low' && (v6 ? mirrorBlend > .01 : (f.mapPixels ?? 1600) > 1110);
            model.uniforms.uV6.value = reflection.uniforms.uV6.value = v6 ? 1 : 0;
            shadowMat.uniforms.alpha.value = v6 ? .64 : .54;
            reflection.uniforms.alpha.value = (f.reduced ? .12 : .16) * (v6 ? mirrorBlend * .69 : 1);
            for (const b of Object.values(batches))
                b.index = 0;
            for (let i = 0; i < count; i++)
                place(i, t, f.reduced, i);
            shadows.count = count;
            shadows.instanceMatrix.needsUpdate = true;
            for (const b of Object.values(batches)) {
                b.body.count = b.index;
                b.mirror.count = mirrored ? b.index : 0;
                b.body.instanceMatrix.needsUpdate = b.mirror.instanceMatrix.needsUpdate = true;
                if (b.body.instanceColor)
                    b.body.instanceColor.needsUpdate = true;
                if (b.mirror.instanceColor)
                    b.mirror.instanceColor.needsUpdate = true;
            }
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            for (const b of Object.values(batches)) {
                group.remove(b.body, b.mirror);
                b.body.dispose();
                b.mirror.dispose();
                b.geo.dispose();
            }
            group.remove(shadows);
            shadows.dispose();
            shadowGeo.dispose();
            shadowMat.dispose();
            model.dispose();
            reflection.dispose();
        },
    };
}
