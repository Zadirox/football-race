import { Group } from 'three';
import type { LayerFrame } from '../types';
export declare function makeSkaters(group: Group): {
    update(f: LayerFrame): void;
    dispose(): void;
};
