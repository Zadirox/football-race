import type { Group, Texture } from 'three';
export declare const CATEGORY: readonly ["snow", "station", "stadium", "plaza", "park", "market", "river", "districts", "traffic", "events"];
export type Category = typeof CATEGORY[number];
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type UV = readonly [number, number];
export type Bounds = readonly [number, number, number, number];
export type FireworkVisualCue = {
    id: string;
    phase: 'prepare' | 'launch' | 'burst';
    site: 'roof' | 'plaza';
    shell: number;
    variant: number;
    u: number;
    v: number;
    lag: number;
};
export interface LayerFrame {
    time: number;
    dt: number;
    quality: Quality;
    detail: number;
    reduced: boolean;
    snow: number;
    budget: number;
    viewport: Bounds;
    fireworks: number;
    show: number;
    /** Seconds since the independent plaza event, -1 if inactive. */
    plazaShow?: number;
    /** Host hook; fired only when the visible train crosses an earned departure edge. */
    onTrainDeparture?: (cycle: number, u: number, v: number) => void;
    /** Audio acknowledges only phases dispatched by a rendered, foreground shell. */
    onFireworkSound?: (cue: FireworkVisualCue) => void;
    pixelHeight: number;
    /** Projected map width in CSS pixels, stable across DPR. Optional for older integrations. */
    mapPixels?: number;
    /** Continuous weights, not visibility switches. */
    closeDetail?: number;
    /** Independent opt-in scenic art direction; legacy by default. */
    creativeEnvironment?: boolean;
    overview?: number;
}
/** Optional color-correct, rect-registered local texture crops. No full-size HD map goes to WebGL. */
export type DetailMaps = Partial<Record<'station' | 'market' | 'park', Texture>>;
export interface LayerContext {
    group: Group;
    map?: Texture;
    detailMaps?: DetailMaps;
}
export interface CityLayer {
    id: Category;
    bounds?: Bounds;
    demand?: number;
    update(f: LayerFrame): number | void;
    dispose(): void;
}
export type Factory = (ctx: LayerContext) => CityLayer;
