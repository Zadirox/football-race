/** One graph per map: local predecode, sample-accurate cues and bounded simultaneous voices. */
export interface SharedEggAudio {
    context: AudioContext;
    /** Host-owned egg music / foley category. */
    destination: AudioNode;
    /** Host-owned speech category, the same as other voiced lines. */
    voiceDestination: AudioNode;
    /** Evaluated at actual audible start (not at predecode). */
    voiceIsAudible?: () => boolean;
    /** Muting accompaniment must not duck the rest of the map on its behalf. */
    eggIsAudible?: () => boolean;
    /** Optional host ducking for music/ambience during speech. */
    duck?: (gain: number, fade: number) => void;
    /** Preferred lease-based ducking (avoids conflicts between concurrent speakers). */
    acquireDuck?: (gain?: number) => () => void;
}
export type ScheduledCue = {
    url: string;
    at: number;
    gain: number;
    pan: number;
    length?: number;
};
export declare function eggPeakCurve(): Float32Array<ArrayBuffer>;
export declare class EggAudio {
    private readonly onDuck?;
    private readonly output?;
    private ctx?;
    private graphs?;
    private shared?;
    private ownsContext;
    private decode?;
    private inFlight;
    private cache;
    private cacheBytes;
    private static readonly maxCacheBytes;
    private queued;
    private wip;
    private voices;
    private previewVoices;
    private previewGeneration;
    private generation;
    private baseDuck;
    private appliedDuck;
    private speech;
    private applyDuck;
    private closed;
    private abort;
    private volume;
    private master;
    /** Optional host music hook. The demo has no always-on music. */
    constructor(onDuck?: ((gain: number, fade: number) => void) | undefined, output?: (() => SharedEggAudio | null) | undefined);
    private get;
    /** No audible context or playback until a trusted user gesture. */
    prewarm(urls: Iterable<string>): void;
    private pump;
    setLevels(master: number, volume: number): void;
    private setup;
    private fade;
    stopPreview(): void;
    stop(): void;
    preview(cues: ScheduledCue[], indexTime: number, length: number): void;
    play(cues: ScheduledCue[], indexTime: number, sceneLength: number, duck?: boolean, isPreview?: boolean): void;
    dispose(): void;
}
