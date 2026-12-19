import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, NormalBlending, ShaderMaterial, Sphere, Vector3 } from 'three';
import { TRAIL_ART } from './art';
import { wakeVert, wakeFrag } from './wakeShader';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, q) => a + (b - a) * q;
const smooth = (a, b, q) => { const k = clamp((q - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const attrs = (count, n) => new BufferAttribute(new Float32Array(count * n), n).setUsage(DynamicDrawUsage);
const caps = { low: 54, medium: 74, high: 96 };
export class RouteHistory {
    cap;
    data;
    count = 0;
    head = 0;
    constructor(cap) {
        this.cap = cap;
        this.data = Array.from({ length: cap }, () => ({ x: 0, y: 0, z: 0, t: 0, arc: 0, dx: 1, dz: 0 }));
    }
    clear() { this.count = 0; this.head = 0; }
    at(index) { return this.data[(index + this.head - this.count + this.cap) % this.cap]; }
    push(pos, t, dx, dz) {
        const before = this.count ? this.at(this.count - 1) : null;
        const p = this.data[this.head];
        p.arc = before ? before.arc + Math.hypot(pos.x - before.x, pos.z - before.z) : 0;
        p.x = pos.x;
        p.y = pos.y;
        p.z = pos.z;
        p.t = t;
        p.dx = dx;
        p.dz = dz;
        this.count = Math.min(this.count + 1, this.cap);
        this.head = (this.head + 1) % this.cap;
    }
    behind(distance, live, p, d) {
        let x = live.x, y = live.y, z = live.z;
        for (let i = this.count - 1; i >= 0; i--) {
            const q = this.at(i), dx = x - q.x, dz = z - q.z, len = Math.hypot(dx, dz);
            if (len > 1e-6 && len >= distance) {
                const f = distance / len;
                p.set(x - dx * f, mix(y, q.y, f), z - dz * f);
                d.set(dx / len, 0, dz / len);
                return true;
            }
            distance -= len;
            x = q.x;
            y = q.y;
            z = q.z;
        }
        return false;
    }
}
export function trailScreenProfile(cssPxPerWorld, radius, minWidth, authored, quality, out = { detail: 0, width: 0, maxCss: 0 }) {
    const px = Math.max(.001, cssPxPerWorld) * radius;
    const detail = smooth(3.2, 22, px) * (quality === 'low' ? .65 : quality === 'medium' ? .84 : 1);
    // Never grow more than ~21% compared with the palette's authored profile;
    // cell and token safety has priority over visibility on tiny viewports.
    const width = clamp(Math.max(authored, minWidth / px), authored, Math.min(4.44, authored * 1.21));
    out.detail = detail;
    out.width = width;
    out.maxCss = width * px;
    return out;
}
export class V6Wake {
    quality;
    mesh;
    history;
    geometry = new BufferGeometry();
    pos;
    data;
    bend;
    mat;
    art;
    cap;
    last = new Vector3();
    anchor = new Vector3();
    delta = new Vector3();
    heading = new Vector3(1, 0, 0);
    wake = new Vector3();
    wakeDir = new Vector3();
    sphere = new Sphere(new Vector3(), 1);
    profile = { detail: 0, width: 0, maxCss: 0 };
    clock = 0;
    lastSample = 0;
    rest = 0;
    head = 0;
    started = 0;
    seeded = false;
    moving = false;
    id;
    constructor(id, quality) {
        this.quality = quality;
        this.id = id;
        this.art = TRAIL_ART[id];
        this.cap = caps[quality];
        this.history = new RouteHistory(this.cap);
        this.pos = attrs((this.cap + 1) * 2 + 4, 3);
        this.data = attrs((this.cap + 1) * 2 + 4, 4);
        this.bend = attrs((this.cap + 1) * 2 + 4, 1);
        this.geometry.setAttribute('position', this.pos);
        this.geometry.setAttribute('aWake', this.data);
        this.geometry.setAttribute('aBend', this.bend);
        const indices = new Uint16Array((this.cap + 1) * 6);
        const base = (this.cap + 1) * 2;
        indices.set([base, base + 1, base + 2, base + 2, base + 1, base + 3]);
        for (let j = 0; j < this.cap; j++) {
            const v = j * 2;
            indices.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], 6 + j * 6);
        }
        this.geometry.setIndex(new BufferAttribute(indices, 1));
        this.geometry.setDrawRange(0, 0);
        this.geometry.boundingSphere = this.sphere;
        this.mat = new ShaderMaterial({ vertexShader: wakeVert, fragmentShader: wakeFrag,
            uniforms: { uInk: { value: new Color(this.art.ink) }, uBody: { value: new Color(this.art.body) }, uTrim: { value: new Color(this.art.trim) }, uAccent: { value: new Color(this.art.accent) },
                uToken: { value: new Vector3() }, uDir: { value: new Vector3(1, 0, 0) }, uTime: { value: 0 }, uPhase: { value: this.art.phase },
                uKind: { value: Number(id) - 1 }, uDetail: { value: 0 }, uLife: { value: this.art.life }, uReach: { value: this.art.length }, uRadius: { value: .118 },
                uStrength: { value: 0 }, uHead: { value: 0 }, uMotion: { value: 0 }, uStart: { value: 0 }, uQuiet: { value: 0 } },
            transparent: true, blending: NormalBlending, depthTest: true, depthWrite: false, forceSinglePass: true, side: DoubleSide, toneMapped: false });
        this.mesh = new Mesh(this.geometry, this.mat);
        this.mesh.name = 'V6 winter cup trail ' + id;
        this.mesh.renderOrder = 12;
        this.mesh.visible = false;
        this.mesh.raycast = () => { };
    }
    reset() {
        this.seeded = false;
        this.moving = false;
        this.rest = 0;
        this.head = 0;
        this.history.clear();
        this.mesh.visible = false;
        this.geometry.setDrawRange(0, 0);
    }
    update(p, active, dt, radius, intensity, cssPxPerWorld, reducedMotion) {
        if (!Number.isFinite(p.x + p.y + p.z))
            return;
        dt = Number.isFinite(dt) ? clamp(dt, 0, .33) : 0;
        radius = clamp(radius, .045, 2.4);
        this.clock += dt;
        const now = this.clock, history = this.history;
        if (this.seeded && this.last.distanceTo(p) > Math.max(.70, radius * 6.75))
            this.reset();
        if (!this.seeded) {
            this.seeded = true;
            this.last.copy(p);
            this.anchor.copy(p);
            this.lastSample = now;
        }
        this.delta.subVectors(p, this.last);
        const moved = Math.hypot(this.delta.x, this.delta.z);
        const traveled = active && moved > Math.max(1e-6, .012 * dt);
        if (traveled) {
            const dx = this.delta.x / moved, dz = this.delta.z / moved;
            this.heading.set(dx, 0, dz);
            if (!this.moving && this.rest > .22)
                history.clear();
            if (!history.count) {
                history.push(this.last, now - dt, dx, dz);
                this.started = now;
            }
            const previous = history.at(history.count - 1), dot = previous.dx * dx + previous.dz * dz;
            if (dot < .70 && this.anchor.distanceToSquared(this.last) > radius * radius * .0012)
                history.push(this.last, now - dt, previous.dx, previous.dz);
            if (this.anchor.distanceToSquared(p) > radius * radius * .042 || now - this.lastSample > .047 || history.count < 2 || dot < .74) {
                history.push(p, now, dx, dz);
                this.anchor.copy(p);
                this.lastSample = now;
            }
            this.rest = 0;
        }
        else
            this.rest += dt;
        this.moving = active && (traveled || (this.moving && this.rest < .11));
        this.last.copy(p);
        this.head += ((this.moving ? 1 : 0) - this.head) * (1 - Math.exp(-dt * (this.moving ? 18 : 9)));
        const { detail, width } = trailScreenProfile(cssPxPerWorld, radius, this.art.minWidth, this.art.width, this.quality, this.profile);
        const life = this.art.life * (reducedMotion ? .82 : 1) * (1.07 - .07 * detail);
        const reach = this.art.length * (.90 + .10 * detail);
        const end = history.count ? history.at(history.count - 1) : null;
        const liveJoin = end && this.moving ? Math.hypot(end.x - p.x, end.z - p.z) : 0;
        const headArc = end ? end.arc + liveJoin : 0;
        let first = 0;
        while (first + 1 < history.count && (now - history.at(first + 1).t > life || headArc - history.at(first + 1).arc > reach * radius))
            first++;
        const bodyCount = history.count - first;
        const addJoin = Boolean(liveJoin > .0005 && end && this.moving);
        const useBody = Boolean(end && now - end.t < life && bodyCount + (addJoin ? 1 : 0) > 1);
        const useHead = (this.head > .018 && history.behind(radius * 1.71, p, this.wake, this.wakeDir)) ? this.head : 0;
        this.mesh.visible = intensity > .001 && (useBody || useHead > .001);
        if (!this.mesh.visible) {
            this.geometry.setDrawRange(0, 0);
            return;
        }
        this.sphere.center.copy(p);
        this.sphere.radius = radius * (reach + 3.1);
        const u = this.mat.uniforms;
        u.uToken.value.copy(p);
        u.uDir.value.copy(this.heading);
        u.uTime.value = now;
        u.uDetail.value = detail;
        u.uLife.value = life;
        u.uReach.value = reach;
        u.uRadius.value = radius;
        u.uStrength.value = clamp(intensity * 1.09, 0, 1.26);
        u.uMotion.value = this.moving ? 1 : 0;
        u.uHead.value = useHead * (reducedMotion ? .65 : 1);
        u.uStart.value = 1 - smooth(.02, .31, now - this.started);
        u.uQuiet.value = reducedMotion ? 1 : 0;
        if (useBody) {
            for (let j = 0; j < bodyCount + (addJoin ? 1 : 0); j++) {
                const k = first + j, sample = k < history.count ? history.at(k) : null;
                const a = history.at(Math.max(0, Math.min(history.count - 1, k - 1)));
                const b = k + 1 < history.count ? history.at(k + 1) : (addJoin ? p : history.at(history.count - 1));
                const vx = sample ? sample.x : p.x, vy = sample ? sample.y : p.y, vz = sample ? sample.z : p.z;
                let tx = b.x - a.x, tz = b.z - a.z, norm = Math.hypot(tx, tz);
                if (norm < .0005) {
                    tx = sample?.dx ?? this.heading.x;
                    tz = sample?.dz ?? this.heading.z;
                    norm = Math.hypot(tx, tz) || 1;
                }
                const arc = Math.max(0, headArc - (sample?.arc ?? headArc)) / radius;
                const turn = sample && k > 0 && k + 1 < history.count ? clamp(a.dx * history.at(k + 1).dz - a.dz * history.at(k + 1).dx, -1, 1) : 0;
                const age = clamp((now - (sample?.t ?? now)) / life, 0, 1);
                // All share the same lifetime and sample clock, not the same outline.
                const silhouette = this.id === '01' ? .89 + .10 * Math.sin(arc * .47) :
                    this.id === '02' ? .85 + .16 * Math.sin(arc * .67 - now * 4) * (1 - age) :
                        this.id === '03' ? .79 + .092 * Math.abs(turn) :
                            this.id === '04' ? .90 + .096 * Math.sin(arc * .54) :
                                this.id === '05' ? .86 + .14 * Math.sin(arc * .83) : .81 + .14 * Math.abs(Math.sin(arc * .96));
                const half = width * radius * .5 * silhouette * (.93 - .21 * age);
                for (let i = 0; i < 2; i++) {
                    const x = i * 2 - 1, w = x * half, ix = j * 2 + i;
                    this.pos.setXYZ(ix, vx - tz / norm * w, vy + .056, vz + tx / norm * w);
                    this.data.setXYZW(ix, x, sample?.t ?? now, arc, 0);
                    this.bend.setX(ix, turn);
                }
            }
        }
        // Energized cap is behind the pawn and sampled from the ridden polyline.
        // No forward tangent stretch, ring, hit-test target, or little phantom pawns.
        const base = (this.cap + 1) * 2, headW = width * radius * .27 * (1 + .1 * (1 - detail));
        for (let i = 0; i < 4; i++) {
            const x = i % 2 * 2 - 1, z = (i > 1 ? 1 : -1), X = x * headW, Y = z * radius * this.art.head * .73;
            this.pos.setXYZ(base + i, this.wake.x - this.wakeDir.z * X + this.wakeDir.x * Y, this.wake.y + .058, this.wake.z + this.wakeDir.x * X + this.wakeDir.z * Y);
            this.data.setXYZW(base + i, x, z, 0, 1);
            this.bend.setX(base + i, 0);
        }
        this.geometry.setDrawRange(useHead > 0 ? 0 : 6, (useHead > 0 ? 6 : 0) + (useBody ? (bodyCount + (addJoin ? 1 : 0) - 1) * 6 : 0));
        this.pos.needsUpdate = this.data.needsUpdate = this.bend.needsUpdate = true;
    }
    dispose() { this.geometry.dispose(); this.mat.dispose(); }
}
