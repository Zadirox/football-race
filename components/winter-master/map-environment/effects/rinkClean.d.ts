import { Group, Texture } from 'three';
import type { LayerFrame } from '../types';
/** Original-image pixel rectangle, same numbers times four in the HD master. */
export declare const rinkCrop: readonly [1333, 600, 1578, 706];
export declare function restoreIce(group: Group, map?: Texture, hd?: Texture): {
    update(_f: LayerFrame): boolean;
    dispose(): void;
};
