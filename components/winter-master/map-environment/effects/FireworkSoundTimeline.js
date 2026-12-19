/** Sound can only follow the rendered chronology. Do not recover missed moments after a pan/pause. */
export const ROOF_SHELLS = [
    { delay: .08, x: 0, z: 0, factor: 1 },
    { delay: 1.04, x: -18, z: 9, factor: .72 },
    { delay: 2.12, x: 16, z: -8, factor: .89 },
];
export const ROOF_BURST_DELAY = .49;
const WINDOW = .108;
export class FireworkSoundTimeline {
    area;
    key = '';
    sent = new Set();
    constructor(area) {
        this.area = area;
    }
    event(time, age) {
        const key = this.area + ':' + Math.round(1000 * (time - age));
        if (this.key !== key) {
            this.key = key;
            this.sent.clear();
        }
    }
    emit(frame, age, phase, m) {
        const delta = age - m.mark;
        if (!frame.onFireworkSound || frame.dt <= 0 || delta < 0 || delta > WINDOW)
            return;
        const p = frame.viewport;
        if (m.u < p[0] - .01 || m.v < p[1] - .018 || m.u > p[2] + .01 || m.v > p[3] + .018)
            return;
        const sent = phase + ':' + m.shell;
        if (this.sent.has(sent))
            return;
        this.sent.add(sent);
        try {
            frame.onFireworkSound({ id: this.key + ':' + sent, phase, site: this.area, shell: m.shell, u: m.u, v: m.v, variant: m.variant, lag: delta });
        }
        catch { /* Audio is never a rendering dependency. */ }
    }
}
