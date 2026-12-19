import { AdditiveBlending, BufferAttribute, BufferGeometry, NormalBlending, Points, ShaderMaterial, } from 'three';
import { FULL, hash, point } from '../coords';
// Surveyed directly against the approved 1774×887 art, read on a proportional 1500×750 grid.
// Values describe centers of existing lit windows, lantern bulbs, and decorative lights;
// overlays are light only, not added buildings. Tag: 0=window, 1=lantern, 2=garland.
export const districtLights = [
    [113, 50, 0], [132, 45, 0], [145, 46, 0], [152, 41, 0], [234, 28, 1], [282, 19, 0], [298, 18, 0],
    [341, 24, 0], [371, 24, 0], [417, 39, 1], [444, 37, 0], [634, 29, 1], [756, 35, 0], [772, 36, 0],
    [817, 24, 0], [978, 18, 0], [1004, 36, 1], [1158, 18, 0], [794, 106, 0], [801, 110, 0], [879, 143, 0],
    [922, 107, 0], [921, 128, 0], [112, 303, 0], [125, 306, 0], [143, 306, 0], [149, 310, 0], [162, 324, 0],
    [176, 319, 0], [195, 318, 0], [210, 334, 1], [111, 328, 1], [130, 420, 0], [165, 405, 0], [185, 428, 0],
    [239, 466, 0], [251, 461, 0], [291, 616, 1], [386, 611, 1], [519, 572, 0], [552, 570, 0], [409, 419, 0],
    [429, 428, 0], [453, 428, 0], [485, 441, 0], [496, 436, 0], [516, 446, 0], [471, 320, 0], [493, 295, 0],
    [580, 289, 0], [583, 304, 0], [616, 281, 0], [646, 276, 0], [664, 279, 0], [688, 290, 2], [906, 297, 0],
    [921, 305, 0], [953, 317, 2], [976, 346, 0], [1005, 347, 0], [1031, 343, 0], [1044, 322, 1], [1049, 368, 0],
    [855, 525, 0], [861, 527, 0], [882, 530, 0], [897, 549, 1], [918, 559, 0], [933, 580, 0], [958, 726, 0],
    [977, 726, 0], [1074, 737, 0], [1165, 743, 0], [1256, 734, 1], [1360, 730, 0], [1378, 741, 0], [1437, 689, 0],
    [1448, 693, 0], [1462, 697, 0], [1485, 687, 0], [1475, 690, 1],
];
// Dark chimney caps at the root of painted smoke, aligned to the same grid, in screen-fit order.
export const districtChimneys = [
    [803, 82, .70], [618, 235, .78], [516, 420, .82], [861, 493, .69],
    [929, 81, .57], [872, 491, .53], [147, 263, .59], [1444, 670, .66],
];
const pxToU = 1500, pxToV = 750;
const maxPuffs = 8;
const glowCount = { low: 30, medium: 50, high: 72, ultra: districtLights.length };
const smokeCount = { low: 14, medium: 25, high: 43, ultra: districtChimneys.length * maxPuffs };
const glowVert = /* glsl */ `
 attribute vec3 aGlow;
 uniform float uTime;
 uniform float uPixels;
 uniform float uCalm;
 varying float vAlpha;
 varying float vRole;
 void main(){
  float i=aGlow.x, r=aGlow.y, role=aGlow.z;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_PointSize=clamp(.5*uPixels*abs(projectionMatrix[1][1])*r,1.8,29.);
  float shimmer=.59+.21*sin(uTime*(.59+.33*i)+6.283*i)+.14*sin(uTime*.36+i*21.);
  float quiet=role<.5?.71:role<1.5?.88:1.;
  vRole=role;vAlpha=quiet*mix(shimmer,.46,uCalm);
 }`;
const glowFrag = /* glsl */ `
 varying float vAlpha;
 varying float vRole;
 uniform float uV6;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=length(p*vec2(1.,vRole<.5?.86:1.));
  float halo=exp(-r*r*5.7)*(1.-smoothstep(.72,1.,r));
  float core=exp(-r*r*30.);
  float a=(.081*halo+.085*core)*vAlpha;
  if(a<.003) discard;
  vec3 c=mix(vec3(1.,.32,.014),vec3(1.,.74,.34),core);
  if(uV6>.5){
   float drop=exp(-pow(abs(p.x*3.1),2.)-pow(abs((p.y-.27)*2.65),2.));
   float glass=exp(-pow(abs(p.x*5.),2.)-pow(abs(p.y*4.6),2.));
   float lamp=smoothstep(.35,1.,vRole)*(1.-smoothstep(1.47,1.9,vRole));
   a=(.049*halo+.104*core+lamp*(.022*drop+.045*glass))*vAlpha;
   c=mix(vec3(.84,.24,.046),vec3(1.,.84,.51),max(core,.38*glass));
  }
  gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
 }`;
const smokeVert = /* glsl */ `
 attribute vec4 aSmoke;
 uniform float uTime;
 uniform float uPixels;
 uniform float uCalm;
 varying float vAlpha;
 varying float vAngle;
 varying vec2 vWarp;
 void main(){
  float phase=aSmoke.x, seed=aSmoke.y, size=aSmoke.z;
  float cycle=mix(8.9,12.3,seed);
  float ps=fract(uTime/cycle+phase);
  float bend=sin(ps*4.4+seed*3.3+uTime*.24);
  vec3 p=position;
  // Motion stays visually north/up in the painted image; no opaque billboards or deep floating volume.
  p.x+=ps*ps*(.12+seed*.21)+(.042+ps*.073)*bend*ps;
  p.z-=ps*(.18+size*.22)+sin(uTime*.31+seed*3.9)*.055*ps;
  p.y+=ps*.017;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  float diameter=mix(.054,.373,ps)*(.65+.44*size);
  gl_PointSize=clamp(.5*uPixels*abs(projectionMatrix[1][1])*diameter,2.2,42.);
  vAlpha=smoothstep(.03,.20,ps)*(1.-smoothstep(.55,1.,ps))*aSmoke.w*(1.-uCalm*.31);
  vAngle=seed*6.283+ps*1.67;
  vWarp=vec2(ps,seed);
 }`;
const smokeFrag = /* glsl */ `
 varying float vAlpha;
 varying float vAngle;
 varying vec2 vWarp;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float c=cos(vAngle),s=sin(vAngle);
  p=mat2(c,-s,s,c)*p;
  float r=length(p);
  vec2 q0=p-vec2(.24,-.12),q1=p+vec2(.31,-.23),q2=p+vec2(.06,.34);
  float flecks=.46*exp(-dot(q0,q0)*5.7)+.39*exp(-dot(q1,q1)*7.)+.36*exp(-dot(q2,q2)*6.7);
  float sheet=(.68*exp(-dot(p,p)*3.9)+flecks*.51)*(1.-smoothstep(.61,1.,r));
  float a=vAlpha*sheet*.28;
  if(a<.003) discard;
  gl_FragColor=vec4(.71+vWarp.x*.06,.76+vWarp.x*.07,.83+vWarp.x*.08,a);
  #include <colorspace_fragment>
 }`;
const setup = (values, attribute, meta, n) => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(values, 3));
    geo.setAttribute(attribute, new BufferAttribute(meta, n));
    geo.setDrawRange(0, 0);
    return geo;
};
export const districts = ({ group }) => {
    const windowsPos = new Float32Array(districtLights.length * 3);
    const windowsData = new Float32Array(districtLights.length * 3);
    // Interleave regions so each preset retains windows throughout the district, not one end of the image.
    const permutation = Array.from(districtLights, (_, i) => i).sort((a, b) => hash(a * 2.7 + .3) - hash(b * 2.7 + .3));
    permutation.forEach((j, i) => {
        const [x, y, kind] = districtLights[j];
        const p = point(x / pxToU, y / pxToV, .032);
        windowsPos.set([p.x, p.y, p.z], i * 3);
        windowsData.set([hash(j + .5), (kind === 1 ? .176 : kind === 2 ? .138 : .112) * (.83 + .32 * hash(j * 7.7)), kind], i * 3);
    });
    const smokePos = new Float32Array(districtChimneys.length * maxPuffs * 3);
    const smokeData = new Float32Array(districtChimneys.length * maxPuffs * 4);
    for (let row = 0; row < maxPuffs; row++) {
        districtChimneys.forEach(([x, y, d], j) => {
            const i = row * districtChimneys.length + j;
            const p = point(x / pxToU, y / pxToV, .053);
            smokePos.set([p.x, p.y, p.z], i * 3);
            smokeData.set([(row + hash(j * 4.17)) / maxPuffs, hash(j * 3.21 + .53), hash(j * 2.19 + .44), d], i * 4);
        });
    }
    const glowGeo = setup(windowsPos, 'aGlow', windowsData, 3);
    const hazeGeo = setup(smokePos, 'aSmoke', smokeData, 4);
    const u = () => ({ uTime: { value: 0 }, uPixels: { value: 1 }, uCalm: { value: 0 }, uV6: { value: 0 } });
    const glowMat = new ShaderMaterial({ uniforms: u(), vertexShader: glowVert, fragmentShader: glowFrag, transparent: true,
        blending: AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false });
    const hazeMat = new ShaderMaterial({ uniforms: u(), vertexShader: smokeVert, fragmentShader: smokeFrag, transparent: true,
        blending: NormalBlending, depthWrite: false, depthTest: true, toneMapped: false });
    const lights = new Points(glowGeo, glowMat);
    lights.frustumCulled = false;
    lights.renderOrder = 3;
    lights.name = 'Кварталы: существующие окна, фонари и гирлянды';
    const puffs = new Points(hazeGeo, hazeMat);
    puffs.frustumCulled = false;
    puffs.renderOrder = 5;
    puffs.name = 'Кварталы: лёгкий дым существующих труб';
    lights.visible = puffs.visible = false;
    group.add(lights, puffs);
    let clock = 0;
    return {
        id: 'districts', bounds: FULL, demand: districtLights.length + districtChimneys.length * maxPuffs,
        update(f) {
            clock += Math.max(0, Math.min(f.dt, .15)) * (f.reduced ? .27 : 1);
            const top = Math.max(0, Math.floor(f.budget));
            const gMax = glowCount[f.quality];
            const sMax = Math.ceil(smokeCount[f.quality] * (f.reduced ? .50 : 1));
            let s = Math.min(sMax, Math.floor(top * .42));
            let g = Math.min(gMax, top - s);
            s = Math.min(sMax, top - g);
            g = Math.min(gMax, top - s);
            lights.visible = g > 0;
            puffs.visible = s > 0;
            glowGeo.setDrawRange(0, g);
            hazeGeo.setDrawRange(0, s);
            for (const material of [glowMat, hazeMat]) {
                material.uniforms.uTime.value = clock;
                material.uniforms.uPixels.value = Math.max(1, f.pixelHeight);
                material.uniforms.uCalm.value = f.reduced ? 1 : 0;
                material.uniforms.uV6.value = f.creativeEnvironment ? 1 : 0;
            }
            return g + s;
        },
        dispose() {
            lights.removeFromParent();
            puffs.removeFromParent();
            glowGeo.dispose();
            hazeGeo.dispose();
            glowMat.dispose();
            hazeMat.dispose();
        },
    };
};
