import type { MapTransform } from '../map/usePanZoom';

export const BOARD_PIXEL_WIDTH = 4096;
export const BOARD_PIXEL_HEIGHT = 2048;
export const BOARD_WORLD_WIDTH = 20;
export const BOARD_WORLD_HEIGHT = 10;

/** One pan/zoom source for DOM cells, hotspots and the viewport-sized Three scene. */
export function projectWinterCamera(viewWidth: number, viewHeight: number, transform: MapTransform) {
  const ratio = BOARD_PIXEL_WIDTH * transform.scale / BOARD_WORLD_WIDTH;
  const x = (viewWidth / 2 - transform.x) / ratio - BOARD_WORLD_WIDTH / 2;
  const z = (viewHeight / 2 - transform.y) / ratio - BOARD_WORLD_HEIGHT / 2;
  return { x, z, halfWidth: viewWidth / (2 * ratio), halfHeight: viewHeight / (2 * ratio) };
}
