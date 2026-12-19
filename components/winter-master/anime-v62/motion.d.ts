/** Key poses projected into the existing cropped cel geometry. No retiming of gameplay/audio. */
export type RId = 'malder' | 'klyk' | 'fazzy' | 'proxy' | 'serge';
export declare const lerp: (a: number, b: number, q: number) => number;
export declare const clamp: (n: number, a?: number, b?: number) => number;
export declare const smooth: (a: number, b: number, x: number) => number;
export declare const damp: (a: number, b: number, dt: number, tau: number) => number;
type Frame = readonly [number, ...number[]];
type Curve = readonly Frame[];
export declare function channel(c: Curve, t0: number, i: number, cyclic?: boolean): number;
export declare const WALK: Curve;
export declare const SKATE: Curve;
export declare const seatCurve: (enter: boolean, q: number) => number;
export declare const curl: (time: number, i: number) => number;
export declare const sip: (time: number) => number;
export declare const strum: (time: number) => number;
export declare const chant: (time: number, i: number) => number;
export declare const point: (time: number, i: number) => number;
export declare const nod: (time: number) => number;
export declare const laugh: (time: number) => number;
export declare const brake: (time: number) => number;
export declare const PERSON: Record<RId, {
    pace: number;
    stride: number;
    arms: number;
    drive: number;
    breath: number;
    after: number;
}>;
export {};
