import { type RefObject } from 'react';
import type { EggVisualState } from './types';
import { type KlykTimes } from './klyk';
export declare const smooth: (a: number, b: number, x: number) => number;
export declare function grinchTimes(state: EggVisualState): KlykTimes;
export declare function grinchCoda(times: KlykTimes): {
    put: number;
    stored: number;
};
/** Left-hand parcel model + 28 shader-only flecks; absent from all idle draws. */
export declare function GrinchRitual({ state }: {
    state: RefObject<EggVisualState>;
}): import("react").JSX.Element;
