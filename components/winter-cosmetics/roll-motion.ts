const TAU = Math.PI * 2;
const wrap = (angle: number) => ((angle % TAU) + TAU) % TAU;
const shortest = (from: number, to: number) => wrap(to - from + Math.PI) - Math.PI;

export const DIE_DISPLAY_ANGLES = [.29, .51, -.085] as const;
export type DiePose = { x: number; y: number; rx: number; ry: number; rz: number; shadow: number };
export const DIE_REST: DiePose = {
  x: 0, y: 0, rx: DIE_DISPLAY_ANGLES[0], ry: DIE_DISPLAY_ANGLES[1], rz: DIE_DISPLAY_ANGLES[2], shadow: 1,
};

/** Visual only. A repeating low-energy skid can wait for any server latency. */
export function tumbleDie(seconds: number): DiePose {
  const t = Math.max(0, seconds);
  if (t === 0) return DIE_REST;
  const approach = Math.min(1, t / .29);
  const travel = 1 - (1 - approach) ** 3;
  const phase = (t + .041) % .29 / .29;
  const bounce = 4 * phase * (1 - phase);
  const height = bounce * (.06 + .24 * Math.exp(-2.6 * t)) * Math.min(1, t / .055);
  const spin = 4.7 * t + 5.2 * (1 - Math.exp(-2.9 * t));
  return {
    x: .23 * travel * Math.cos(t * 3.6), y: height,
    rx: wrap(.29 + spin), ry: wrap(.51 + spin * .67), rz: wrap(-.085 + spin * .51),
    shadow: 1 - height * 1.65,
  };
}

/** Settle continuously from the current pose, with one diminishing rebound. */
export function settleDie(from: DiePose, seconds: number): DiePose {
  const t = Math.max(0, Math.min(1, seconds / .46));
  if (t === 1) return DIE_REST;
  const remain = (1 - t) ** 3;
  const lerpAngle = (start: number, end: number) => start + shortest(start, end) * (1 - remain);
  const rebound = t > .26 ? Math.sin((t - .26) / .74 * Math.PI) * .065 * (1 - t) : 0;
  const y = Math.max(0, from.y * remain + rebound);
  return {
    x: from.x * remain, y,
    rx: lerpAngle(from.rx, DIE_REST.rx), ry: lerpAngle(from.ry, DIE_REST.ry), rz: lerpAngle(from.rz, DIE_REST.rz),
    shadow: 1 - y * 1.65,
  };
}
