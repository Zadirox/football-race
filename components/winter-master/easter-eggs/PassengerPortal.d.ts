import type { EggVisualProps } from './types';
/** Foot placement on the station entrance landing, not on the printed roof.
 * The spectral siding follows the pedestrian apron west of the clock stairs.
 * Absolute board UVs; neither the interactive route nor the V3 train moves. */
export declare const EXPRESS_ANCHOR: readonly [0.224, 0.328, 0.42];
export declare const EXPRESS_UV: readonly [readonly [0.214, 0.334], readonly [0.203, 0.337], readonly [0.192, 0.339], readonly [0.179, 0.341], readonly [0.167, 0.342], readonly [0.158, 0.343], readonly [0.149, 0.341], readonly [0.142, 0.337]];
export declare function PassengerPortal({ state }: EggVisualProps): import("react").JSX.Element;
