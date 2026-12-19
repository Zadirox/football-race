import type { ResidentVoiceCue } from '../map-residents/voice-contract';
export type ResidentAudioCue = ResidentVoiceCue;
export type ResidentTrack = {
    file: string;
    bus: 'music' | 'sfx' | 'voice';
    at?: number;
    gain?: number;
};
export declare function residentTracks(cue: ResidentAudioCue): ResidentTrack[];
export declare function residentPreload(scene: string): string[];
export declare function residentVoiceDuration(cue: ResidentAudioCue): number;
export declare function residentVoicePlan(scene: string): {
    scriptSeconds: number;
    tracks: {
        file: string;
        seconds: number;
    }[];
};
