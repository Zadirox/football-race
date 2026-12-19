export type UV = readonly [number, number];
export type ResidentId = 'malder' | 'klyk' | 'fazzy' | 'proxy' | 'serge';
export type Action = 'Idle' | 'Walk' | 'Sit' | 'SitDown' | 'Stand' | 'Strum' | 'StrumStanding' | 'Smoke' | 'Phone' | 'Eat' | 'Lift' | 'Skate' | 'Point' | 'Nod' | 'Gesture';
export type ResidentBeat = {
    at: number;
    actor: ResidentId;
    action: Action;
    text?: string;
    sound?: string;
    voice?: string;
    prop?: string;
    pauseAfter?: number;
    delivery?: 'speech' | 'caption' | 'reaction';
};
export type ResidentScene = {
    id: string;
    title: string;
    kind: 'individual' | 'shared' | 'event';
    cast: readonly ResidentId[];
    duration: number;
    beats: readonly ResidentBeat[];
    final?: string;
};
export type ResidentRole = {
    id: ResidentId;
    name: string;
    title: string;
    home: UV;
    trail: readonly UV[];
    scale: number;
    yaw: number;
    accent: string;
    idle: readonly Action[];
};
export declare const residents: readonly ResidentRole[];
export declare const roleById: Record<ResidentId, ResidentRole>;
export declare const scheduledShared: ResidentScene[];
export declare const scenes: readonly ResidentScene[];
export declare const sceneById: Record<string, ResidentScene | undefined>;
export declare const solos: Record<ResidentId, ResidentScene[]>;
export declare const shared: ResidentScene[];
export declare const ids: ResidentId[];
/** Five steps at the foot of the trophy terrace, separate from the route arc. */
export declare const meetingPoint: UV;
export declare const meetingSpots: Record<ResidentId, {
    at: UV;
    entry: UV;
    yaw: number;
}>;
