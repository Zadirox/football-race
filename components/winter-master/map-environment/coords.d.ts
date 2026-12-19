import { Vector3 } from 'three';
import type { Bounds, UV } from './types';
export declare const WIDTH = 20, HEIGHT = 10;
export declare const point: (u: number, v: number, h?: number) => Vector3;
export declare const uv: (x: number, z: number) => UV;
export declare const intersects: (a: Bounds, b: Bounds) => boolean;
export declare const FULL: Bounds;
export declare const clamp: (n: number, a?: number, b?: number) => number;
export declare const hash: (a: number) => number;
