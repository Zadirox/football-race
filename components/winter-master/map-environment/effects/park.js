import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, LinearFilter, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, } from 'three';
import { clamp, point, WIDTH } from '../coords';
import { makeCarouselV3 } from './carouselV3';
import { ferrisCabinData, ferrisCleanData, ferrisSupportData } from './park-assets';
const TAU = Math.PI * 2;
const w = 1774, h = 887, pixel = WIDTH / w;
const bounds = [1196 / w, 306 / h, 1672 / w, 660 / h];
const wheelCenter = [1566.1, 402];
const wheelRadius = [79.5, 81.4];
function surface(r, level) {
    const g = new PlaneGeometry((r[2] - r[0]) * pixel, (r[3] - r[1]) * pixel);
    g.rotateX(-Math.PI * .5);
    return { g, p: point((r[0] + r[2]) * .5 / w, (r[1] + r[3]) * .5 / h, level) };
}
function wheelGeometry() {
    const verts = [], cols = [], light = [], cross = [];
    const put = (a, d, c, alpha, bulb) => {
        verts.push(a[0], d, a[1]);
        cols.push(c.r, c.g, c.b, alpha);
        light.push(bulb);
    };
    const rod = (a, b, wide, d, c, opacity = 1, bulb = 0) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
        if (l < .00001)
            return;
        const x = -dy / l * wide * .5, y = dx / l * wide * .5;
        const p0 = [a[0] + x, a[1] + y], p1 = [a[0] - x, a[1] - y], p2 = [b[0] + x, b[1] + y], p3 = [b[0] - x, b[1] - y];
        for (const p of [p0, p1, p3, p0, p3, p2])
            put(p, d, c, opacity, bulb);
        cross.push(-1, 1, 1, -1, 1, -1);
    };
    const n = 176;
    const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    const warm = new Color('#ffbb62'), pale = new Color('#fff0ad'), copper = new Color('#b06424'), shadow = new Color('#633826');
    const rim = (r, d, wide, c, bright) => {
        for (let i = 0; i < n; i++)
            rod(polar(i * TAU / n, r), polar((i + 1) * TAU / n, r), wide, d, c, bright);
    };
    // Rear tire and eight bracing hoops are mechanically linked to the cabin-bearing front wheel.
    rim(.968, -.58, .045, shadow, .94);
    rim(.968, -.53, .022, warm, .94);
    rim(.95, .55, .050, copper, .94);
    rim(.95, .57, .023, pale, .95);
    rim(.896, .63, .022, warm, .88);
    rim(.57, .61, .020, warm, .63);
    for (let i = 0; i < 14; i++) {
        const a = i * TAU / 14;
        const f = polar(a, .949), t = polar(a + TAU / 28, .574);
        rod(polar(a + .045, .18), f, .032, -.55, copper, .88);
        rod(polar(a - .038, .12), f, .026, .55, warm, .92);
        rod(polar(a - .038, .127), f, .010, .59, pale, .94);
        rod(polar(a, .495), t, .015, .61, pale, .64);
        for (const q of [.954, .908]) {
            const p0 = polar(a, q);
            rod([p0[0] - .029, p0[1]], [p0[0] + .029, p0[1]], .052, .74, pale, .9, 1);
        }
        rod(polar(a - .03, .89), polar(a + .012, .969), .020, .65, pale, .94);
    }
    for (let i = 0; i < 70; i++) {
        const a = i * TAU / 70;
        if (i % 5 === 0)
            continue;
        const q = polar(a, .954);
        rod([q[0] - .013, q[1]], [q[0] + .013, q[1]], .026, .73, warm, .79, 1);
    }
    rim(.116, .73, .041, copper, 1);
    rim(.124, .76, .020, pale, .99);
    rim(.072, .80, .028, shadow, 1);
    rim(.029, .81, .032, warm, .78);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(verts, 3));
    g.setAttribute('aTint', new Float32BufferAttribute(cols, 4));
    g.setAttribute('aBulb', new Float32BufferAttribute(light, 1));
    g.setAttribute('aCross', new Float32BufferAttribute(cross, 1));
    return g;
}
const wheelVS = `
 attribute vec4 aTint;attribute float aBulb,aCross;uniform float uAngle,uTime,uShow,uV6;uniform vec2 uSize;
 varying vec4 vColor;varying float vCross;
 void main(){
  vCross=aCross;
  vec2 q=position.xz;
  float cs=cos(uAngle),sn=sin(uAngle);
  vec2 xy=mat2(cs,sn,-sn,cs)*q;
  vec2 skew=vec2(xy.x-.108*xy.y+.055*position.y,xy.y+.009*position.y);
  vec3 p=vec3(skew.x*uSize.x,.00055*position.y,skew.y*uSize.y);
  float heading=atan(q.y,q.x);
  float chase=pow(.5+.5*cos(heading*3.-uTime*2.9),8.);
  float light=(.77+.22*cos(atan(xy.y,xy.x)+.74));
  vec3 warm=aTint.rgb*light+aBulb*chase*vec3(.62,.44,.17);
  if(uV6>.5){
    // Cool lacquer beneath directional honey highlights and restrained bulbs.
    float sweep=.5+.5*cos(atan(xy.y,xy.x)+.72);
    vec3 patina=mix(vec3(.024,.043,.049),aTint.rgb*.81,smoothstep(-.34,.97,sweep));
    float bevel=pow(sweep,7.)*(.13+.10*cos(position.y*4.12));
    warm=patina+vec3(.69,.34,.10)*(bevel+.05)+vec3(.84,.59,.22)*aBulb*(.28+chase*.14);
  }
  vColor=vec4(warm*(1.+uShow*.12),aTint.a);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const wheelFS = `
 varying vec4 vColor;varying float vCross;
 uniform float uV6;
 void main(){
  vec4 c=vColor;
  if(uV6>.5){
   float aa=clamp(fwidth(vCross)*.69,.035,.59);
   float edge=abs(vCross);
   c.a*=1.-smoothstep(1.-aa,1.,edge);
   // Catch light on one bevel, keep the shadow bevel narrow and warm.
   float facet=smoothstep(.20,.67,vCross)*(.65+.35*smoothstep(.0,.30,c.r));
   c.rgb=c.rgb*(.94+.14*facet)+vec3(.074,.042,.016)*facet;
  }
  gl_FragColor=c;
 #include <colorspace_fragment>
 }`;
function halo() {
    const { g, p } = surface([1474, 307, 1671, 503], .078);
    const m = new ShaderMaterial({
        uniforms: { uT: { value: 0 }, uDetail: { value: 1 }, uShow: { value: 0 }, uViewport: { value: 1 }, uV6: { value: 0 } },
        vertexShader: `varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `
    varying vec2 vUV;uniform float uT,uDetail,uShow,uViewport,uV6;
    void main(){
     vec2 q=vec2((vUV.x*197.+1474.-1566.1)/79.5,((1.-vUV.y)*196.+307.-402.)/81.4);
     q.x+=q.y*.108;
     float r=length(q),a=atan(q.y,q.x);
     float phase=a-uT*.204;
     float run=pow(.5+.5*cos(phase*3.-uT*2.27),8.);
     float spark=pow(.5+.5*cos(phase*14.),18.)*run;
     float lim=exp(-pow(abs(r-.950)/.046,2.));
     float back=exp(-pow(abs(r-.946)/.10,2.));
     float alpha=lim*(.062+run*.28+spark*.27)+back*(.018+run*.09);
     if(uV6>.5){
       float pins=pow(.5+.5*cos(phase*70.),20.);
       alpha=lim*(.075+.13*pins+.105*run)+back*.025;
     }
     alpha*=.85+uShow*.32;
     if(alpha<.005)discard;
     gl_FragColor=vec4(mix(vec3(.94,.40,.115),vec3(1.,.82,.38),min(1.,run+spark)),alpha);
     #include <colorspace_fragment>
    }`,
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const mesh = new Mesh(g, m);
    mesh.position.copy(p);
    mesh.renderOrder = 7;
    mesh.name = 'Park / accelerated rim bulbs';
    mesh.visible = false;
    return { mesh, g, m };
}
export const park = ({ group }) => {
    const loader = typeof document === 'undefined' ? null : new TextureLoader();
    const resources = [];
    let ready = 0;
    const load = (src) => {
        if (!loader)
            return null;
        const tx = loader.load(src, () => { ready++; });
        resources.push(tx);
        tx.colorSpace = SRGBColorSpace;
        tx.minFilter = LinearFilter;
        tx.magFilter = LinearFilter;
        tx.generateMipmaps = false;
        return tx;
    };
    const a = surface([1475, 307, 1670, 507], .015);
    const patchMat = new MeshBasicMaterial({ map: load(ferrisCleanData), transparent: true, depthTest: true, depthWrite: false, toneMapped: false });
    const clean = new Mesh(a.g, patchMat);
    clean.position.copy(a.p);
    clean.renderOrder = 2;
    clean.name = 'Park / tightly feathered wheel background';
    clean.visible = false;
    const sup0 = surface([1486, 399, 1652, 504], .091);
    const supMat = new MeshBasicMaterial({ map: load(ferrisSupportData), transparent: true, depthTest: true, depthWrite: false, toneMapped: false });
    const support = new Mesh(sup0.g, supMat);
    support.position.copy(sup0.p);
    support.renderOrder = 19;
    support.name = 'Park / original upright A-frame occlusion';
    support.visible = false;
    const wheelGeo = wheelGeometry();
    const wheelMat = new ShaderMaterial({ uniforms: { uTime: { value: 0 }, uAngle: { value: 0 }, uShow: { value: 0 }, uV6: { value: 0 }, uSize: { value: new Vector2(wheelRadius[0] * pixel, wheelRadius[1] * pixel) } },
        vertexShader: wheelVS, fragmentShader: wheelFS, transparent: true, depthTest: true, depthWrite: false, side: DoubleSide, toneMapped: false });
    const wheel = new Mesh(wheelGeo, wheelMat);
    wheel.position.copy(point(wheelCenter[0] / w, wheelCenter[1] / h, .044));
    wheel.renderOrder = 8;
    wheel.name = 'Park / rotating Ferris wheel metal ';
    wheel.frustumCulled = false;
    wheel.visible = false;
    const cg = new PlaneGeometry(27 * pixel, 31 * pixel);
    cg.rotateX(-Math.PI * .5);
    const cm = new MeshBasicMaterial({ map: load(ferrisCabinData), transparent: true, alphaTest: .02, depthWrite: false, depthTest: true, toneMapped: false });
    const cabins = new InstancedMesh(cg, cm, 14);
    cabins.frustumCulled = false;
    cabins.renderOrder = 9;
    cabins.name = 'Park / vertically suspended original gondolas';
    cabins.visible = false;
    const cab = new Object3D(), lines = halo(), car = makeCarouselV3();
    group.add(clean, wheel, lines.mesh, cabins, support, car.root);
    let age = 0;
    return {
        id: 'park', bounds,
        update(f) {
            age = (age + Math.max(0, Math.min(.10, f.dt)) * (f.reduced ? .58 : 1)) % 18800;
            const v6 = !!f.creativeEnvironment;
            const t = v6 && f.reduced ? 0 : age, q = t * .204 + .31;
            wheelMat.uniforms.uV6.value = lines.m.uniforms.uV6.value = v6 ? 1 : 0;
            wheelMat.forceSinglePass = v6;
            const boost = f.show < 0 ? 0 : clamp(f.show * .87) * clamp((4.8 - f.show) * .52);
            car.update(f);
            wheelMat.uniforms.uTime.value = t;
            wheelMat.uniforms.uAngle.value = q;
            wheelMat.uniforms.uShow.value = boost;
            lines.m.uniforms.uT.value = t;
            lines.m.uniforms.uDetail.value = f.detail;
            lines.m.uniforms.uShow.value = boost;
            const loaded = ready >= 3;
            clean.visible = wheel.visible = lines.mesh.visible = support.visible = cabins.visible = loaded;
            if (loaded) {
                // Carriage art is not rotated by wheel phase: it remains upright and only orbits.
                for (let i = 0; i < 14; i++) {
                    const a = i * TAU / 14 + q, x = Math.cos(a) * .973, y = Math.sin(a) * .973;
                    const bx = wheelCenter[0] + wheelRadius[0] * (x - .108 * y) + 1.2;
                    const by = wheelCenter[1] + wheelRadius[1] * (y + .009) + 9.4;
                    const b = point(bx / w, by / h, .067 + .001 * Math.sin(a));
                    cab.position.copy(b);
                    const z = 1.0 + .036 * Math.cos(a + .47);
                    cab.scale.set(z, 1, z);
                    cab.rotation.y = v6 ? (f.reduced ? 0 : .036 * Math.sin(a + .61) + .021 * Math.sin(a - t * .41)) : .028 * Math.sin(a * 1.11 + t * .38);
                    cab.updateMatrix();
                    cabins.setMatrixAt(i, cab.matrix);
                }
                cabins.instanceMatrix.needsUpdate = true;
            }
            return 0;
        },
        dispose() {
            group.remove(clean, wheel, lines.mesh, cabins, support, car.root);
            a.g.dispose();
            patchMat.dispose();
            sup0.g.dispose();
            supMat.dispose();
            wheelGeo.dispose();
            wheelMat.dispose();
            cg.dispose();
            cm.dispose();
            cabins.dispose();
            lines.g.dispose();
            lines.m.dispose();
            car.dispose();
            resources.forEach(tx => tx.dispose());
        },
    };
};
