type VoiceTake = {
    readonly seconds: number;
    readonly file: string;
    readonly caption: string;
};
export declare const residentVoiceV66: (scene: string, beat: number) => VoiceTake | undefined;
export {};
