/** Audio presentation only. Timeline, cue identities, level sliders and speech gains are independent. */
export declare const CITY_ACCENTS: {
    readonly bellLow: "events/v69/bell-low.mp3";
    readonly bellHigh: "events/v69/bell-high.mp3";
    readonly train: "events/train.mp3";
};
export declare const CITY_COMFORT: {
    readonly trainGain: 0.18;
    readonly festiveGain: 0.21;
    readonly localSampleGain: 0.14;
    readonly localAccentGain: 0.085;
    readonly accentAttack: 0.095;
    readonly accentFilterFloor: 1000;
    readonly accentFilterRange: 1780;
    readonly effectGain: 0.74;
    readonly effectFilter: 5100;
    readonly musicGain: 0.86;
    readonly musicFilter: 7600;
    readonly rewardGain: 0.76;
};
export declare function eggComfort(url: string, preview?: boolean): {
    gain: number;
    hz: number;
    attack: number;
    tail: number;
    pan: number;
    voice: boolean;
};
