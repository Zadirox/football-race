import type { FireworkVisualCue, LayerFrame } from '../types';
/** Sound can only follow the rendered chronology. Do not recover missed moments after a pan/pause. */
export declare const ROOF_SHELLS: readonly [{
    readonly delay: 0.08;
    readonly x: 0;
    readonly z: 0;
    readonly factor: 1;
}, {
    readonly delay: 1.04;
    readonly x: -18;
    readonly z: 9;
    readonly factor: 0.72;
}, {
    readonly delay: 2.12;
    readonly x: 16;
    readonly z: -8;
    readonly factor: 0.89;
}];
export declare const ROOF_BURST_DELAY = 0.49;
type Marker = {
    u: number;
    v: number;
    variant: number;
    shell: number;
    mark: number;
};
export declare class FireworkSoundTimeline {
    private readonly area;
    private key;
    private sent;
    constructor(area: 'roof' | 'plaza');
    event(time: number, age: number): void;
    emit(frame: LayerFrame, age: number, phase: FireworkVisualCue['phase'], m: Marker): void;
}
export {};
