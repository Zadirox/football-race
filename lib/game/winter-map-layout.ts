import geometry from '@/public/art/map/environment/chapter-02/chapter-02-geometry-v2.json';
import type { MapPoint } from '@/lib/game/map-layout';

const points = new Map<number, MapPoint>(
  geometry.points.map(({ idx, x, y }) => [idx, { idx, x, y, zone: 'winter' }]),
);

export const winterPath = geometry.routePath
  .map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'} ${(x * geometry.worldWidth).toFixed(2)} ${(y * geometry.worldHeight).toFixed(2)}`)
  .join(' ');

export function winterCellPoint(idx: number): MapPoint | undefined {
  return points.get(idx);
}
