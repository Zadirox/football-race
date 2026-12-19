import { Group } from 'three';
import type { Bounds, Factory, LayerFrame } from '../types';
/** Painted positions sampled on a proportional 1600×800 registration grid. */
export declare const atlasPoint: (x: number, y: number, h: number) => import("three").Vector3;
type SteamSource = {
    x: number;
    y: number;
    dx: number;
    dy: number;
    span: number;
    opacity: number;
};
type Light = {
    x: number;
    y: number;
    radius: number;
    ink: string;
    weight: number;
    period?: number;
};
export declare function cityGlows(group: Group, lights: readonly Light[], height?: number): {
    update(f: LayerFrame): void;
    dispose(): void;
};
export declare function citySteam(group: Group, sources: readonly SteamSource[], count: number, seed: number, followTrain?: boolean): {
    update(f: LayerFrame, bounds: Bounds, stationShift?: number): number;
    dispose(): void;
};
export declare const station: Factory;
export {};
