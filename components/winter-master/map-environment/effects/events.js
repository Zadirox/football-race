import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Points, ShaderMaterial, Vector2, } from 'three';
import { hash } from '../coords';
import { FireworkSoundTimeline, ROOF_SHELLS, ROOF_BURST_DELAY } from './FireworkSoundTimeline';
const box = [.620, .091, .877, .519];
// These are clear of the track in the supplied, art-aligned chapter-02-geometry-v2.json.
const roofs = [[1068, 122], [1141, 305], [904, 309]];
const stages = ROOF_SHELLS;
const bursts = [];
for (let g = 0; g < stages.length; g++) {
    const b = stages[g];
    // Six ladder-shaped launch exhaust puffs are allocated first, so low settings still show lift-off.
    for (let k = 0; k < 8; k++) {
        const lag = k * .029;
        bursts.push({ start: b.delay + lag, life: .52, burst: g, direction: k * 2.39, speed: 1, kind: 0, seed: hash(g * 4 + k * 17), lag, style: k === 0 ? 1 : 0 });
    }
}
for (let tier = 0; tier < 3; tier++)
    for (let g = 0; g < stages.length; g++) {
        const b = stages[g];
        for (let j = 0; j < 23; j++) {
            const i = tier * 23 + j, seed = hash(i * 79 + g * 41 + .21), phase = hash(i * 97.1 + g * 13);
            const speed = (.275 + seed * .36) * b.factor;
            const delta = tier * .071;
            const theta = i * 2.39996323 + g * .67 + (phase - .5) * .09;
            bursts.push({ start: b.delay + ROOF_BURST_DELAY + delta, life: 1.21 + phase * .49, burst: g,
                direction: theta, speed, kind: 1, seed: phase, lag: delta, style: i % 6 === 0 ? 1 : 0 });
        }
    }
for (let g = 0; g < stages.length; g++)
    for (let j = 0; j < 17; j++) {
        const b = stages[g], seed = hash(j * 17.2 + g * 52 + 12.3), p = hash(j * 34.7 + g * 3.4);
        bursts.push({ start: b.delay + .56 + j * .017, life: 1.29 + p * .52, burst: g,
            direction: j * 2.39996323 + g * 1.6, speed: (.30 + seed * .29) * b.factor, kind: 2, seed: p, lag: .07, style: j % 2 === 0 ? 1 : 0 });
    }
export const events = ({ group }) => {
    const pos = [], timings = [], meta = [], secondary = [];
    for (const k of bursts) {
        const b = stages[k.burst];
        pos.push(b.x / 70, .093 + k.burst * .0015, b.z / 70);
        timings.push(k.start, k.life, k.burst, k.kind);
        meta.push(Math.cos(k.direction), Math.sin(k.direction), k.speed, k.seed);
        secondary.push(k.lag, k.style);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('aTime', new Float32BufferAttribute(timings, 4));
    geo.setAttribute('aMeta', new Float32BufferAttribute(meta, 4));
    geo.setAttribute('aSecondary', new Float32BufferAttribute(secondary, 2));
    const order = new Uint16Array(bursts.length), index = new BufferAttribute(order, 1).setUsage(DynamicDrawUsage);
    geo.setIndex(index);
    geo.setDrawRange(0, 0);
    const mat = new ShaderMaterial({
        uniforms: { uElapsed: { value: -1 }, uPx: { value: 1 }, uReduced: { value: 0 }, uSite: { value: new Vector2() }, uHue: { value: 0 } },
        vertexShader: `
    attribute vec4 aTime,aMeta;attribute vec2 aSecondary;
    uniform float uElapsed,uPx,uReduced,uHue;uniform vec2 uSite;
    varying float vSeed,vStyle,vAlpha;varying vec3 vColor;
    void main(){
     float age=max(0.,uElapsed-aTime.x),life=aTime.y,u=clamp(age/life,0.,1.);
     float mode=aTime.w;
     vSeed=aMeta.w;vStyle=aSecondary.y;
     vec3 p=position;p.xz+=uSite;
     float energy=0.;
     if(mode<.5){
      float a=clamp(age/.49,0.,1.);
      p.x+=sin(a*1.9)*.025+aMeta.x*.018*u;
      p.z+=.32*(1.-a*a)+aSecondary.x*.11+aMeta.y*.013*u;
      energy=(1.-smoothstep(.85,1.,a))*(.2+.65*vStyle);
     }else{
      float r=aMeta.z*(1.-exp(-2.01*age))*(1.+.21*u);
      r*=mix(1.,.75,uReduced);
      p.xz+=aMeta.xy*r;
      p.z+=.072*age*age*(.66+.43*aMeta.w)*(1.-.52*uReduced);
      float glitter=.68+.32*cos(age*(15.+vSeed*13.)+vSeed*81.);
      float trail=mode>1.5?.22:1.;
      energy=(.38+.59*(1.-u))*pow(1.-u,1.34)*mix(glitter,.79,uReduced)*trail;
      energy*=smoothstep(0.,.065,age);
     }
     vec3 gold=vec3(1.,.58,.20),pearl=vec3(1.,.86,.52),cold=vec3(.39,.64,1.),pink=vec3(1.,.40,.33);
     vColor=mix(gold,pearl,vSeed);
     if(mod(aTime.z+uHue,3.)>.5&&mod(aTime.z+uHue,3.)<1.6)vColor=mix(cold,pearl,vSeed*.64);
     else if(mod(aTime.z+uHue,3.)>1.6)vColor=mix(pink,pearl,vSeed*.83);
     if(mode<.5)vColor=pearl;
     vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
     float s=(.045+vSeed*.027+vStyle*.047)*(mode>1.5?.71:1.)*(1.-u*.32);
     gl_PointSize=clamp(s*uPx*abs(projectionMatrix[1][1])*.5,2.1,24.);
     vAlpha=energy*(1.-.32*uReduced);
    }`,
        fragmentShader: `
    varying float vSeed,vStyle,vAlpha;varying vec3 vColor;
    void main(){
     vec2 q=(gl_PointCoord-.5)*2.;
     float d=length(q),a=atan(q.y,q.x);
     float core=exp(-d*d*12.);
     float halo=exp(-d*d*3.)*.63;
     float ray=pow(.5+.5*cos(a*4.+vSeed*12.),26.)*exp(-d*3.)*vStyle*.63;
     float alpha=(core*.76+halo+ray)*vAlpha*(1.-smoothstep(.85,1.,d));
     if(alpha<.005)discard;
     gl_FragColor=vec4(mix(vColor,vec3(1.,.94,.76),core*.53),min(.96,alpha));
     #include <colorspace_fragment>
    }`,
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const sparks = new Points(geo, mat);
    sparks.name = 'Events / timed GPU over-roof fireworks';
    sparks.frustumCulled = false;
    sparks.renderOrder = 18;
    sparks.visible = false;
    group.add(sparks);
    const sound = new FireworkSoundTimeline('roof');
    return {
        id: 'events', bounds: box, demand: bursts.length,
        update(f) {
            const t = f.fireworks;
            if (t < 0 || t > 5.0 || f.budget < 1) {
                geo.setDrawRange(0, 0);
                sparks.visible = false;
                return 0;
            }
            const seed = Math.max(0, Math.round(f.time - t)), variant = (Math.floor(seed * .13) + seed) % roofs.length;
            const [x, y] = roofs[variant];
            mat.uniforms.uSite.value.set((x - 700) / 70, (y - 350) / 70);
            mat.uniforms.uElapsed.value = t;
            mat.uniforms.uPx.value = f.pixelHeight;
            mat.uniforms.uReduced.value = f.reduced ? 1 : 0;
            mat.uniforms.uHue.value = variant;
            const max = Math.min(f.budget, bursts.length, Math.floor(bursts.length * (f.reduced ? .47 : .36 + f.detail * .64)));
            let count = 0, launchMask = 0, burstMask = 0;
            for (let i = 0; i < bursts.length && count < max; i++) {
                const p = bursts[i], age = t - p.start;
                if (age > .008 && age < p.life - .028) {
                    order[count++] = i;
                    if (p.kind === 0)
                        launchMask |= 1 << p.burst;
                    if (p.kind === 1)
                        burstMask |= 1 << p.burst;
                }
            }
            index.needsUpdate = true;
            geo.setDrawRange(0, count);
            sparks.visible = count > 0;
            if (f.onFireworkSound) {
                sound.event(f.time, t);
                for (let i = 0; i < stages.length; i++) {
                    const stage = stages[i], u = (x + stage.x) / 1400, v = (y + stage.z) / 700;
                    if (t < .11)
                        sound.emit(f, t, 'prepare', { u, v, variant, shell: i, mark: 0 });
                    if (launchMask & (1 << i))
                        sound.emit(f, t, 'launch', { u, v, variant, shell: i, mark: stage.delay });
                    if (burstMask & (1 << i))
                        sound.emit(f, t, 'burst', { u, v, variant, shell: i, mark: stage.delay + ROOF_BURST_DELAY });
                }
            }
            return count;
        },
        dispose() {
            group.remove(sparks);
            geo.dispose();
            mat.dispose();
        },
    };
};
