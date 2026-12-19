import { type ActingId } from '../anime-v63/acting';
import type { ActorCue } from '../anime-v63/Director';
export type ProbeDirection = -1 | 1;
export type AnimationFrame64 = {
    actor: ActingId;
    clip: string | null;
    cue: ActorCue | null;
    phase: number;
    direction: ProbeDirection;
    serial: number;
};
export declare const animationCatalog64: () => {
    id: string;
    resident: ActingId;
    label: string;
    duration: number;
    tier: import("../anime-v63/acting").ActingTier;
}[];
export declare function animationFrame64(actor: ActingId, clip: string | null, value: number, direction: ProbeDirection): boolean;
export declare function animationClear64(): void;
export declare function animationProbe64(actor: ActingId): AnimationFrame64 | null;
export declare const animationSnapshot64: () => {
    actor: ActingId;
    resident: ActingId;
    clip: string | null;
    phase: number;
    direction: ProbeDirection;
    serial: number;
} | null;
