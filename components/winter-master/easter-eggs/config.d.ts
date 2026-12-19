import { type EggDefinition, type EggMedia } from './types';
export type Point = {
    x: number;
    y: number;
};
export declare function normalizeEggs(raw: unknown): EggDefinition[];
export declare function routeClearance(u: number, v: number, cells: Point[], route: Point[]): number;
export declare function safeEggs(defs: EggDefinition[], cells: Point[], route: Point[]): EggDefinition[];
export declare function eggMedia(def: EggDefinition, amount?: number): EggMedia;
export declare const canActivate: (d: EggDefinition, ctx: {
    enabled: boolean;
    active: boolean;
    until: number;
    now: number;
    isMoving: boolean;
    found: number;
}) => boolean;
export declare function localEggURL(prefix: string, path?: string): string | undefined;
