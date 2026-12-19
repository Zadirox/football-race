import { type Texture } from 'three';
import { type CityRuntime } from './runtime';
import type { DetailMaps } from './types';
export type { CityRuntime, CitySettings, CityStats } from './runtime';
export type { Bounds, Category, Quality, UV, DetailMaps } from './types';
export { CATEGORY } from './types';
export { createCityRuntime, visibleBounds, LABELS, QUALITY, QUALITY_ORDER, PLAZA_SHOW_DURATION } from './runtime';
export { point, uv, WIDTH, HEIGHT } from './coords';
export declare function MapEnvironment({ runtime, map, detailMaps, measure, creativeEnvironment }: {
    runtime: CityRuntime;
    map?: Texture;
    detailMaps?: DetailMaps;
    measure?: boolean;
    creativeEnvironment?: boolean;
}): null;
