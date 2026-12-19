/** Browser and test drivers each implement this interface. Seconds unless noted. */
import type { ResidentId } from './catalog';
export type VoiceOutcome = 'natural' | 'cancelled' | 'timeout' | 'error';
export type ResidentVoiceCue = {
    id: ResidentId;
    scene: string;
    phase: 'start' | 'beat' | 'end';
    beat?: number;
    text?: string;
    sound?: string;
    automatic?: boolean;
    u: number;
    v: number;
    reason?: 'natural' | 'cancelled';
};
export type ResidentVoicePlayback = {
    duration: number;
    finished?: Promise<VoiceOutcome>;
};
export type ResidentSpeechDriver = {
    now?: () => number;
    prepare(scene: string, automatic: boolean): Promise<void>;
    expected(cue: ResidentVoiceCue): number;
    play(cue: ResidentVoiceCue): ResidentVoicePlayback;
};
export type ResidentVoiceEvent = {
    kind: 'prepare' | 'start' | 'ended' | 'cancel' | 'fallback' | 'error' | 'scene-end';
    scene: string;
    beat?: number;
    file?: string;
    durationMs?: number;
    atMs: number;
    reason?: string;
};
