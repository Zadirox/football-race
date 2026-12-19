import type { ActingId } from './acting';
type Point = readonly [number, number];
type Hand = {
    side: 'L' | 'R';
    wrist: Point;
    target: Point;
    bend: -1 | 1;
};
export declare const grips: Record<ActingId, readonly [Point, Point]>;
export declare const resting: Record<ActingId, readonly Hand[]>;
export declare const faceMarks: Record<ActingId, readonly [number, number, number, number, number, number]>;
export {};
