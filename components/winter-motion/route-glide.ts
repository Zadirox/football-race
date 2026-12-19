import geometry from '@/public/art/map/environment/chapter-02/chapter-02-geometry-v2.json';
import type { MovePhase } from './motion-phase';

export const WINTER_CINEMA = { prepare: 500, between: 850, settle: 400, finish: 1000 } as const;

export type WinterBeat = {
  phase: MovePhase;
  from: number;
  to: number;
  first?: boolean;
  last?: boolean;
  startedAt?: number;
};

type Point = { x: number; y: number };
const size = { x: geometry.worldWidth, y: geometry.worldHeight };
const route = geometry.routePath;
const mapPixels = (p: Point) => ({ x: p.x * size.x, y: p.y * size.y });
const cells = new Map(geometry.points.map(p => [p.idx, mapPixels(p)]));
const samples = route.map(mapPixels);
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
// Same closest projected route sample convention as Master cinematic.ts/scene.tsx.
const nearest = new Map(Array.from(cells, ([id, p]) => [
  id, samples.reduce((best, sample, index) => dist(p, sample) < dist(p, samples[best]!) ? index : best, 0),
]));
const isWinter = (index: number) => cells.has(index);

export function planWinterBeats(from: number, to: number, reduced: boolean) {
  const count = Math.abs(to - from);
  // Long synchronizations/teleports and boundary crossings keep existing catch-up behavior.
  if (reduced || count === 0 || count > 8 || !isWinter(from) || !isWinter(to)) return undefined;
  const dir = Math.sign(to - from);
  const beats: { at: number; beat: WinterBeat }[] = [{ at: 0, beat: { phase: 'prepare', from, to: from } }];
  for (let i = 0; i < count; i++) {
    beats.push({ at: WINTER_CINEMA.prepare + i * WINTER_CINEMA.between, beat: {
      phase: 'ride', from: from + i * dir, to: from + (i + 1) * dir, first: i === 0, last: i === count - 1,
    } });
  }
  const settleAt = WINTER_CINEMA.prepare + count * WINTER_CINEMA.between;
  beats.push({ at: settleAt, beat: { phase: 'settle', from: to, to } });
  beats.push({ at: settleAt + WINTER_CINEMA.settle, beat: { phase: 'finish', from: to, to } });
  return { beats, endAt: settleAt + WINTER_CINEMA.settle + WINTER_CINEMA.finish };
}

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Master token compression, adapted to the two visible axes of the strict top-down board. */
export function routePrepareFrames(): Keyframe[] {
  return Array.from({ length: 13 }, (_, index) => {
    const t = index / 12;
    const spread = 1 + .055 * Math.sin(t * Math.PI);
    return { offset: t, transform: `translate(-50%, -100%) scale(${spread.toFixed(5)})` };
  });
}

export function routeGlideFrames(beat: WinterBeat): Keyframe[] {
  const { from, to, first, last } = beat;
  const start = cells.get(from), end = cells.get(to), a = nearest.get(from), b = nearest.get(to);
  if (!start || !end || a === undefined || b === undefined || a === b) return [];
  const points = a < b ? samples.slice(a, b + 1) : samples.slice(b, a + 1).reverse();
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + dist(points[i - 1]!, points[i]!));
  const tail = lengths[lengths.length - 1]!;
  if (tail === 0) return [];
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const launch = first ? t * t * (2 - t) : t;
    // Master's cubic settle easing on the trailing end, normalized so the
    // visual destination is the exact authoritative cell (never overshoot).
    const tailTime = WINTER_CINEMA.settle / WINTER_CINEMA.between;
    const seam = 1 - tailTime;
    const speed = 1 / (seam + tailTime / 3);
    const u = !last ? launch : launch < seam ? speed * launch
      : seam * speed + tailTime * speed / 3 * (1 - (1 - (launch - seam) / tailTime) ** 3);
    const target = u * tail;
    let j = 1;
    while (j < lengths.length - 1 && lengths[j]! < target) j++;
    const p = lerp(points[j - 1]!, points[j]!, (target - lengths[j - 1]!) / Math.max(1e-9, lengths[j]! - lengths[j - 1]!));
    // Snap only the endpoints to their authoritative cell centers, not to an approximate sample.
    const expected = lerp(start, end, u);
    const sampled = lerp(points[0]!, points[points.length - 1]!, u);
    const x = p.x + expected.x - sampled.x - end.x;
    const y = p.y + expected.y - sampled.y - end.y;
    return { offset: t, transform: `translate(-50%, -100%) translate(${x.toFixed(3)}px, ${y.toFixed(3)}px)` };
  });
}
