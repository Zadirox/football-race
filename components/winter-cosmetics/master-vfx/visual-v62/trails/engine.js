import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, NormalBlending, ShaderMaterial, Sphere, Vector2, Vector3 } from 'three';
import { RouteHistory } from '../../visual-v6/trails/wake';
const vertex = `
attribute vec4 strip;
varying vec4 vStrip;
varying vec2 worldXZ;
void main(){
 vStrip=strip;
 worldXZ=position.xz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const common = `
varying vec4 vStrip;
varying vec2 worldXZ;
uniform float time62, det62, life62, radius62, gain62, start62, stop62, motion62, timeInk62, endArc62, lane62;
uniform vec2 pawn62;
uniform vec3 tint62;
float hash62(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise62(vec2 p){vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash62(b),hash62(b+vec2(1.,0.)),f.x),mix(hash62(b+vec2(0.,1.)),hash62(b+vec2(1.)),f.x),f.y);}
float fbm62(vec2 p){return noise62(p)*.55+noise62(p*2.15+1.6)*.3+noise62(p*4.32+4.1)*.15;}
`;
const ending = `
void main(){
 float head=vStrip.x;
 // Even on a hairpin, crossing geometry cannot occupy the avatar disc.
 float centerKeep=smoothstep(radius62*1.04,radius62*1.43,length(worldXZ-pawn62));
 float life=clamp(1.-(time62-vStrip.y)/life62,0.,1.);
 float tailKeep=1.-smoothstep(lane62*.76,lane62,head);
 float neck=smoothstep(radius62*.85,radius62*1.75,head);
 float finish=(1.-smoothstep(life62*.62,life62,time62-endArc62));
 vec4 c=paint62(vec2(head,vStrip.z),life,timeInk62,vStrip.w,start62,stop62,det62);
 c.a=clamp(c.a,0.,1.)*centerKeep*neck*tailKeep*gain62*finish;
 if(c.a<.004)discard;
 gl_FragColor=vec4(clamp(c.rgb,0.,2.2),c.a);
 #include <colorspace_fragment>
}`;
const cap = 88, clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const s = (a, b, k) => { const x = clamp((k - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const mk = (length, n) => new BufferAttribute(new Float32Array(length * n), n).setUsage(DynamicDrawUsage);
export class TrailRibbon62 {
    id;
    art;
    optics;
    mesh;
    history = new RouteHistory(cap);
    position = mk(2 * (cap + 1), 3);
    data = mk(2 * (cap + 1), 4);
    geometry = new BufferGeometry();
    mat;
    bounds = new Sphere(new Vector3(), 2);
    last = new Vector3();
    anchor = new Vector3();
    clock = 0;
    paintClock = 0;
    launchTime = -100;
    stopTime = -100;
    lastSample = -100;
    lastMotionTime = -100;
    ready = false;
    moving = false;
    get sampleTime() { return this.clock; }
    get stopProgress() { return this.stopTime < 0 ? 0 : s(.015, .66, this.clock - this.stopTime); }
    constructor(id, art, optics) {
        this.id = id;
        this.art = art;
        this.optics = optics;
        const indices = new Uint16Array(cap * 6);
        for (let i = 0; i < cap; i++) {
            const j = i * 2;
            indices.set([j, j + 1, j + 2, j + 2, j + 1, j + 3], i * 6);
        }
        this.geometry.setAttribute('position', this.position);
        this.geometry.setAttribute('strip', this.data);
        this.geometry.setIndex(new BufferAttribute(indices, 1));
        this.geometry.setDrawRange(0, 0);
        this.geometry.boundingSphere = this.bounds;
        const uniform = (value) => ({ value });
        this.mat = new ShaderMaterial({ vertexShader: vertex, fragmentShader: common + art.fragment + ending,
            uniforms: { pawn62: { value: new Vector2() }, tint62: { value: art.tint }, time62: uniform(0), timeInk62: uniform(0), det62: uniform(0), life62: uniform(1), radius62: uniform(.118), gain62: uniform(.85), start62: uniform(0), stop62: uniform(0), motion62: uniform(0), endArc62: uniform(0), lane62: uniform(1.35) },
            transparent: true, blending: NormalBlending, side: DoubleSide, depthWrite: false, depthTest: true, toneMapped: false, forceSinglePass: true });
        if (optics)
            Object.assign(this.mat.uniforms, { eliteFlip: { value: optics.flip }, eliteFoil: { value: optics.foil }, eliteArc: uniform(0), eliteStop: uniform(0) });
        this.mesh = new Mesh(this.geometry, this.mat);
        this.mesh.name = 'FootballRace.V62.Trail.' + id;
        this.mesh.renderOrder = 12;
        this.mesh.visible = false;
        this.mesh.raycast = () => null;
    }
    reset() {
        this.ready = false;
        this.moving = false;
        this.history.clear();
        this.lastMotionTime = -100;
        this.launchTime = -100;
        this.stopTime = -100;
        this.lastSample = -100;
        this.geometry.setDrawRange(0, 0);
        this.mesh.visible = false;
    }
    update(p, active, elapsed, radius, px, quality, reduced, intensity, show = true) {
        if (!Number.isFinite(p.x + p.y + p.z))
            return;
        const dt = Number.isFinite(elapsed) ? clamp(elapsed, 0, .32) : 0;
        this.clock += dt;
        this.paintClock += dt * (reduced ? .18 : 1);
        const now = this.clock, history = this.history;
        if (this.ready && this.last.distanceTo(p) > Math.max(.95, radius * 8.4))
            this.reset();
        if (!this.ready) {
            this.last.copy(p);
            this.anchor.copy(p);
            this.ready = true;
        }
        const dx = p.x - this.last.x, dz = p.z - this.last.z, d = Math.hypot(dx, dz);
        const advancing = active && d > Math.max(.00002, .011 * dt);
        if (advancing) {
            if (!this.moving) {
                this.launchTime = now;
                this.stopTime = -100;
                if (now - this.lastMotionTime > .28)
                    history.clear();
            }
            this.lastMotionTime = now;
            const x = dx / d, z = dz / d, older = history.count ? history.at(history.count - 1) : null;
            if (!older) {
                history.push(this.last, now - dt, x, z);
                this.anchor.copy(this.last);
            }
            const corner = older ? older.dx * x + older.dz * z : 1;
            if (corner < .83 && this.anchor.distanceToSquared(this.last) > .00008)
                history.push(this.last, now - dt, older.dx, older.dz);
            // Dense samples are distance-limited. Never extrapolate forward or across a cell after the last real sample.
            const spacing = Math.max(.028, (Math.min(3.4, Math.max(.25, px / 200)) * .022) + .018);
            if (this.anchor.distanceToSquared(p) > spacing * spacing || now - this.lastSample > .047 || corner < .82 || history.count < 2) {
                history.push(p, now, x, z);
                this.anchor.copy(p);
                this.lastSample = now;
            }
            else if (d > .009) {
                this.lastSample = Math.min(this.lastSample, now - .008);
            }
        }
        const moving = active && (advancing || now - this.lastMotionTime < .087);
        if (this.moving && !moving) {
            this.stopTime = now;
            if (history.count && this.anchor.distanceToSquared(this.last) > .000009) {
                const q = history.at(history.count - 1);
                history.push(this.last, this.lastMotionTime, q.dx, q.dz);
                this.anchor.copy(this.last);
            }
        }
        this.last.copy(p);
        this.moving = moving;
        const detail = s(4.5, 23, px * radius) * (quality === 'low' ? .76 : quality === 'medium' ? .9 : 1);
        const duration = this.art.age * (reduced ? .81 : 1);
        const reach = 1.18 + .16 * detail;
        const last = history.count ? history.at(history.count - 1) : null;
        const join = Boolean(last && advancing && Math.hypot(p.x - last.x, p.z - last.z) > .004);
        const headArc = last ? last.arc + (join ? Math.hypot(p.x - last.x, p.z - last.z) : 0) : 0;
        let first = 0;
        while (first + 1 < history.count && (now - history.at(first + 1).t > duration || headArc - history.at(first + 1).arc > reach))
            first++;
        const n = history.count - first + (join ? 1 : 0);
        const visible = Boolean(last && n > 1 && now - last.t < duration && intensity > .001);
        this.mesh.visible = visible && show;
        if (!visible) {
            this.geometry.setDrawRange(0, 0);
            return;
        }
        if (!show)
            return;
        const val = this.mat.uniforms;
        if (this.optics) {
            val.eliteArc.value = headArc;
            val.eliteStop.value = this.stopProgress;
        }
        val.pawn62.value.set(p.x, p.z);
        val.time62.value = now;
        val.timeInk62.value = this.paintClock;
        val.det62.value = detail;
        val.life62.value = duration;
        val.radius62.value = radius;
        val.gain62.value = clamp(intensity * 1.24, 0, 1.3) * (reduced ? .84 : 1);
        val.start62.value = (1 - s(.025, .43, now - this.launchTime)) * (reduced ? .4 : 1);
        val.stop62.value = (1 - s(.02, .74, now - this.stopTime)) * (reduced ? .44 : 1);
        val.motion62.value = moving ? 1 : 0;
        val.endArc62.value = this.lastMotionTime;
        val.lane62.value = reach;
        this.bounds.center.copy(p);
        this.bounds.radius = reach + .54;
        const width = this.art.width * clamp(radius / .118, .8, 1.22) * (1 + .20 * (1 - s(3.5, 9, px * radius)));
        for (let j = 0; j < n; j++) {
            const k = first + j;
            const q = k < history.count ? history.at(k) : last;
            const A = history.at(Math.max(0, Math.min(history.count - 1, k - 1)));
            const N = k + 1 < history.count ? history.at(k + 1) : null;
            const live = k >= history.count;
            let x = q.x, y = q.y, z = q.z, arc = headArc - q.arc, t = q.t, inX = q.dx, inZ = q.dz, outX = N?.dx ?? (join && last === q ? dx / (d || 1) : q.dx), outZ = N?.dz ?? (join && last === q ? dz / (d || 1) : q.dz);
            if (j === 0 && arc > reach && N) {
                const f = clamp((arc - reach) / Math.max(.000001, N.arc - q.arc), 0, 1);
                x += (N.x - x) * f;
                y += (N.y - y) * f;
                z += (N.z - z) * f;
                t += (N.t - t) * f;
                arc = reach;
            }
            if (live) {
                x = p.x;
                y = p.y;
                z = p.z;
                arc = 0;
                t = now;
                inX = last.dx;
                inZ = last.dz;
            }
            if (A === q && k > 0) {
                inX = A.dx;
                inZ = A.dz;
            }
            let nx = -(inZ + outZ), nz = inX + outX, len = Math.hypot(nx, nz);
            if (len < .1) {
                nx = -inZ;
                nz = inX;
                len = Math.hypot(nx, nz) || 1;
            }
            nx /= len;
            nz /= len;
            const turn = clamp(inX * outZ - inZ * outX, -1, 1);
            const life = clamp(1 - (now - t) / duration, 0, 1);
            const taper = .64 + .36 * s(.13, .74, life);
            const miter = clamp(1 / Math.max(.61, Math.abs(nx * (-outZ) + nz * outX)), 1, 1.27);
            const half = width * taper * miter;
            for (let f = 0; f < 2; f++) {
                const side = f * 2 - 1, index = j * 2 + f;
                this.position.setXYZ(index, x + side * nx * half, y + .042, z + side * nz * half);
                this.data.setXYZW(index, arc, t, side, turn);
            }
        }
        this.position.needsUpdate = this.data.needsUpdate = true;
        this.geometry.setDrawRange(0, (n - 1) * 6);
    }
    dispose() { this.geometry.dispose(); this.mat.dispose(); }
}
