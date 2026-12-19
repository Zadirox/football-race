export const lerp = (a, b, q) => a + (b - a) * q;
export const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const damp = (a, b, dt, tau) => lerp(a, b, 1 - Math.exp(-dt / tau));
const wrap = (f) => f - Math.floor(f);
export function channel(c, t0, i, cyclic = false) {
    const t = cyclic ? wrap(t0) : clamp(t0);
    let j = 0;
    while (j < c.length - 2 && t > c[j + 1][0])
        j++;
    const a = c[j], b = c[j + 1], u = clamp((t - a[0]) / (b[0] - a[0]));
    // Piecewise Hermite creates contact holds and controlled overshoots authored as keys.
    return lerp(a[1 + i] ?? 0, b[1 + i] ?? 0, u * u * (3 - 2 * u));
}
// normalized cycle, upper and lower angles, compressed stride, vertical lift, boot plant
export const WALK = [
    [0, -.25, .04, 0, 0, 1], [.14, -.12, .17, .009, 0, 1], [.29, .08, .19, .008, 0, 1], [.48, .27, .11, 0, 0, .76],
    [.56, .38, -.20, -.010, .012, .0], [.70, .22, -.54, -.007, .048, 0], [.85, -.16, -.26, .004, .039, 0], [.96, -.27, .018, .002, .003, .48], [1, -.25, .04, 0, 0, 1],
];
// Deliberately unequal drive, long glide, short skate recovery. Each side is sampled half a cycle apart.
export const SKATE = [
    [0, -.13, -.29, .041, .002, 1], [.19, -.09, -.23, .035, 0, 1], [.40, .26, -.32, .049, 0, 1], [.54, .60, -.04, .086, .009, 0],
    [.70, .20, -.53, .022, .059, 0], [.85, -.22, -.43, .007, .035, 0], [.96, -.15, -.31, .029, .005, .5], [1, -.13, -.29, .041, .002, 1],
];
const SIT = [[0, 0], [.18, .040], [.39, .20], [.59, .66], [.82, 1.05], [1, 1]];
const STAND = [[0, 1], [.17, .98], [.31, .82], [.52, .40], [.75, .066], [1, 0]];
export const seatCurve = (enter, q) => channel(enter ? SIT : STAND, q, 0);
// Exertion, apex hold and asymmetrically weighted return. Two coordinates extracted by rig.
const CURL = [[0, 0, 0], [.16, -.11, .12], [.39, .77, .71], [.53, 1, 1], [.64, .90, .86], [.87, .18, .28], [1, 0, 0]];
const SIP = [[0, 0], [.11, -.04], [.29, .28], [.48, 1], [.66, .94], [.85, .29], [1, 0]];
const STRUM = [[0, -.25], [.18, -.78], [.37, 1], [.58, .60], [.78, -.16], [1, -.25]];
const TALK = [[0, 0, 0], [.15, -.10, .10], [.32, .75, -.16], [.49, 1, .48], [.70, .32, .28], [.87, .08, -.09], [1, 0, 0]];
const POINT = [[0, 0, 0], [.12, -.15, .10], [.36, 1, -.30], [.53, .75, -.17], [.72, .63, .1], [1, 0, 0]];
const NOD = [[0, 0], [.20, -.15], [.39, 1], [.62, -.25], [.80, .30], [1, 0]];
const LAUGH = [[0, 0], [.1, -.16], [.24, 1], [.39, .23], [.48, .76], [.66, .12], [.76, .39], [1, 0]];
const BRAKE = [[0, 0], [.22, .91], [.41, 1], [.62, .35], [.85, -.11], [1, 0]];
export const curl = (time, i) => channel(CURL, time / 1.82, i, true);
export const sip = (time) => channel(SIP, time / 2.50, 0, true);
export const strum = (time) => channel(STRUM, time / .27, 0, true);
export const chant = (time, i) => channel(TALK, time / 1.05, i);
export const point = (time, i) => channel(POINT, time / .90, i);
export const nod = (time) => channel(NOD, time / .63, 0);
export const laugh = (time) => channel(LAUGH, time / 1.16, 0);
export const brake = (time) => channel(BRAKE, time / .48, 0);
export const PERSON = {
    malder: { pace: .39, stride: .88, arms: .62, drive: 1.04, breath: .68, after: .88 },
    klyk: { pace: .37, stride: .82, arms: .65, drive: .87, breath: .72, after: .35 },
    fazzy: { pace: .36, stride: .87, arms: .66, drive: 1.12, breath: .67, after: 1 },
    proxy: { pace: .41, stride: 1.05, arms: .78, drive: 1.13, breath: .78, after: .42 },
    serge: { pace: .57, stride: 1.04, arms: .68, drive: .96, breath: .54, after: .39 },
};
