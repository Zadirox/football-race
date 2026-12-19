import type { Group } from 'three';
export type Frame61 = {
    time: number;
    dt: number;
    px: number;
    lod: number;
    speed: number;
    start: number;
    stop: number;
    reduced: boolean;
    heading: number;
};
export type Art61 = {
    group: Group;
    update: (frame: Frame61) => void;
    dispose: () => void;
};
