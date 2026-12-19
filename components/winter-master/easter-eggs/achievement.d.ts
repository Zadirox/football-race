export declare const LEGACY_EGG_IDS: readonly ["grinch", "snowman", "gift", "fan", "passenger", "magic"];
export declare const EGG_IDS: readonly ["grinch", "snowman", "gift", "fan", "passenger", "magic", "chimneySanta", "manholeUltra"];
export type EggId = (typeof EGG_IDS)[number];
export type EggTier = 'bronze' | 'silver' | 'gold' | 'diamond';
export declare const EGG_TOTAL: 8;
export declare const EGG_TIERS: readonly [{
    readonly id: "bronze";
    readonly title: "Бронза";
    readonly count: 2;
}, {
    readonly id: "silver";
    readonly title: "Серебро";
    readonly count: 4;
}, {
    readonly id: "gold";
    readonly title: "Золото";
    readonly count: 6;
}, {
    readonly id: "diamond";
    readonly title: "Бриллиант";
    readonly count: 8;
}];
export declare const LEGACY_DEMO_EGG_PROGRESS_KEY = "footballrace:live-environment:egg-progress:v1";
export declare const DEMO_EGG_PROGRESS_KEY = "footballrace:live-environment:egg-progress:v2";
export declare const EGG_EVENT_NAMES: {
    readonly onEggDiscovered: "footballrace:egg-discovered";
    readonly onEggActivated: "footballrace:egg-activated";
    readonly onEggSceneCompleted: "footballrace:egg-scene-completed";
    readonly onEggVariantRevealed: "footballrace:egg-variant-revealed";
};
export type EggEvent = {
    eggId: EggId;
    activationId: string;
    at: number;
};
export type EggEventMap = {
    /** A first discovery can be below the first tier. A null tier is not an unlock. */
    onEggDiscovered: EggEvent & {
        discoveredIds: readonly EggId[];
        count: number;
        tier: EggTier | null;
    };
    onEggActivated: EggEvent;
    onEggSceneCompleted: EggEvent & {
        skipped?: true;
    };
    onEggVariantRevealed: EggEvent & {
        eggId: 'gift';
        variantId: string;
        variantIndex: number;
    };
};
export type EggTierUnlock = {
    activationId: string;
    tier: EggTier;
    count: number;
};
export type EggProgressOptions = {
    [K in keyof EggEventMap]?: (event: EggEventMap[K]) => void;
} & {
    initialDiscovered?: readonly string[];
    /** Omit for production. Local demo only; never used to grant server rewards. */
    persistKey?: string;
};
export declare function normalizeEggIds(values: unknown): EggId[];
export declare function isEggId(s: string): s is EggId;
export declare function getEggTier(n: number): {
    readonly id: "bronze";
    readonly title: "Бронза";
    readonly count: 2;
} | {
    readonly id: "silver";
    readonly title: "Серебро";
    readonly count: 4;
} | {
    readonly id: "gold";
    readonly title: "Золото";
    readonly count: 6;
} | {
    readonly id: "diamond";
    readonly title: "Бриллиант";
    readonly count: 8;
} | null;
export declare const EGG_PROGRESS_FORMAT = "footballrace-secret-hunter";
export type EggProgressData = {
    format: typeof EGG_PROGRESS_FORMAT;
    version: 2;
    discoveredIds: EggId[];
};
declare function fromPayload(payload: unknown): EggId[];
type ReadStore = Pick<Storage, 'getItem'>;
type WriteStore = Pick<Storage, 'setItem'>;
export declare function readEggProgress(storage: ReadStore, key: string): EggId[];
export declare function writeEggProgress(storage: WriteStore, key: string, ids: readonly EggId[]): void;
/** Only the stock demo namespace has a predecessor. Do not mix unrelated custom keys. */
export declare function legacyEggProgress(storage: ReadStore, key: string): EggId[];
/** Read and merge, never delete a V3.3 key. The caller treats this as a silent seed. */
export declare function migrateEggProgress(storage: ReadStore & WriteStore, key?: string): EggId[];
export declare function exportEggProgress(storage: ReadStore, key?: string): EggProgressData;
/** Accepts a V3.3 raw ID array/JSON or current portable object/JSON. Never fires events. */
export declare function importEggProgress(storage: ReadStore & WriteStore, payload: unknown, key?: string): EggId[];
export declare const decodeEggProgress: typeof fromPayload;
export declare function addEggDiscovery(ids: readonly EggId[], eggId: EggId): {
    ids: ("grinch" | "snowman" | "gift" | "fan" | "passenger" | "magic" | "chimneySanta" | "manholeUltra")[];
    added: boolean;
    diamond: boolean;
    unlocked: {
        readonly id: "bronze";
        readonly title: "Бронза";
        readonly count: 2;
    } | {
        readonly id: "silver";
        readonly title: "Серебро";
        readonly count: 4;
    } | {
        readonly id: "gold";
        readonly title: "Золото";
        readonly count: 6;
    } | {
        readonly id: "diamond";
        readonly title: "Бриллиант";
        readonly count: 8;
    } | null;
};
export declare function dispatchEggDemoEvent<K extends keyof EggEventMap>(name: K, detail: EggEventMap[K]): void;
export {};
