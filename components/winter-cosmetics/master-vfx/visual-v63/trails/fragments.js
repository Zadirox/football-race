import { BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, ShaderMaterial, Sphere, Vector2, Vector3, } from 'three';
const LIMIT = 32;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const hash = (n) => { const a = Math.sin(n * 151.12 + 9.7) * 41381.77; return a - Math.floor(a); };
const vertex = /* glsl */ `
 attribute vec4 aWhere;
 attribute vec4 aDrift;
 uniform float ink,enable,quiet,collapse,rr;
 uniform vec2 pawn;
 varying vec3 vSurface,vNorm;
 varying vec2 vShape;
 varying float vLife,vSeed,vPhase;
 mat3 rotateY(float a){
  float c=cos(a),s=sin(a);
  return mat3(c,0.,-s,0.,1.,0.,s,0.,c);
 }
 mat3 rotateX(float a){
  float c=cos(a),s=sin(a);
  return mat3(1.,0.,0.,0.,c,s,0.,-s,c);
 }
 mat3 rotateZ(float a){
  float c=cos(a),s=sin(a);
  return mat3(c,s,0.,-s,c,0.,0.,0.,1.);
 }
 void main(){
  float age=aWhere.w,seed=aDrift.z,side=aDrift.w;
  vec2 tang=aDrift.xy,lat=vec2(-tang.y,tang.x);
  float rise=sin(min(age,.93)*3.14159265);
  float rot=ink*(2.2+seed*3.1)+seed*31.+age*4.3;
  float opacity=smoothstep(.04,.26,age)*(1.-smoothstep(.59,1.,age));
  float sway=sin(rot*.56)*.037*rise*quiet;
  float broad=(.072+age*(.075+.054*seed))*side;
  float size=(.010+.017*seed*seed)*(1.-.33*age)*clamp(rr/.118,.78,1.22);
  float lift=.038+rise*(.058+seed*.061)*quiet;
  vec3 rest=position*vec3(1.11,.86,1.)*size;
  mat3 tilt=rotateY(rot*.7)*rotateX(rot)*rotateZ(seed*10.4+sin(rot*.72)*.66);
  #ifdef GHOST63
   // Span direction comes from the actual route tangent. Folds lean and
   // peel but do not spin like confetti. Skinned sail has raised ridges.
   broad=(.057+age*.137)*side+sin(rot*.54)*.04*rise;
   lift=.039+rise*(.055+.043*seed)*quiet;
   size=(.032+.035*seed)*(1.-.21*age);
   rest=position*vec3(2.16,.85,.86+.18*seed)*size;
   tilt=rotateY(-atan(tang.y,tang.x)+side*(.29+sin(rot*.32)*.62))*rotateX(sin(rot*.57)*.37);
   opacity*=.96;
  #endif
  #ifdef RIFT63
   broad=(.106+age*.11)*side*(1.-collapse*.78)+sway;
   lift=.041+rise*(.055+.081*seed)*quiet*(1.-collapse*.63);
   size=(.012+.022*seed*seed)*(1.-.41*age)*(1.-collapse*.36);
   rest=position*vec3(1.16,.93,1.)*size;
   tilt=rotateY(rot*.62)*rotateZ(side*rot*.75)*rotateX(rot*.52);
   opacity*=1.-collapse*.30;
  #endif
  vec3 p=aWhere.xyz+tilt*rest;
  p.xz+=lat*(broad+sway)-tang*(age*age*(.032+seed*.039));
  p.y+=lift;
  float safe=smoothstep(rr*1.14,rr*1.61,length(p.xz-pawn));
  vLife=opacity*safe*enable;vSeed=seed;vPhase=age;vSurface=p;vNorm=tilt*normal;
  vShape=position.xz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const fragment = /* glsl */ `
 uniform float ink;
 uniform sampler2D mask,foil;
 varying vec3 vSurface,vNorm;
 varying vec2 vShape;
 varying float vLife,vSeed,vPhase;
 vec2 atlas(vec2 uv,float i){
  return (vec2(mod(i,4.),floor(i*.25))+mix(vec2(.019),vec2(.981),clamp(uv,0.,1.)))*.25;
 }
 void main(){
  if(vLife<.007)discard;
  vec3 eye=normalize(cameraPosition-vSurface);
  vec3 n=normalize(vNorm);
  n*=dot(n,eye)>0.?1.:-1.;
  vec3 r=reflect(-eye,n);
  float facing=clamp(dot(n,eye),0.,1.);
  float fres=pow(1.-facing,3.8);
  vec3 c;
  float a=vLife;
  #ifdef GOLD63
   float w=max(0.,dot(r,normalize(vec3(.29,.83,-.47))));
   float e=max(0.,dot(r,normalize(vec3(-.72,.47,.51))));
   float roof=exp(-abs(r.z+.33)*6.8)*smoothstep(.05,.81,r.y);
   float dark=smoothstep(-.86,.38,r.y);
   float pattern=texture2D(foil,vShape*.29+vec2(.49,.54)).r;
   c=mix(vec3(.078,.024,.009),vec3(.367,.151,.033),dark);
   c+=vec3(.74,.53,.23)*pow(w,3.1)+vec3(.42,.27,.078)*roof
      +vec3(.15,.23,.36)*pow(e,3.)+fres*vec3(.27,.18,.077);
   c+=vec3(1.,.89,.56)*pow(w,30.)*.67;
   c*=.81+.21*pattern;
  #endif
  #ifdef GHOST63
   float frame=mod(ink*10.+vSeed*16.,16.);
   vec2 st=vec2(vShape.x*.41+.5,vShape.y*.55+.5);
   float veil=mix(texture2D(mask,atlas(st,floor(frame))).g,
          texture2D(mask,atlas(st,mod(floor(frame)+1.,16.))).g,fract(frame));
   float rim=(.45+.55*abs(sin(vShape.x*5.-ink*2.7+vSeed*5.)))*(.32+.68*fres);
   c=mix(vec3(.15,.077,.42),vec3(.69,.88,1.16),clamp(veil*1.32+rim,0.,1.));
   a*=smoothstep(.11,.29,veil+rim*.34)*(.57+.43*veil);
  #endif
  #ifdef RIFT63
   float star=texture2D(mask,atlas(vShape*.32+.5,mod(floor(ink*9.+vSeed*5.),16.))).b;
   float lick=pow(max(0.,dot(r,normalize(vec3(.71,.63,-.31)))),7.);
   float blade=smoothstep(.42,.94,abs(vShape.x))*.89;
   c=mix(vec3(.013,.006,.034),vec3(.148,.044,.321),star*.64+lick*.36);
   c=mix(c,vec3(.45,.32,1.),clamp(lick*.54+blade*.51+fres*.5,0.,.86));
   c=mix(c,vec3(.72,.93,1.),pow(lick,3.)*.84);
  #endif
  gl_FragColor=vec4(clamp(c,0.,1.8),min(.96,a));
  #include <colorspace_fragment>
 }`;
/** Curved silk is open (non-rigid). Foil and obsidian are closed; independent
 * facets retain the different reflection normals without triangulation seams
 * across a flat billboard. Geometry is shared within a batched draw. */
function makeMesh(id) {
    const verts = [], tri = (a, b, c) => verts.push(...a, ...b, ...c);
    if (id === '05') {
        const left = [[-1.16, .02, -.31], [-.60, .31, -.64], [-.12, .51, -.47], [.35, .49, -.35], [1.11, -.04, .02]];
        const right = [[-1.16, .02, -.31], [-.69, -.02, .13], [-.15, .20, .53], [.30, .14, .53], [1.11, -.04, .02]];
        const ridge = [[-1.16, .02, -.31], [-.61, .21, -.19], [-.19, .47, .01], [.39, .38, .16], [1.11, -.04, .02]];
        for (let i = 0; i < 4; i++) {
            const j = i + 1;
            if (i !== 0) {
                tri(left[i], ridge[i], left[j]);
                tri(ridge[i], right[i], right[j]);
            }
            if (i !== 3) {
                tri(left[j], ridge[i], ridge[j]);
                tri(ridge[j], ridge[i], right[j]);
            }
        }
    }
    else {
        const outline = id === '04' ? [
            [-1.04, -.05, -.21], [-.74, -.62, .02], [-.12, -.73, .19], [.71, -.54, -.14],
            [.97, -.12, -.20], [.59, .48, .18], [.03, .86, .10], [-.52, .68, -.08], [-.83, .31, -.06],
        ] : [[-1.13, -.29, -.06], [-.27, -.78, .07], [.81, -.56, .04], [.97, .19, -.19],
            [.38, .85, .13], [-.27, .55, .09]];
        const rim = outline.map(([x, y, z], i) => [x * .61 + .006, y * .64 - .04, z * .68 + (i % 2 ? .054 : -.035)]);
        const top = id === '04' ? [-.13, .073, .27] : [-.17, .23, .42];
        const bottom = [.07, -.04, -.29];
        for (let i = 0; i < outline.length; i++) {
            const j = (i + 1) % outline.length;
            tri(outline[i], outline[j], rim[i]);
            tri(rim[i], outline[j], rim[j]);
            tri(rim[i], rim[j], top);
            tri(outline[j], outline[i], bottom);
        }
    }
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
    g.computeVertexNormals();
    g.boundingSphere = new Sphere(new Vector3(), 1.72);
    return g;
}
export function createEliteFragments(id, mask, foil) {
    const g = makeMesh(id);
    const location = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4).setUsage(DynamicDrawUsage);
    const drift = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4).setUsage(DynamicDrawUsage);
    g.setAttribute('aWhere', location);
    g.setAttribute('aDrift', drift);
    g.instanceCount = 0;
    const material = new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment,
        defines: { [id === '04' ? 'GOLD63' : id === '05' ? 'GHOST63' : 'RIFT63']: 1 },
        uniforms: { ink: { value: 0 }, enable: { value: 1 }, quiet: { value: 1 }, collapse: { value: 0 }, rr: { value: .118 },
            pawn: { value: new Vector2() }, mask: { value: mask }, foil: { value: foil } },
        transparent: true, blending: NormalBlending, depthWrite: false, depthTest: true, side: DoubleSide,
        forceSinglePass: true, toneMapped: false });
    const mesh = new Mesh(g, material);
    mesh.name = 'FootballRace.V63.Trail.' + id + '.Fragments';
    mesh.renderOrder = 13;
    mesh.visible = false;
    mesh.raycast = () => { };
    const reset = () => { g.instanceCount = 0; mesh.visible = false; };
    return { mesh, reset,
        update(history, now, ageWindow, radius, detail, quality, reduced, intensity, stop, show, pawn) {
            if (!show || history.count < 2 || intensity < .005) {
                reset();
                return;
            }
            const end = history.at(history.count - 1);
            if (now - end.t > ageWindow) {
                reset();
                return;
            }
            const uniforms = material.uniforms;
            uniforms.ink.value = now * (reduced ? .18 : 1);
            uniforms.enable.value = Math.min(.99, intensity) * (reduced ? .66 : 1);
            uniforms.quiet.value = reduced ? .42 : 1;
            uniforms.collapse.value = stop;
            uniforms.rr.value = radius;
            uniforms.pawn.value.set(pawn.x, pawn.z);
            g.boundingSphere.center.copy(pawn);
            const first = history.at(0);
            let j = history.count - 2, count = 0;
            // Steady distance cadence: pooled labels are reconstructed from an arc
            // (not a frame number) and birth interpolates between the native samples.
            const spacing = id === '04' ? .053 : id === '05' ? .176 : .087;
            const max = reduced ? 10 : quality === 'low' ? 13 : quality === 'medium' ? 23 : LIMIT;
            const upper = Math.floor(end.arc / spacing);
            const lower = Math.ceil(Math.max(first.arc, end.arc - 1.11) / spacing);
            for (let serial = upper; serial >= lower && count < max; serial--) {
                const salt = hash(serial * 2.36 + 17.51), seed = hash(serial * 1.72 + 6.6);
                if ((reduced && serial % 2 !== 0) || salt > .73 + .27 * detail)
                    continue;
                const arc = serial * spacing;
                while (j > 0 && history.at(j).arc > arc)
                    j--;
                const a = history.at(j), b = history.at(j + 1), len = b.arc - a.arc;
                if (len < .000005)
                    continue;
                const f = clamp((arc - a.arc) / len, 0, 1);
                const born = a.t + f * (b.t - a.t);
                const age = (now - born) / Math.max(.05, ageWindow * (.62 + .31 * seed));
                if (age < .02 || age >= 1 || end.arc - arc < radius * .72)
                    continue;
                const side = salt < .45 ? -1 : 1;
                location.setXYZW(count, a.x + f * (b.x - a.x), a.y + f * (b.y - a.y), a.z + f * (b.z - a.z), age);
                drift.setXYZW(count, b.dx, b.dz, seed, side * (.71 + .28 * seed));
                count++;
            }
            g.instanceCount = count;
            mesh.visible = count > 0;
            if (count)
                location.needsUpdate = drift.needsUpdate = true;
        },
        dispose() { reset(); g.dispose(); material.dispose(); }, };
}
