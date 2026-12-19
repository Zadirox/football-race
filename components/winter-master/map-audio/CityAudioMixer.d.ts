import { type PortraitVoiceMotion } from '../visual-v61/portraits/motion';
import { type ResidentAudioCue } from './ResidentAudio';
import type { ResidentVoiceEvent, ResidentVoicePlayback } from '../map-residents/voice-contract';
import type { FireworkVisualCue } from '../map-environment/types';
export type CityAudioBus = 'master' | 'music' | 'ambience' | 'sfx' | 'voice';
export type SceneAudioBus = 'eggs' | 'automaticDialogue';
declare const ZONES: readonly [{
    readonly id: "station";
    readonly u: 0.266;
    readonly v: 0.218;
    readonly gain: 0.21;
}, {
    readonly id: "stadium";
    readonly u: 0.793;
    readonly v: 0.201;
    readonly gain: 0.19;
}, {
    readonly id: "rink";
    readonly u: 0.844;
    readonly v: 0.725;
    readonly gain: 0.17;
}, {
    readonly id: "market";
    readonly u: 0.769;
    readonly v: 0.584;
    readonly gain: 0.17;
}, {
    readonly id: "plaza";
    readonly u: 0.515;
    readonly v: 0.451;
    readonly gain: 0.16;
}, {
    readonly id: "river";
    readonly u: 0.528;
    readonly v: 0.839;
    readonly gain: 0.19;
}];
type ZoneId = typeof ZONES[number]['id'];
type BedId = ZoneId;
export type ZoneGain = {
    id: BedId;
    gain: number;
    pan: number;
    filter: number;
};
export declare const ambientDelay: (kind: "bell" | "chant", fraction: number) => number;
export declare function spatialZoneMix(u: number, v: number, zoom: number): ZoneGain[];
/** Candidate for a finite localized event, not an instruction to start a continuous bed. */
export declare function spatialBedMix(u: number, v: number, zoom: number): ZoneGain[];
type Clock = {
    now(): number;
    schedule(fn: () => void, delay: number): ReturnType<typeof setTimeout>;
    cancel(timer: ReturnType<typeof setTimeout>): void;
    random(): number;
};
/** Shared host port for Eight Trials; children never own this AudioContext. */
export type TrialAudioHost = {
    unlock: () => Promise<boolean>;
    getAudioPorts: () => {
        context: AudioContext;
        music: GainNode;
        sfx: GainNode;
        voice: GainNode;
        ui: GainNode;
    } | null;
    getMusicEnabled: () => boolean;
    subscribeMusicEnabled: (fn: () => void) => () => void;
    acquireCityDuck: (level: number) => () => void;
};
export declare class CityAudioMixer {
    private readonly base;
    private readonly clock;
    private readonly voiceObserver?;
    private levels;
    private sceneLevels;
    private active;
    private musicMuted;
    private musicListeners;
    private disposed;
    private manuallyUnlocked;
    private ctx?;
    private graph?;
    private u;
    private v;
    private zoom;
    private loaded;
    private clipBytes;
    private static readonly maxClipBytes;
    private inflight;
    private abort?;
    private localVoice?;
    private ambientAccent?;
    private fireworkOwners;
    private fireworkPlayed;
    private fireworkLoads;
    private fireworkLaunchWarm;
    private localPending;
    private localVariants;
    private localStarts;
    private localScheduledZone?;
    private localLastStart;
    private localLastByZone;
    private processingPool;
    private shots;
    private pending;
    private mixTimer?;
    private duckValue;
    private externalDuck;
    private trialDuck;
    private trialDuckLeases;
    private readonly trialHost;
    private extraLevels;
    private sceneDucks;
    private lastPlayed;
    private readonly leases;
    private readonly failures;
    private speaking?;
    private portraitSpeech?;
    private cueTimers;
    private epochs;
    private hidden;
    private visibility?;
    private ambientTimer?;
    private ambientEpoch;
    private ambientLoading;
    private lastAmbient;
    private lastTrain;
    private lastTrainCycle;
    private lastFestive;
    constructor(base?: string, clock?: Clock, voiceObserver?: ((e: ResidentVoiceEvent) => void) | undefined);
    getLevels(): {
        voice: number;
        music: number;
        sfx: number;
        master: number;
        ambience: number;
    };
    getOutputLevels(): {
        master: number;
        music: number;
        ambience: number;
        sfx: number;
        voice: number;
        eggs: number;
        ui: number;
        cinematics: number;
        trialMusic: number;
        trialVoice: number;
    };
    setMusicMuted(on: boolean): void;
    getSceneLevels(): {
        eggs: number;
        automaticDialogue: number;
    };
    setSceneLevel(bus: SceneAudioBus, level: number): void;
    stats(): {
        initialized: boolean;
        state: string;
        enabled: boolean;
        decoded: number;
        decodedBytes: number;
        loading: number;
        loops: number;
        localAmbient: number;
        localAmbientStarts: number;
        oneShots: number;
        pending: number;
        pool: number;
        sceneLevels: {
            eggs: number;
            automaticDialogue: number;
        };
        trialDucks: number;
        duckGain: number;
        trialDuckGain: number;
    };
    setLevel(bus: CityAudioBus, level: number): void;
    setEnabled(on: boolean): void;
    private init;
    unlock(): Promise<boolean>;
    getEggAudioOutput(): {
        context: AudioContext;
        destination: GainNode;
        voiceDestination: GainNode;
        voiceIsAudible: () => boolean;
        eggIsAudible: () => boolean;
        duck: (gain?: number, fadeSeconds?: number) => void;
        acquireDuck: (gain?: number) => () => void;
    } | null;
    getCinematicAudioOutput(): {
        context: AudioContext;
        destination: GainNode;
    } | null;
    getSoundscapePorts(): {
        context: AudioContext;
        music: GainNode;
        gameplay: GainNode;
        ui: GainNode;
        cinematics: GainNode;
        voice: GainNode;
        ambience: GainNode;
    } | null;
    setSoundscapeLevel(bus: 'ui' | 'cinematics', value: number): void;
    getTrialAudioHost(): TrialAudioHost;
    private acquireTrialDuck;
    duck(gain?: number, fadeSeconds?: number): void;
    private applyDuck;
    setCamera(u: number, v: number, zoom: number): void;
    private queueMix;
    private fetchClip;
    private noteFailure;
    private voiceEvent;
    private warmedStarters;
    private warmResident;
    /** Optional upcoming scheduled scene prep; never starts audio or resumes a context. */
    preloadResidentScene(key: string): Promise<boolean>;
    private newShell;
    private disconnect;
    private ambientAvailable;
    private resetAmbient;
    private canScheduleLocal;
    private armAmbient;
    private canSoundDistrict;
    private localMix;
    private startLocal;
    private setLocalEnvelope;
    private retireLocal;
    /** Called at an actual visual departure; not a station-bed loop or a pan-triggered horn. */
    trainDeparture(cycle: number, u?: number, v?: number): void;
    /** One soft harmonic detail for an explicitly triggered city show, never an ambient bell loop. */
    festiveBell(): void;
    private ambientShot;
    /** Sound events are submitted only by the visible world-layer renderer. */
    fireworkSound(cue: FireworkVisualCue): void;
    private fireworkAvailable;
    private fireworkMix;
    private endFirework;
    private updateFirework;
    private retireAccent;
    private updateAccent;
    private updateLoops;
    private endShot;
    private endScene;
    private voiceAvailable;
    /** Pin only the current scene's small group of decoded buffers; the city retains
     * its ordinary bounded LRU. These requests never consume the decorative pool. */
    prepareResidentSpeech(key: string, automatic?: boolean): Promise<void>;
    getResidentVoiceMotion(id: ResidentAudioCue['id']): PortraitVoiceMotion | null;
    /** Same observation as V6.1, with source identity for optional viseme lookup. */
    getResidentVoiceMotionV62(id: ResidentAudioCue['id']): (PortraitVoiceMotion & {
        file: string;
        duration: number;
    }) | null;
    playResidentSpeech(cue: ResidentAudioCue): ResidentVoicePlayback;
    residentAudio(cue: ResidentAudioCue, standalone?: boolean): void;
    private spatialShot;
    private play;
    dispose(): void;
}
export {};
