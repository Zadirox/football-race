import { type ActingClip, type ActingId, type ActingPose } from './acting';
export type ActorCue = {
    clip: ActingClip;
    envelope: ActingPose;
    phase: number;
};
export declare const ACTOR_PRIORITY: {
    readonly SharedScene: 6;
    readonly Interaction: 5;
    readonly Walking: 4;
    readonly Returning: 4;
    readonly Cooldown: 4;
    readonly Hover: 3;
    readonly AmbientAction: 2;
    readonly Idle: 1;
};
export declare class PersonalityDirector {
    enabled: boolean;
    private pace;
    private clock;
    private rng;
    private readonly dancers;
    constructor(seed?: number);
    private random;
    setSpeed(value: number): void;
    advance(delta: number): void;
    private defer;
    private set;
    private choose;
    focus(id: ActingId, on: boolean): void;
    update(id: ActingId, visible: boolean, priority: number, reduced: boolean): void;
    play(id: ActingId, clipId: string, priority: number, reduced: boolean): boolean;
    queue(id: ActingId, clipId: string, priority: number, reduced: boolean): boolean;
    rest(id: ActingId): void;
    current(id: ActingId): ActorCue | null;
    clear(id?: ActingId): void;
}
