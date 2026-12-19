import type { EggAnimation } from './types';
type Pixel = readonly [x: number, y: number];
type Site = Readonly<{
    anchor: Pixel;
    cover: readonly Pixel[];
    name: string;
}>;
export declare const WINTER_SECRET_SITES: Readonly<Record<EggAnimation, Site>>;
export declare const SECRET_ART_WIDTH = 1774;
export declare const SECRET_ART_HEIGHT = 887;
export declare function winterSecretAnchor(id: EggAnimation): {
    u: number;
    v: number;
};
export declare function winterSecretHitPercent(id: EggAnimation): {
    left: string;
    top: string;
};
export {};
