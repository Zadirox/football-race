import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Points, ShaderMaterial, } from 'three';
import { hash, intersects, point } from '../coords';
import { paintTrain, trainOffset } from './trainArt';
/** Painted positions sampled on a proportional 1600×800 registration grid. */
export const atlasPoint = (x, y, h) => point(x / 1600, y / 800, h);
const projection = `
 vec4 mv=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*mv;
 float fs=uPixels*.5*abs(projectionMatrix[1][1]) / (projectionMatrix[3][3]>.5 ? 1. : max(.001,-mv.z));
 gl_PointSize=clamp(fs*diameter,1.0,96.0);
`;
const smokeVS = `
 attribute vec4 info;
 attribute vec4 path;
 uniform float uTime,uPixels,uAlpha,uSnow,uFollow,uFixed,uOverview;
 float ease(float v){float p=clamp(v,0.,1.);return p*p*(3.-2.*p);}
 float railOffset(float time){
  float s=mod(max(0.,time)+3.6,23.);
  return s<8.5 ? 35.*ease(s/8.5) : s<11.1 ? 35. : s<19.7 ? 35.*(1.-ease((s-11.1)/8.6)) : 0.;
 }
 varying float vAlpha,vSalt,vAge;
 void main(){
  float age=fract(uTime*(.14+.048*info.y)+info.x);
  float curve=smoothstep(.04,1.,age);
  vec3 p=position;
  float tShift=uFixed>=0. ? uFixed : railOffset(uTime-age*(5.2+info.y*1.3));
  p.x+=uFollow*tShift/80.;
  p.z-=uFollow*tShift*.188/80.;
  p.x+=path.x*curve + sin(age*8.+info.z)*age*path.z*.22;
  p.z+=path.y*curve + cos(age*7.13+info.z)*age*path.z*.31;
  p.x+=uSnow*age*path.z*.24;
  p.y+=min(.055,age*.045);
  float diameter=path.z*(.22+.78*age)*(.78+.36*info.y)*(1.+uFollow*uOverview*.08);
  vAge=age;vSalt=info.z;
  vAlpha=uAlpha*info.w*smoothstep(0.,.09,age)*(1.-smoothstep(.41,1.,age));
  ${projection}
 }`;
const smokeFS = `
 varying float vAlpha,vSalt,vAge;
 float hash2(vec2 a){return fract(sin(dot(a,vec2(12.9898,78.233)))*43758.5453);}
 float sn(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1.,0.)),f.x),mix(hash2(i+vec2(0.,1.)),hash2(i+1.),f.x),f.y);
 }
 void main(){
  vec2 q=gl_PointCoord*2.-1.;q.x*=1.04;
  float n=.66*sn(q*2.85+vSalt)+.34*sn(q*6.2-vSalt);
  float r=length(q+vec2(.045,-.11)*(n-.5));
  float mask=(1.-smoothstep(.03,1.,r))*(.49+n*.62);
  vec3 gray=mix(vec3(.29,.335,.415),vec3(.69,.74,.80),smoothstep(.18,.84,n));
  gray=mix(gray,vec3(.70,.615,.54),(1.-vAge)*.28);
  gl_FragColor=vec4(gray,vAlpha*mask);
  #include <colorspace_fragment>
 }`;
const glowVS = `
 attribute vec4 info;
 attribute vec3 ink;
 uniform float uTime,uPixels,uReduced,uV6;
 varying vec3 vInk;varying float vAlpha;
 void main(){
  vec3 p=position;float diameter=info.x;
  float a=sin(uTime*info.z+info.w);
  float b=sin(uTime*info.z*.43+info.w*1.32);
  vAlpha=info.y*(.70+.14*a+.10*b);
  if(uV6>.5)vAlpha=info.y*(.83+.072*a+.044*b);
  if(uReduced>.5)vAlpha=info.y*.72;
  vInk=ink;
  ${projection}
 }`;
const glowFS = `
 varying vec3 vInk;varying float vAlpha;uniform float uV6;
 void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=length(q);float h=exp(-r*r*5.7)*(1.-smoothstep(.45,1.,r));
  float k=exp(-r*r*31.0);
  vec3 color=vInk;
  float optical=.71*h+.27*k;
  if(uV6>.5){
   float pane=exp(-pow(abs(q.x*4.6),2.)-pow(abs(q.y*3.1),2.));
   float spill=exp(-pow(abs(q.x*2.35),2.)-pow(abs((q.y-.23)*2.65),2.))*(1.-smoothstep(.59,.96,r));
   optical=.48*h+.22*k+.15*spill+.115*pane;
   color=mix(vInk,vec3(.99,.88,.67),.39*k);
  }
  gl_FragColor=vec4(color,vAlpha*optical);
  #include <colorspace_fragment>
 }`;
// Small batched decorative lights are fixed map anchors, not part of particle quota.
export function cityGlows(group, lights, height = .061) {
    const g = new BufferGeometry(), p = new Float32Array(lights.length * 3);
    const attrs = new Float32Array(lights.length * 4), tint = new Float32Array(lights.length * 3);
    const col = new Color();
    for (let i = 0; i < lights.length; i++) {
        const l = lights[i], loc = atlasPoint(l.x, l.y, height);
        p.set([loc.x, loc.y, loc.z], i * 3);
        attrs.set([l.radius / 80, l.weight, l.period ?? (.68 + .69 * hash(i + 1)), hash(i + 763) * Math.PI * 2], i * 4);
        col.set(l.ink);
        tint.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('info', new BufferAttribute(attrs, 4));
    g.setAttribute('ink', new BufferAttribute(tint, 3));
    const m = new ShaderMaterial({ vertexShader: glowVS, fragmentShader: glowFS,
        uniforms: { uTime: { value: 0 }, uPixels: { value: 800 }, uReduced: { value: 0 }, uV6: { value: 0 } },
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false });
    const points = new Points(g, m);
    points.name = 'Chapter 02 • painted light registration';
    points.frustumCulled = false;
    points.renderOrder = 8;
    group.add(points);
    return {
        update(f) {
            m.uniforms.uPixels.value = f.pixelHeight;
            m.uniforms.uTime.value = f.time * (f.reduced ? .42 : 1);
            m.uniforms.uReduced.value = f.reduced ? 1 : 0;
            m.uniforms.uV6.value = f.creativeEnvironment ? 1 : 0;
        },
        dispose() { group.remove(points); g.dispose(); m.dispose(); },
    };
}
export function citySteam(group, sources, count, seed, followTrain = false) {
    const g = new BufferGeometry(), p = new Float32Array(count * 3), info = new Float32Array(count * 4), path = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
        const s = sources[i % sources.length], j = i + seed;
        const loc = atlasPoint(s.x + (hash(j + 16) - .5) * 2, s.y + (hash(j + 29) - .5) * 2, .050);
        p.set([loc.x, loc.y, loc.z], i * 3);
        info.set([hash(j + .8), hash(j + 41), hash(j + 1) * 15, s.opacity * (.70 + .30 * hash(j + 83))], i * 4);
        path.set([s.dx / 80 * (.76 + .40 * hash(j + .51)), s.dy / 80 * (.80 + .45 * hash(j + 8.1)), s.span / 80, 0], i * 4);
    }
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('info', new BufferAttribute(info, 4));
    g.setAttribute('path', new BufferAttribute(path, 4));
    const m = new ShaderMaterial({ vertexShader: smokeVS, fragmentShader: smokeFS,
        transparent: true, depthTest: true, depthWrite: false, toneMapped: false,
        uniforms: { uTime: { value: 0 }, uPixels: { value: 800 }, uAlpha: { value: 1 }, uSnow: { value: 0 },
            uFollow: { value: followTrain ? 1 : 0 }, uFixed: { value: -1 }, uOverview: { value: 0 } },
    });
    const dots = new Points(g, m);
    dots.name = 'Chapter 02 • bounded local steam';
    dots.frustumCulled = false;
    dots.renderOrder = 7;
    dots.visible = false;
    group.add(dots);
    return {
        update(f, bounds, stationShift = 0) {
            const active = intersects(f.viewport, bounds) ? Math.min(count, Math.max(0, Math.floor(f.budget)), Math.round(count * f.detail * (f.reduced ? .44 : 1))) : 0;
            dots.visible = active > 0;
            g.setDrawRange(0, active);
            m.uniforms.uTime.value = f.time * (f.reduced && !followTrain ? .45 : 1);
            m.uniforms.uPixels.value = f.pixelHeight;
            m.uniforms.uAlpha.value = (f.reduced ? .64 : 1) * (followTrain ? 1.17 + .28 * (f.overview ?? 0) : 1);
            m.uniforms.uSnow.value = f.snow;
            m.uniforms.uFixed.value = f.reduced ? stationShift : -1;
            m.uniforms.uOverview.value = f.overview ?? 0;
            return active;
        },
        dispose() { group.remove(dots); g.dispose(); m.dispose(); },
    };
}
const bounds = [.113, .075, .446, .328];
const stationLights = [
    // Round clock face and façade bay rows: registered to the existing yellows.
    { x: 306, y: 217, radius: 16, ink: '#ffc274', weight: .22 },
    { x: 269, y: 236, radius: 9, ink: '#ffb369', weight: .29 },
    { x: 293, y: 235, radius: 9, ink: '#ffc27d', weight: .26 },
    { x: 323, y: 226, radius: 9, ink: '#fdb974', weight: .19 },
    { x: 349, y: 230, radius: 9, ink: '#ffb869', weight: .28 },
    { x: 374, y: 233, radius: 10, ink: '#ffd28d', weight: .31 },
    { x: 578, y: 108, radius: 5, ink: '#ef7447', weight: .68, period: 1.04 },
    { x: 611, y: 112, radius: 5, ink: '#7be2a0', weight: .63, period: .86 },
    // Near platform posts remain warm.
    { x: 565.7, y: 179, radius: 12, ink: '#ffae59', weight: .30 },
    { x: 594, y: 173, radius: 11, ink: '#ffb66c', weight: .25 },
];
const rollingLights = [
    { x: 490, y: 182, radius: 7, ink: '#f7b672', weight: .35 },
    { x: 538, y: 164, radius: 8, ink: '#ffbc63', weight: .49 },
    { x: 563, y: 159, radius: 8, ink: '#ffb96a', weight: .53 },
    { x: 578, y: 156, radius: 7, ink: '#ffc97c', weight: .44 },
    { x: 607, y: 154, radius: 8, ink: '#ffbf6a', weight: .45 },
    { x: 628, y: 149, radius: 8, ink: '#ffb668', weight: .44 },
    { x: 653, y: 145, radius: 7, ink: '#ffd091', weight: .38 },
    { x: 480, y: 177, radius: 14, ink: '#ffd9a3', weight: .60 },
    { x: 546, y: 166, radius: 9, ink: '#ffb96a', weight: .57 },
    { x: 618, y: 152, radius: 9, ink: '#ffd189', weight: .55 },
];
export const station = ({ group, map, detailMaps }) => {
    const windows = cityGlows(group, stationLights);
    const trainGroup = new Group();
    trainGroup.name = 'Train cabin window lights • tied to rolling consist';
    group.add(trainGroup);
    const movingWindows = cityGlows(trainGroup, rollingLights, .061);
    let trainLast = -Infinity;
    const dynamic = map ? paintTrain(group, map, detailMaps?.station) : undefined;
    const smoke = citySteam(group, [
        { x: 486.6, y: 160.7, dx: 61, dy: -43, span: 37, opacity: dynamic ? .51 : .27 },
        { x: 487.9, y: 160.3, dx: 49, dy: -48, span: 31, opacity: dynamic ? .41 : .22 },
    ], 42, 41, Boolean(dynamic));
    return {
        id: 'station', bounds, demand: 42,
        update(f) {
            const shift = dynamic ? (f.reduced ? 12 : trainOffset(f.time)) : 0;
            if (dynamic && f.onTrainDeparture && !f.reduced && f.dt > 0 && f.time > trainLast && f.time - trainLast < .35) {
                // Identical 23 s trainArt cycle; mark .32 s after the start of the actual outward movement.
                // Re-entering a culled station or resuming a reset clock must not backfill a horn.
                const lead = 3.6 - .32;
                const cycle = Math.floor((f.time + lead) / 23);
                if (cycle !== Math.floor((trainLast + lead) / 23))
                    f.onTrainDeparture(cycle, .306 + shift / 1600, .217 - .188 * shift / 1600);
            }
            trainLast = f.time;
            trainGroup.position.set(shift / 80, 0, -.188 * shift / 80);
            dynamic?.update(shift, f.time, f.creativeEnvironment);
            windows.update(f);
            movingWindows.update(f);
            return smoke.update(f, bounds, shift);
        },
        dispose() {
            smoke.dispose();
            windows.dispose();
            movingWindows.dispose();
            dynamic?.dispose();
            group.remove(trainGroup);
        },
    };
};
