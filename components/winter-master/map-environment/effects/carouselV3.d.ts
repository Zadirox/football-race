import { Group } from 'three';
import type { LayerFrame } from '../types';
export declare function makeCarouselV3(): {
    root: Group<import("three").Object3DEventMap>;
    update(f: LayerFrame): void;
    dispose(): void;
};
