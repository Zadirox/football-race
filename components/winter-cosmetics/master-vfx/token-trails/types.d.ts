import type { Group, Object3D, Vector3 } from 'three';
export type TrailId = '01' | '02' | '03' | '04' | '05' | '06';
export type TrailQuality = 'low' | 'medium' | 'high';
export type ParticleKind = 'spark' | 'mist' | 'flake' | 'shard' | 'pixel' | 'star' | 'ember' | 'frost';
export type Palette = readonly [string, string, string];
export interface Layer {
    kind: ParticleKind;
    rate: number;
    life: number;
    size: number;
    spread: number;
    speed: number;
    lift?: number;
    color?: string;
    opacity?: number;
    additive?: boolean;
}
export interface Ribbon {
    color: string;
    width: number;
    opacity: number;
    life: number;
    offset?: number;
    height?: number;
    texture?: 'flow' | 'grid' | 'lightning' | 'fog' | 'silk';
}
export interface AccentFrame {
    time: number;
    dt: number;
    pos: Vector3;
    dir: Vector3;
    moving: boolean;
    start: boolean;
    stop: boolean;
    reset: boolean;
    intensity: number;
    quality: TrailQuality;
    radius: number;
    target: Object3D;
    /** Backward arc sample on actual travelled points and its tangent. */
    wake?: Vector3 | null;
    wakeDir?: Vector3;
}
export interface AccentContext {
    group: Group;
    quality: TrailQuality;
}
export interface Accent {
    update(frame: AccentFrame): void;
    dispose(): void;
}
export interface Preset {
    id?: TrailId;
    palette: Palette;
    layers: readonly Layer[];
    ribbons: readonly Ribbon[];
    createAccent?: (ctx: AccentContext) => Accent;
}
