import { PersonalityDirector } from '../anime-v63/Director';
import { type Action, type ResidentId, type ResidentScene } from './catalog';
export type ResidentState = 'Idle' | 'Walking' | 'AmbientAction' | 'Hover' | 'Interaction' | 'SharedScene' | 'Returning' | 'Cooldown';
import type { ResidentSpeechDriver, ResidentVoiceCue } from './voice-contract';
export type ResidentAudioCue = ResidentVoiceCue;
export type ResidentOptions = {
    onCue?: (e: ResidentAudioCue) => void | Promise<void>;
    speech?: ResidentSpeechDriver;
    locked?: () => boolean;
    seed?: number;
};
export type Bounds = readonly [number, number, number, number];
type MutableExhibit = {
    u: number;
    v: number;
    yaw: number;
    walk: boolean;
    state: ResidentState;
    action: Action;
    progress: number;
    direction: 1 | -1;
    next: number;
    until: number;
    focus: boolean;
    variant: number;
    entry: number;
    visibility: number;
    afterStand: boolean;
};
type Caption = {
    id: ResidentId;
    title: string;
    text: string;
    kind: ResidentScene['kind'];
    serial: number;
    automatic?: boolean;
};
export type ResidentSnapshot = {
    serial: number;
    active: string | null;
    caption: Caption | null;
    enabled: boolean;
    phase: 'running' | 'idle';
};
export declare const isResident: (id: string) => id is ResidentId;
export declare class ResidentsRuntime {
    readonly personality: PersonalityDirector;
    enabled: boolean;
    reduced: boolean;
    paused: boolean;
    frequency: number;
    time: number;
    view: Bounds | undefined;
    options: ResidentOptions;
    readonly actors: Record<ResidentId, MutableExhibit>;
    private version;
    private listeners;
    private placements;
    private readonly ambientRoute;
    pathFlavor: (id: ResidentId) => "walk" | "glide" | "turn" | undefined;
    private justRestored;
    private active;
    private frame;
    private noise;
    private soloBags;
    private soloCount;
    private rareUsed;
    private visit;
    constructor(options?: ResidentOptions);
    private random;
    getSnapshot: () => ResidentSnapshot;
    subscribe: (f: () => void) => () => void;
    subscribePositions: (f: () => void) => () => void;
    syncPositions: () => void;
    private report;
    private beyond;
    private canMoveMeeting;
    visiting: () => boolean;
    inScene: () => boolean;
    setFrequency: (v: number) => void;
    hover: (id: ResidentId, on: boolean) => void;
    playPersonality: (id: ResidentId, clip: string) => boolean;
    private cueData;
    private cue;
    private setCaption;
    sceneProp: () => {
        id: ResidentId;
        kind: string;
        until: number;
    } | null;
    play: (id: string, options?: {
        force?: boolean;
        automatic?: boolean;
    }) => boolean;
    stop: (reason?: ResidentAudioCue["reason"]) => void;
    skip: () => void;
    assetUnavailable: (id: ResidentId) => void;
    /** A hidden tab/unmounted Canvas has no visible transition to preserve. */
    reset: (_reason?: "hidden" | "unmount" | "disabled" | "error") => void;
    private restore;
    private updateMeeting;
    private path;
    /** Speech completion is the clock for dialogue, not the predicted scene duration. */
    private tickDirected;
    tick(dt: number): void;
}
export declare const createResidents: (opts?: ResidentOptions) => ResidentsRuntime;
export type ResidentActor = ResidentsRuntime['actors'][ResidentId];
export {};
