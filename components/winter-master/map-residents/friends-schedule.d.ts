/** Shared UTC slots: no queued events and nothing persisted on a device. */
export declare const DEFAULT_MEETING_PERIOD_MS: number;
/** Exact random-access selection. Catalogs of >=11 have independently shuffled bags.
 * The final five items of each raw bag are immutable; the next bag reorders its
 * first n−5 entries to respect that known tail. For 6–10 IDs, six disjoint lanes
 * allow the same invariant without any unbounded backward replay. */
export declare function meetingAtSlot<Id extends string>(ids: readonly Id[], slot: number, seed?: string): Id | null;
export declare function createShuffleBag<Id extends string>(ids: readonly Id[], rng?: () => number): {
    next(): Id | null;
    reset(): void;
};
export type MeetingEligibility = {
    enabled: boolean;
    visible: boolean;
    busy: boolean;
};
type ScheduleOptions<Id extends string> = {
    ids: readonly Id[];
    periodMs?: number;
    now?: () => number;
    seed?: string;
    graceMs?: number;
};
export declare function createMeetingSchedule<Id extends string>(options: ScheduleOptions<Id>): {
    tick(at: number, state: MeetingEligibility): Id | null;
    countdown(at?: number): number;
    skipTo: (at?: number) => void;
};
export {};
