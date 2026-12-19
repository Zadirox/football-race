import { describe, expect, it } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { BOARD_PIXEL_HEIGHT, BOARD_PIXEL_WIDTH, BOARD_WORLD_HEIGHT, BOARD_WORLD_WIDTH, projectWinterCamera } from '@/components/winter-eggs/world-projection';

describe('winter WebGL / DOM projection', () => {
  it.each([
    [1440, 900, { x: 199, y: 121, scale: .25 }],
    [390, 844, { x: -124, y: -79, scale: .71 }],
    [1488, 632, { x: -907, y: -315, scale: 1.67 }],
  ] as const)('maps artwork and hotspots to the same CSS pixels at %i×%i', (width, height, pan) => {
    const { x, z, halfWidth, halfHeight } = projectWinterCamera(width, height, pan);
    const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, .05, 60);
    camera.position.set(x, 16, z);
    camera.up.set(0, 0, -1);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    for (const [u, v] of [[0, 0], [.1403607666, .3912063134], [.9188275085, .6798196167], [1, 1]] as const) {
      const world = new Vector3((u - .5) * BOARD_WORLD_WIDTH, .098, (v - .5) * BOARD_WORLD_HEIGHT).project(camera);
      expect((1 + world.x) * width / 2).toBeCloseTo(pan.x + u * BOARD_PIXEL_WIDTH * pan.scale, 8);
      expect((1 - world.y) * height / 2).toBeCloseTo(pan.y + v * BOARD_PIXEL_HEIGHT * pan.scale, 8);
    }
  });
});
