import { CatmullRomCurve3, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Object3D, PlaneGeometry, ShaderMaterial, Vector3, } from 'three';
import { intersects } from '../coords';
/**
 * Painted side-lane centerlines in full-picture 1600×800 registration space.
 * These are intentionally not the geometry.routePath and do not cross it.
 * Ends dissolve before the intersections and before the boulevard narrows.
 */
export const trafficLanes = [
    [[85.2, 226], [85.8, 203], [89.1, 181], [96, 157], [108, 138], [124.9, 122], [145.3, 109.8], [165.5, 101.5]],
    [[1520.8, 391], [1520.3, 371], [1520.9, 331], [1520.6, 286], [1519.8, 246], [1519.7, 225]],
];
const bounds = [.045, .108, .957, .525];
const palette = ['#784a49', '#466d88'];
const vs = `
 attribute vec4 info;
 varying vec2 uvCar;varying float vOn,vBrake,vOverview;varying vec3 vBody;
 void main(){
  uvCar=uv*2.-1.;vOn=info.x;vBrake=info.y;vOverview=info.z;vBody=instanceColor;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`;
const fs = `
 varying vec2 uvCar;
 varying float vOn,vBrake,vOverview;
 varying vec3 vBody;
 uniform float uV6;
 float box(vec2 p,vec2 dim,float r){
  vec2 q=abs(p)-dim+r;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
 }
 float softdot(vec2 p,float fac){return exp(-dot(p,p)*fac);}
 void main(){
  vec2 p=uvCar;
  // Split optical lobes and local rough-snow reflection under the lamps.
  // Widening is purely optical: the painted car footprint stays fixed.
  float pre=smoothstep(-.02,.16,p.y);
  float nearD=clamp(p.y,0.,1.);
  float fan=1.-smoothstep(.26,.64,abs(p.x));
  float cone=(1.-smoothstep(.22,.97,nearD))*pre*fan;
  float lobes=max(
     exp(-pow((p.x-.31-.08*nearD)/(.15+.40*nearD),2.)*2.7),
     exp(-pow((p.x+.31+.08*nearD)/(.15+.40*nearD),2.)*2.7));
  float crust=.67+.17*sin(p.x*129.+p.y*45.)+.10*cos(p.x*192.-p.y*54.);
  float scatter=exp(-pow(p.x/(.34+.42*nearD),2.)*2.)*cone;
  float reflection=(lobes*.266+scatter*.132)*cone*crust*(1.+vOverview*.38);
  vec2 at=vec2(p.x,p.y+.262);
  float body=1.-smoothstep(-.024,.061,box(at,vec2(.444,.247),.107));
  float shadow=exp(-dot(at/vec2(.58,.334),at/vec2(.58,.334))*2.7)*.54;
  float deck=1.-smoothstep(-.022,.052,box(vec2(p.x,p.y+.269),vec2(.307,.122),.075));
  float glass=1.-smoothstep(-.020,.044,box(vec2(p.x,p.y+.155),vec2(.286,.054),.036));
  float tailGlass=1.-smoothstep(-.02,.043,box(vec2(p.x,p.y+.392),vec2(.278,.052),.038));
  float sideGlint=1.-smoothstep(.010,.060,abs(abs(p.x)-.372));
  vec3 cc=mix(vBody*.79,vBody*1.52,deck);
  cc=mix(cc,vec3(.039,.081,.128),max(glass*.75,tailGlass*.75));
  cc+=sideGlint*body*.064*vec3(.68,.77,.93);
  float tire=(1.-smoothstep(.016,.099,abs(abs(p.x)-.448)))*max(1.-smoothstep(.024,.068,abs(p.y+.129)),1.-smoothstep(.025,.069,abs(p.y+.430)));
  float head=softdot(vec2((abs(p.x)-.318)*1.12,(p.y+.006)*2.46),51.);
  float tail=softdot(vec2((abs(p.x)-.312)*1.10,(p.y+.491)*2.37),67.);
  float redSpill=exp(-dot((p+vec2(0.,.635))/vec2(.48,.16),(p+vec2(0.,.635))/vec2(.48,.16))*2.9)*vBrake*.15;
  vec3 light=vec3(.96,.674,.35)*reflection+vec3(1.,.92,.73)*head*.92+vec3(.98,.081,.035)*(tail*vBrake+redSpill);
  float A=clamp(max(max(body,tire*.94),max(shadow,reflection+head*.86+tail*vBrake+redSpill)),0.,1.);
  vec3 col=(cc*body+vec3(.005,.007,.012)*tire+light+vec3(.011,.016,.024)*shadow)/max(.085,A);
  if(uV6>.5){
    float finish=exp(-pow(abs((abs(p.x)-.278)/.056),2.));
    float bumper=exp(-pow(abs((p.y+.449)/.027),2.));
    vec3 cyan=vec3(.12,.25,.31);
    col=col*.91+(cyan*finish*(glass*.48+deck*.16)+vec3(.29,.19,.084)*body*bumper*.13)/max(.085,A);
  }
  gl_FragColor=vec4(col,vOn*A*.93);
  #include <colorspace_fragment>
 }`;
const smooth = (x) => { const a = Math.max(0, Math.min(1, x)); return a * a * (3 - 2 * a); };
// Smooth route tangent and arc-length playback eliminate V1's
// piecewise heading snaps and keep physical speed stable at the corner.
const lanes = trafficLanes.map(p => new CatmullRomCurve3(p.map(([x, y]) => new Vector3(x / 80 - 10, 0, y / 80 - 5)), false, 'centripetal'));
const clips = [[.042, .105, .116, .320], [.938, .254, .960, .512]];
export const traffic = ({ group }) => {
    const geo = new PlaneGeometry(15 / 80, 48 / 80).rotateX(-Math.PI * .5);
    const info = new Float32Array(2 * 4);
    const attr = new InstancedBufferAttribute(info, 4).setUsage(DynamicDrawUsage);
    geo.setAttribute('info', attr);
    const mat = new ShaderMaterial({ vertexShader: vs, fragmentShader: fs,
        name: 'Chapter 02 • miniature saloon', uniforms: { uV6: { value: 0 } }, transparent: true, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const cars = new InstancedMesh(geo, mat, 2);
    cars.name = 'Paint-aligned side-lane cars';
    cars.renderOrder = 10;
    cars.frustumCulled = false;
    cars.instanceMatrix.setUsage(DynamicDrawUsage);
    const helper = new Object3D(), col = new Color(), current = new Vector3(), tangent = new Vector3();
    for (let i = 0; i < 2; i++)
        cars.setColorAt(i, col.set(palette[i]));
    cars.count = 0;
    group.add(cars);
    return {
        id: 'traffic', bounds,
        update(f) {
            mat.uniforms.uV6.value = f.creativeEnvironment ? 1 : 0;
            let active = 0;
            for (let i = 0; i < lanes.length; i++) {
                if (!intersects(f.viewport, clips[i]))
                    continue;
                // Reduced motion holds a softly lit parked tableau. Otherwise an
                // uninterrupted traverse follows safe marked lanes at ~8 px/sec.
                const phase = f.reduced ? (i === 0 ? .34 : .53) : ((f.time / (i === 0 ? 22.9 : 24.6) + (i === 0 ? .15 : .37)) % 1);
                lanes[i].getPointAt(phase, current);
                lanes[i].getTangentAt(phase, tangent);
                helper.position.set(current.x, .052, current.z);
                helper.rotation.y = Math.atan2(-tangent.x, -tangent.z);
                helper.updateMatrix();
                cars.setMatrixAt(active, helper.matrix);
                cars.setColorAt(active, col.set(palette[i]));
                const fade = f.reduced ? .75 : smooth(phase / .078) * smooth((1 - phase) / .078);
                info[active * 4] = fade;
                info[active * 4 + 1] = f.reduced ? .56 : .47 + .50 * smooth((phase - .70) / .19);
                info[active * 4 + 2] = f.overview ?? 0;
                active++;
            }
            cars.count = active;
            cars.visible = active > 0;
            cars.instanceMatrix.needsUpdate = true;
            if (cars.instanceColor)
                cars.instanceColor.needsUpdate = true;
            attr.needsUpdate = true;
            return 0;
        },
        dispose() { group.remove(cars); cars.dispose(); geo.dispose(); mat.dispose(); },
    };
};
