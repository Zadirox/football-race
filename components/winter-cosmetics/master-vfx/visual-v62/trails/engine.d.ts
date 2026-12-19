import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Sphere, Vector3, type Texture } from 'three';
import { RouteHistory } from '../../visual-v6/trails/wake';
import type { TrailArt62 } from './types';
import type { TrailId, TrailQuality } from '../../token-trails/types';
export declare class TrailRibbon62 {
    readonly id: TrailId;
    readonly art: TrailArt62;
    private readonly optics?;
    readonly mesh: Mesh;
    readonly history: RouteHistory;
    readonly position: BufferAttribute<import("three").BufferAttributeEventMap>;
    readonly data: BufferAttribute<import("three").BufferAttributeEventMap>;
    readonly geometry: BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>;
    readonly mat: ShaderMaterial;
    readonly bounds: Sphere;
    private readonly last;
    private readonly anchor;
    private clock;
    private paintClock;
    private launchTime;
    private stopTime;
    private lastSample;
    private lastMotionTime;
    private ready;
    private moving;
    get sampleTime(): number;
    get stopProgress(): number;
    constructor(id: TrailId, art: TrailArt62, optics?: {
        flip: Texture;
        foil: Texture;
    } | undefined);
    reset(): void;
    update(p: Vector3, active: boolean, elapsed: number, radius: number, px: number, quality: TrailQuality, reduced: boolean, intensity: number, show?: boolean): void;
    dispose(): void;
}
