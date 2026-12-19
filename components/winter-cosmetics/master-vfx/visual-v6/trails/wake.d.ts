import { Mesh, Vector3 } from 'three';
import type { TrailId, TrailQuality } from '../../token-trails/types';
type HistoryPoint = {
    x: number;
    y: number;
    z: number;
    t: number;
    arc: number;
    dx: number;
    dz: number;
};
export declare class RouteHistory {
    readonly cap: number;
    readonly data: HistoryPoint[];
    count: number;
    private head;
    constructor(cap: number);
    clear(): void;
    at(index: number): HistoryPoint;
    push(pos: Vector3, t: number, dx: number, dz: number): void;
    behind(distance: number, live: Vector3, p: Vector3, d: Vector3): boolean;
}
/** CSS px, not physical framebuffer pixels; one legible contour across DPRs. */
type ScreenProfile = {
    detail: number;
    width: number;
    maxCss: number;
};
export declare function trailScreenProfile(cssPxPerWorld: number, radius: number, minWidth: number, authored: number, quality: TrailQuality, out?: ScreenProfile): ScreenProfile;
export declare class V6Wake {
    readonly quality: TrailQuality;
    readonly mesh: Mesh;
    readonly history: RouteHistory;
    private readonly geometry;
    private readonly pos;
    private readonly data;
    private readonly bend;
    private readonly mat;
    private readonly art;
    private readonly cap;
    private readonly last;
    private readonly anchor;
    private readonly delta;
    private readonly heading;
    private readonly wake;
    private readonly wakeDir;
    private readonly sphere;
    private readonly profile;
    private clock;
    private lastSample;
    private rest;
    private head;
    private started;
    private seeded;
    private moving;
    private readonly id;
    constructor(id: TrailId, quality: TrailQuality);
    reset(): void;
    update(p: Vector3, active: boolean, dt: number, radius: number, intensity: number, cssPxPerWorld: number, reducedMotion: boolean): void;
    dispose(): void;
}
export {};
