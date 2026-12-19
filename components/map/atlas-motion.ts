/** Map viewing only. No player progression state belongs in the atlas. */
export type AtlasChapter = 1 | 2;
export type AtlasDirection = 1 | -1;

export const ATLAS_TURN_MS = 1600;
export const ATLAS_MAX_PIXELS = 820_000;

export function atlasDirection(from: AtlasChapter, to: AtlasChapter): AtlasDirection {
  return from < to ? 1 : -1;
}

export function atlasProgress(elapsedMs: number): number {
  return Math.max(0, Math.min(1, elapsedMs / ATLAS_TURN_MS));
}

function smoothstep(start: number, end: number, t: number) {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

export function atlasPose(progress: number, width: number, height: number) {
  const lift = smoothstep(0, .24, progress);
  const sweep = smoothstep(.10, .91, progress);
  const resolve = smoothstep(.73, 1, progress);
  // A tighter roll gives the page enough body in portrait without taking the entire screen.
  const radius = (.115 + .043 * (1 - smoothstep(.30, .86, progress))) *
    Math.min(1, height / (width * .71));
  return {
    hinge: 1 - .09 * lift - 1.08 * sweep - .13 * resolve,
    radius,
    lift,
    opacity: 1 - resolve,
  };
}

export function atlasColumn(u: number, pose: ReturnType<typeof atlasPose>) {
  const inside = u - pose.hinge;
  if (inside <= 0) return { x: u, z: 0, normal: 1 };
  const arc = Math.min(Math.PI, inside / pose.radius);
  return {
    x: pose.hinge + pose.radius * Math.sin(arc) - Math.max(0, inside - Math.PI * pose.radius),
    z: pose.radius * (1 - Math.cos(arc)),
    normal: Math.cos(arc),
  };
}

export function atlasSurfaceSize(width: number, height: number, devicePixelRatio: number) {
  const scale = Math.min(1.12, Math.max(1, devicePixelRatio), Math.sqrt(ATLAS_MAX_PIXELS / (width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}
