import { Vector3 } from 'three';
export const WIDTH = 20, HEIGHT = 10;
export const point = (u, v, h = 0) => new Vector3((u - .5) * WIDTH, h, (v - .5) * HEIGHT);
export const uv = (x, z) => [x / WIDTH + .5, z / HEIGHT + .5];
export const intersects = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
export const FULL = [0, 0, 1, 1];
export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const hash = (a) => { const s = Math.sin(a * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
