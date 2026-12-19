import { Group } from 'three';
import type { Frame61 } from './types';
export declare function createIce61(): {
    group: Group<import("three").Object3DEventMap>;
    update: (f: Frame61) => void;
    dispose: () => void;
};
