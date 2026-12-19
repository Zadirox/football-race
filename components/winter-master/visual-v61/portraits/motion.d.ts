export type PortraitVoiceMotion = {
    level: number;
    round: number;
    position: number;
};
export type PortraitEmotion = 'calm' | 'laugh' | 'irritated' | 'ironic' | 'surprised';
/** Sample the decoded PCM already owned by the active native voice. Read-only,
 * no playback graph/route/timer dependency; the caller provides context time. */
export declare function samplePortraitVoice(data: Float32Array, sampleRate: number, position: number): PortraitVoiceMotion | null;
export declare function readPortraitEmotion(text: string): PortraitEmotion;
