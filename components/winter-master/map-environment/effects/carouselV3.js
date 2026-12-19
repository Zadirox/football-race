import { BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Mesh, Object3D, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3, } from 'three';
import { point, WIDTH } from '../coords';
const W = 1774, H = 887, PX = WIDTH / W, CX = 1263, CY = 627.6;
const COUNT = 10, TAU = 2 * Math.PI;
const HORSE_ORBIT = 34.5;
const RADIAL_VEL = .346;
const projection = `
 // Matte follows the painted scalloped eave, uprights and fixed plinth, not a generic ellipse.
 // Everything north of the opening remains the original stationary source artwork/HD tiles.
 float cover(vec2 p){
   float u=(p.x-1263.)/52.;
   float x=abs(u),q=sqrt(max(0.,1.-u*u));
   float roof=598.9+16.29*pow(q,1.11)+.92*u+.24*cos(u*18.)*q;
   float bottom=629.9+15.37*q+.50*u;
   float side=1.-smoothstep(.930,1.00,x);
   return smoothstep(roof-.24,roof+1.55,p.y)*(1.-smoothstep(bottom-1.6,bottom,p.y))*side;
 }`;
function floor() {
    const p = new PlaneGeometry(112 * PX, 57 * PX);
    p.rotateX(-Math.PI * .5);
    const m = new ShaderMaterial({
        uniforms: { uT: { value: 0 }, uShow: { value: 0 }, uDetail: { value: 1 }, uReduced: { value: 0 } },
        vertexShader: `varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `
    varying vec2 vUV;uniform float uT,uShow,uDetail,uReduced;
    const float TAU=6.28318530718;
    ${projection}
    float ring(float p,float r,float w){return exp(-pow(abs(p-r)/w,2.));}
    float noise(vec2 q){
      vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
      float a=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453),
            b=fract(sin(dot(i+vec2(1.,0),vec2(127.1,311.7)))*43758.5453),
            c=fract(sin(dot(i+vec2(0,1.),vec2(127.1,311.7)))*43758.5453),
            d=fract(sin(dot(i+1.,vec2(127.1,311.7)))*43758.5453);
      return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
    }
    void main(){
      vec2 pix=vec2(1207.+vUV.x*112.,594.5+(1.-vUV.y)*57.);
      float matte=cover(pix);
      if(matte<.003)discard;
      vec2 d=(pix-vec2(1263.,627.6))/vec2(49.8,18.);
      float rad=length(d),a=atan(d.y,d.x),phase=a-uT*${RADIAL_VEL.toFixed(5)};
      vec2 grainUV=vec2(d.x*cos(uT*.346)+d.y*sin(uT*.346),-d.x*sin(uT*.346)+d.y*cos(uT*.346));
      float grains=noise(vec2(grainUV.x*49.,grainUV.y*8.))*.66+noise(grainUV*vec2(23.,5.))*.34;
      float narrow=pow(.5+.5*cos(phase*14.+rad*.23),18.);
      float plank=.27+.73*grains;
      float relief=(.095*grains+.043*noise(pix*vec2(.31,.77)))*uDetail;
      float warm=exp(-dot((pix-vec2(1234.5,628.))/vec2(30.,12.),(pix-vec2(1234.5,628.))/vec2(30.,12.)));
      vec3 deck=mix(vec3(.092,.029,.012),vec3(.445,.150,.047),plank);
      deck*=1.-narrow*.29;
      deck+=vec3(.28,.116,.032)*warm+relief;
      float stripe=ring(rad,.878,.043)-ring(rad,.878,.022)*.65;
      float metalInlay=(ring(rad,.934,.017)+.60*ring(rad,.794,.018))*(.64+.36*grains);
      float darkTrim=ring(rad,.874,.056);
      deck=mix(deck,vec3(.22,.031,.012),darkTrim*.80);
      deck+=vec3(.59,.258,.062)*metalInlay+vec3(.32,.058,.018)*stripe*.54;
      float engraved=pow(.5+.5*cos(phase*12.),42.)*ring(rad,.83,.038);
      deck+=vec3(.60,.27,.065)*engraved;
      float shadow=0.;
      for(int k=0;k<10;k++){
        float f=float(k),dir=f*TAU/10.+uT*${RADIAL_VEL.toFixed(5)}+.123;
        vec2 center=vec2(1263.+cos(dir)*34.5,627.6+sin(dir)*13.8);
        vec2 q=(pix-center)/vec2(7.10,2.6);
        float weight=.42+.11*sin(uT*2.9+f*1.50);
        shadow+=exp(-dot(q,q))*weight;
      }
      deck*=1.-min(shadow,.60);
      float edge=clamp((abs(d.x)-.82)*4.,0.,1.);
      float howWarm=.63+.37*sin(uT*.68);
      float bulbs=pow(.5+.5*cos(phase*24.+uT*1.15),25.)*ring(rad,.91,.021)*smoothstep(-.30,.3,d.y);
      float scallop=.5+.5*cos(pix.x*.246+sin(pix.x*.098)*.85);
      float darkRibbon=pow(scallop,2.0)*exp(-pow((pix.y-614.2)/5.5,2.));
      vec3 insideWarm=mix(vec3(.065,.017,.007),vec3(.36,.12,.028),warm);
      insideWarm+=vec3(.14,.035,.01)*darkRibbon*(.68+.32*grains);
      float floorMask=smoothstep(.82,1.,1.-max(0.,rad-1.))*smoothstep(-.60,-.04,d.y);
      vec3 color=mix(insideWarm,deck,floorMask);
      color*=1.-.24*edge;
      color+=vec3(.68,.35,.078)*bulbs*(.63+.20*howWarm+uShow*.37);
      gl_FragColor=vec4(color,matte);
      #include <colorspace_fragment>
    }`,
        transparent: true, depthTest: true, depthWrite: false, side: DoubleSide, toneMapped: false,
    });
    const mesh = new Mesh(p, m);
    mesh.position.copy(point(CX / W, 623 / H, .057));
    mesh.renderOrder = 10;
    mesh.name = 'Park V3 / stationary canopy aperture and rotating timber deck';
    return { mesh, p, m };
}
const actorVS = `
 attribute vec3 aTint;attribute vec3 aShade; attribute float aFinish;
 varying vec3 vTint,vNormal,vLocal,vV;varying float vFinish;varying vec2 vPix;
 void main(){
   vec4 actual=instanceMatrix*vec4(position,1.);
   vec3 norm=normalize(mat3(instanceMatrix)*normal);
   vTint=mix(aShade,aShade*aTint,.86*step(aFinish,.49));vFinish=aFinish;vNormal=norm;
   vLocal=position;vV=actual.xyz;
   vPix=vec2(1263.+actual.x,627.6+actual.z*.4-actual.y*.895);
   float depth=.079+.00033*(actual.z*.74+actual.y*.45);
   vec3 p=vec3((vPix.x/1774.-.5)*20.,depth,(vPix.y/887.-.5)*10.);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const actorFS = `
 uniform float uT,uShow;
 varying vec3 vTint,vNormal,vLocal,vV;varying float vFinish;varying vec2 vPix;
 ${projection}
 void main(){
   float clip=cover(vPix);
   if(clip<.12)discard;
   vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
   vec3 eye=normalize(vec3(.025,.53,.85));
   vec3 warm=normalize(vec3(-.72,.59,.36));
   vec3 white=normalize(vec3(.35,.52,.70));
   float k=.5+.5*dot(n,warm),q=.5+.5*dot(n,white);
   float occ=.77+.23*clamp((vV.y+2.)/11.,0.,1.);
   float hem=.70+.30*clamp((vV.z+40.)/80.,0.,1.);
   float spec=pow(max(0.,dot(n,normalize(eye+warm))),mix(18.,34.,vFinish));
   float rim=pow(1.-clamp(dot(n,eye),0.,1.),2.);
   float left=exp(-pow((vV.x+26.)/21.,2.));
   vec3 color=vTint*(.34+.42*k+.14*q)*occ*hem;
   color+=vTint*vec3(1.,.51,.19)*(.56*left);
   color+=vec3(1.,.61,.26)*(spec*(.30+.54*vFinish)+rim*.12);
   if(vFinish>.76){
     float coil=.68+.32*cos(vLocal.y*7.7+atan(vLocal.z,vLocal.x)*2.7);
     color*=coil;
     color+=vec3(1.,.65,.24)*spec*.18;
   }
   color*=1.+uShow*.13;
   gl_FragColor=vec4(color,clip);
   #include <colorspace_fragment>
 }`;
function horseGeometry(detail) {
    const components = [];
    const tint = (x, s, color, finish = .18, ang = 0) => {
        if (!detail && Math.max(...s) < .23)
            return;
        components.push({ source: new SphereGeometry(1, detail ? 12 : 8, detail ? 8 : 5), color, finish, x, scale: s, angle: ang });
    };
    const tube = (p, w, col, finish = .54, seg = 9) => {
        const curve = new CatmullRomCurve3(p.map(v => new Vector3(...v)));
        if (!detail && w < .12)
            return;
        components.push({ source: new TubeGeometry(curve, detail ? seg : Math.max(3, Math.floor(seg * .57)), w, detail ? 6 : 5, false), color: col, finish });
    };
    // Sculpted silhouette: barrel, croup, withers, arched neck, jaw, muzzle and ears.
    tint([-.35, 6.6, 0], [4.05, 1.95, 1.33], '#ffdaa7', .18, -.045);
    tint([-2.93, 6.63, 0], [1.83, 1.99, 1.36], '#f4c18a', .19, -.12);
    tint([2.35, 6.95, 0], [1.82, 1.75, 1.20], '#f6ce99', .18, .05);
    tint([3.35, 8.35, 0], [1.96, 2.20, .91], '#efc68e', .17, -.55);
    tint([4.14, 9.37, 0], [1.65, 1.68, .78], '#ffd4a0', .18, -.56);
    tint([5.26, 9.64, 0], [1.15, 1.05, .75], '#f9d1a5', .18, -.49);
    tint([6.12, 9.06, 0], [1.06, .68, .67], '#e9b687', .20, -.44);
    tint([6.52, 8.94, 0], [.57, .49, .59], '#d7a375', .22, .01);
    for (const sg of [-1, 1]) {
        components.push({ source: new ConeGeometry(.36, 1.72, 7, 1, false), color: '#e4af76', finish: .22, x: [4.95, 11.08, sg * .52], scale: [1, .92, 1], angle: -.30 });
        tint([5.35, 9.92, sg * .70], [.202, .15, .13], '#29161a', .70, -.09);
        tint([5.39, 9.95, sg * .79], [.06, .056, .039], '#ffd3a0', .70, -.09);
        tint([6.67, 9.04, sg * .46], [.125, .105, .10], '#432c29', .61, 0);
    }
    // Four curved carved legs in distinct canter poses, plus bronze hooves.
    const leg = [
        [[2.28, 6.12, .99], [2.68, 4.90, .92], [3.58, 4.55, .88], [4.78, 4.48, .81], [5.05, 3.98, .83]],
        [[1.82, 6.14, -.96], [2.27, 4.84, -.99], [2.84, 3.99, -.92], [3.09, 2.84, -.85], [2.98, 2.39, -.88]],
        [[-2.85, 5.93, .98], [-3.79, 4.63, .98], [-4.25, 4.09, .92], [-4.32, 3.39, .90], [-4.73, 3.02, .86]],
        [[-2.46, 5.88, -1.0], [-3.34, 4.49, -1.02], [-2.99, 3.89, -.97], [-1.96, 3.72, -.92], [-1.73, 3.1, -.97]],
    ];
    leg.forEach((v, i) => {
        tube(v, i === 0 || i === 2 ? .37 : .32, '#f3c38d', .18, 13);
        const z = v.at(-1);
        tint(z, [.42, .27, .39], '#513a26', .49, i === 0 ? -.3 : .04);
    });
    // Flowing carved mane and tail, stitched red velvet saddle and straps.
    tube([[4.72, 10.45, -.08], [3.62, 10.54, -.22], [2.85, 10.30, -.26], [1.97, 9.58, -.38], [1.80, 8.73, -.50]], .39, '#9b4b1f', .38, 15);
    for (let i = 0; i < 4; i++)
        tube([[4.39 - i * .49, 10.32 - i * .19, -.10], [3.1 - i * .25, 10.02 - i * .31, -.34], [2.48 - i * .27, 9.21 - i * .22, -.59]], .14, '#dc9e53', .47, 8);
    tube([[-4.04, 7.12, 0], [-5.58, 7.18, -.04], [-6.93, 6.64, -.10], [-7.61, 5.73, -.04], [-7.56, 5.27, .10]], .35, '#9f5128', .28, 15);
    tube([[-5.10, 7.26, -.04], [-6.26, 7.15, -.08], [-7.48, 6.33, -.15], [-7.76, 5.59, -.06]], .12, '#dc9e56', .44, 11);
    tint([.30, 8.07, 0], [1.86, .51, 1.35], '#8c1f24', .53, .022);
    tint([.39, 8.43, 0], [1.47, .38, 1.13], '#4b2120', .47, -.014);
    for (const sg of [-1, 1]) {
        tube([[-1.55, 8.02, sg * 1.15], [-.60, 7.56, sg * 1.33], [.61, 7.61, sg * 1.37], [1.62, 8.09, sg * 1.13]], .115, '#ffd267', .72, 10);
        tube([[1.00, 7.96, sg * 1.23], [.81, 7.13, sg * 1.34], [.65, 6.60, sg * 1.31]], .12, '#914023', .54);
        tube([[5.12, 9.46, sg * .61], [4.29, 8.52, sg * .73], [3.12, 8.13, sg * .78], [1.19, 7.98, sg * .76]], .087, '#a94e37', .55, 11);
        tube([[6.29, 9.05, sg * .54], [6.02, 9.46, sg * .59], [5.76, 9.21, sg * .70]], .104, '#ffd277', .79);
    }
    return parts(components);
}
function parts(pieces) {
    const pos = [], norm = [], shade = [], finish = [];
    const a = new Vector3(), b = new Vector3(), q = new Quaternion(), axis = new Vector3(0, 0, 1);
    for (const { source, color, finish: kind, x, scale, angle } of pieces) {
        const g = source.index ? source.toNonIndexed() : source;
        const c = new Color(color), p = g.getAttribute('position'), n = g.getAttribute('normal');
        q.setFromAxisAngle(axis, angle ?? 0);
        for (let j = 0; j < p.count; j++) {
            a.fromBufferAttribute(p, j);
            b.fromBufferAttribute(n, j);
            if (scale) {
                a.set(a.x * scale[0], a.y * scale[1], a.z * scale[2]);
                b.set(b.x / scale[0], b.y / scale[1], b.z / scale[2]).normalize();
            }
            a.applyQuaternion(q);
            b.applyQuaternion(q);
            if (x) {
                a.x += x[0];
                a.y += x[1];
                a.z += x[2];
            }
            pos.push(a.x, a.y, a.z);
            norm.push(b.x, b.y, b.z);
            shade.push(c.r, c.g, c.b);
            finish.push(kind);
        }
        if (g !== source)
            g.dispose();
        source.dispose();
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(norm, 3));
    g.setAttribute('aShade', new Float32BufferAttribute(shade, 3));
    g.setAttribute('aFinish', new Float32BufferAttribute(finish, 1));
    return g;
}
export function makeCarouselV3() {
    const root = new Group();
    root.name = 'Park V3 / Horse Carousel';
    root.renderOrder = 0;
    const deck = floor();
    root.add(deck.mesh);
    const actor = new ShaderMaterial({
        uniforms: { uT: { value: 0 }, uShow: { value: 0 } }, vertexShader: actorVS, fragmentShader: actorFS,
        transparent: true, depthTest: true, depthWrite: true, side: DoubleSide, toneMapped: false,
    });
    const horse = horseGeometry(true), horseLite = horseGeometry(false);
    const pole = parts([
        { source: new CylinderGeometry(.32, .33, 21.5, 7, 1), x: [0, 10.75, 0], color: '#ffc456', finish: .91 },
        { source: new SphereGeometry(.47, 8, 7), x: [0, 1.09, 0], color: '#db8733', finish: .70 },
        { source: new CylinderGeometry(.49, .53, .44, 9, 1), x: [0, .69, 0], color: '#e7a14d', finish: .74 },
    ]);
    const pastel = ['#fff2d6', '#f3d9b6', '#f7a878', '#ffe6c3', '#c76c4c', '#fff0d4', '#d8b381', '#f2d89a', '#e79270', '#dcad7a'];
    const tints = new Float32Array(COUNT * 3);
    pastel.forEach((s, i) => { const c = new Color(s); tints.set([c.r, c.g, c.b], i * 3); });
    horse.setAttribute('aTint', new InstancedBufferAttribute(tints, 3));
    horseLite.setAttribute('aTint', new InstancedBufferAttribute(tints.slice(), 3));
    pole.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(COUNT * 3).fill(1), 3));
    const spindleParts = [
        { source: new CylinderGeometry(7.5, 8.9, 19.5, 32, 1), x: [0, 10.36, 0], color: '#692219', finish: .58 },
        { source: new CylinderGeometry(8.8, 9.2, 1.15, 32, 1), x: [0, .95, 0], color: '#ca8134', finish: .79 },
        { source: new CylinderGeometry(8.4, 8.8, .51, 32, 1), x: [0, 2.14, 0], color: '#ffd770', finish: .75 },
        { source: new CylinderGeometry(8.18, 8.19, .67, 32, 1), x: [0, 8.79, 0], color: '#d89f51', finish: .79 },
        { source: new CylinderGeometry(7.77, 7.77, .57, 32, 1), x: [0, 15.57, 0], color: '#eeba57', finish: .81 },
    ];
    for (let k = 0; k < 8; k++) {
        const a = k * TAU / 8;
        const p = (r, h) => new Vector3(Math.cos(a) * r, h, Math.sin(a) * r);
        const guide = new CatmullRomCurve3([p(8.55, 2.27), p(8.51, 5.63), p(8.23, 9.91), p(7.95, 15.28)]);
        spindleParts.push({ source: new TubeGeometry(guide, 8, .35, 6, false), color: '#f8c56d', finish: .72 });
        const z = p(8.6, 6.17);
        spindleParts.push({ source: new SphereGeometry(.91, 9, 7), color: k % 2 ? '#e1ac55' : '#f0cf75', finish: .66, x: [z.x, z.y, z.z], scale: [.60, 1.32, .60] });
    }
    const spindle = parts(spindleParts);
    spindle.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3));
    const column = new InstancedMesh(spindle, actor, 1);
    column.frustumCulled = false;
    column.renderOrder = 14;
    column.name = 'Park V3 / rotating painted brass centre drum';
    const steeds = new InstancedMesh(horseLite, actor, COUNT);
    const poles = new InstancedMesh(pole, actor, COUNT);
    steeds.name = 'Park V3 / sculpted wooden horses - rotating and gently rising';
    poles.name = 'Park V3 / twisted brass gallop poles';
    steeds.renderOrder = 16;
    poles.renderOrder = 15;
    steeds.frustumCulled = poles.frustumCulled = false;
    root.add(column, poles, steeds);
    const pm = new Object3D(), hm = new Object3D(), center = new Object3D();
    let age = 0;
    return {
        root,
        update(f) {
            age = (age + Math.min(.10, Math.max(0, f.dt)) * (f.reduced ? .60 : 1)) % (TAU * 138 / RADIAL_VEL);
            const gain = f.show < 0 ? 0 : Math.min(1, f.show * .49) * Math.max(0, Math.min(1, (6 - f.show) * .72));
            deck.m.uniforms.uT.value = age;
            deck.m.uniforms.uShow.value = gain;
            deck.m.uniforms.uReduced.value = f.reduced ? 1 : 0;
            deck.m.uniforms.uDetail.value = f.detail;
            actor.uniforms.uT.value = age;
            actor.uniforms.uShow.value = gain;
            const extent = f.viewport[2] - f.viewport[0];
            const high = f.quality !== 'low' && extent < .59;
            steeds.geometry = high ? horse : horseLite;
            center.rotation.y = age * RADIAL_VEL;
            center.updateMatrix();
            column.setMatrixAt(0, center.matrix);
            column.instanceMatrix.needsUpdate = true;
            for (let k = 0; k < COUNT; k++) {
                const a = k * TAU / COUNT + age * RADIAL_VEL + .123;
                const x = Math.cos(a) * HORSE_ORBIT, z = Math.sin(a) * HORSE_ORBIT;
                const bump = (.41 + .84 * Math.sin(age * 2.55 + k * 1.63)) * (f.reduced ? .35 : 1);
                const yaw = -a - Math.PI * .5;
                pm.position.set(x, 0, z);
                pm.rotation.y = yaw;
                pm.updateMatrix();
                hm.position.set(x, bump, z);
                hm.rotation.y = yaw;
                hm.rotation.z = .034 * Math.sin(age * 2.55 + k * 1.63);
                hm.scale.set(1.26, 1.19, 1.22);
                hm.updateMatrix();
                poles.setMatrixAt(k, pm.matrix);
                steeds.setMatrixAt(k, hm.matrix);
            }
            poles.instanceMatrix.needsUpdate = steeds.instanceMatrix.needsUpdate = true;
        },
        dispose() {
            root.clear();
            horse.dispose();
            horseLite.dispose();
            pole.dispose();
            spindle.dispose();
            steeds.dispose();
            poles.dispose();
            column.dispose();
            actor.dispose();
            deck.p.dispose();
            deck.m.dispose();
        },
    };
}
