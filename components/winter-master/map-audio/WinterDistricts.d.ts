/** Winter Soundscape district cues: finite, lazy, and deliberately quiet. */
export type WinterDistrict = 'station' | 'stadium' | 'rink' | 'market' | 'plaza' | 'river';
type DistrictProfile = {
    files: readonly string[];
    pause: readonly [number, number];
    entry: readonly [number, number];
    gain: number;
};
export declare const WINTER_DISTRICTS: Record<WinterDistrict, DistrictProfile>;
export declare function districtDelay(id: WinterDistrict, fraction: number, first?: boolean): number;
export declare const WINTER_ACCENTS: {
    readonly station: {
        readonly file: "events/soundscape/station-depart.mp3";
        readonly gapMs: 78000;
        readonly gain: 0.21;
    };
    readonly plaza: {
        readonly file: "events/soundscape/plaza-winter.mp3";
        readonly gapMs: 88000;
        readonly gain: 0.19;
    };
};
/** A DC-free musical event is not retried on camera movement or on tab restore. */
export declare const CITY_DETAIL_MIN_GAP = 20000;
export {};
