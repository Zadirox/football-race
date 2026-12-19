import { type V6TokenTrailProps } from '../../visual-v6/trails';
export declare const trailPalette62: {
    readonly '01': import("./types").TrailArt62;
    readonly '02': import("./types").TrailArt62;
    readonly '03': import("./types").TrailArt62;
    readonly '04': import("./types").TrailArt62;
    readonly '05': import("./types").TrailArt62;
    readonly '06': import("./types").TrailArt62;
};
/** Both histories track the same real path for instant comparison. Only the
 * selected branch submits a draw; a cold render does not reset the path. */
export declare function TokenTrail62({ id, target, radius, active, quality, intensity, resetKey, reducedMotion, paused, zoom, reborn, elite }: {
    reborn: boolean;
    elite?: boolean;
} & V6TokenTrailProps): null;
