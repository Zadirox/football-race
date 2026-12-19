import { type Camera } from 'three';
import { type Bounds, type Category, type CityLayer, type Quality, type FireworkVisualCue } from './types';
export declare const PLAZA_SHOW_DURATION = 13.2;
export declare const QUALITY: Readonly<Record<Quality, {
    detail: number;
    particles: number;
}>>;
export declare const QUALITY_ORDER: Quality[];
export declare const LABELS: Record<Category, string>;
export interface CitySettings {
    quality: Quality;
    enabled: Record<Category, boolean>;
    snow: number;
    reduced: boolean;
    adaptive: boolean;
    viewport: Bounds;
    paused: boolean;
    automatic: boolean;
    fireworksTrigger: number;
    showTrigger: number;
    plazaTrigger: number;
    maxParticles: number;
    reservedParticles: number;
}
export interface CityStats {
    fps: number;
    particles: number;
    drawCalls: number;
    quality: Quality;
    visibleLayers: number;
    running: boolean;
    particleLimit: number;
    fireworks: boolean;
    lightShow: boolean;
    plazaShow: boolean;
}
export interface CityRuntime {
    settings: CitySettings;
    stats: CityStats;
    onTrainDeparture?: (cycle: number, u: number, v: number) => void;
    onFireworkSound?: (cue: FireworkVisualCue) => void;
    fire(): void;
    lightShow(): void;
    plazaShow(): void;
}
export declare function createCityRuntime(initial?: Partial<CitySettings>): CityRuntime;
export declare function visibleBounds(camera: Camera): Bounds;
export declare function allocateLimits(desired: readonly number[], limit: number, result?: number[]): number[];
export type MountedLayer = {
    layer: CityLayer;
    group: {
        visible: boolean;
    };
};
export declare class CityLoop {
    runtime: CityRuntime;
    private layers;
    private time;
    private switchAfter;
    private sampleSec;
    private sampleFrames;
    private sampleCalls;
    private under;
    private good;
    private cap;
    private lastQuality;
    private lastFire;
    private lastShow;
    private fireAt;
    private showAt;
    private next;
    private lastPlaza;
    private plazaAt;
    private hasStartedPlaza;
    private seed;
    private live;
    private want;
    private limits;
    private frame;
    constructor(runtime: CityRuntime, layers: MountedLayer[]);
    tick(raw: number, drawCalls: number, pixels: number, foreground?: boolean, mapPixels?: number, creativeEnvironment?: boolean): void;
}
