export const LEGACY_EGG_IDS = ['grinch', 'snowman', 'gift', 'fan', 'passenger', 'magic'];
export const EGG_IDS = [...LEGACY_EGG_IDS, 'chimneySanta', 'manholeUltra'];
export const EGG_TOTAL = EGG_IDS.length;
export const EGG_TIERS = [
    { id: 'bronze', title: 'Бронза', count: 2 }, { id: 'silver', title: 'Серебро', count: 4 }, { id: 'gold', title: 'Золото', count: 6 }, { id: 'diamond', title: 'Бриллиант', count: 8 },
];
export const LEGACY_DEMO_EGG_PROGRESS_KEY = 'footballrace:live-environment:egg-progress:v1';
export const DEMO_EGG_PROGRESS_KEY = 'footballrace:live-environment:egg-progress:v2';
export const EGG_EVENT_NAMES = {
    onEggDiscovered: 'footballrace:egg-discovered', onEggActivated: 'footballrace:egg-activated',
    onEggSceneCompleted: 'footballrace:egg-scene-completed', onEggVariantRevealed: 'footballrace:egg-variant-revealed',
};
export function normalizeEggIds(values) {
    if (!Array.isArray(values))
        return [];
    const candidates = new Set(values);
    return EGG_IDS.filter(id => candidates.has(id));
}
export function isEggId(s) { return EGG_IDS.some(id => id === s); }
export function getEggTier(n) {
    for (let i = EGG_TIERS.length - 1; i >= 0; i--)
        if (n >= EGG_TIERS[i].count)
            return EGG_TIERS[i];
    return null;
}
export const EGG_PROGRESS_FORMAT = 'footballrace-secret-hunter';
function fromPayload(payload) {
    if (typeof payload === 'string') {
        if (payload.length > 1024)
            return [];
        try {
            return fromPayload(JSON.parse(payload));
        }
        catch {
            return [];
        }
    }
    if (Array.isArray(payload))
        return normalizeEggIds(payload);
    if (!payload || typeof payload !== 'object')
        return [];
    const p = payload;
    return p.format === EGG_PROGRESS_FORMAT && p.version === 2 ? normalizeEggIds(p.discoveredIds) : [];
}
export function readEggProgress(storage, key) {
    try {
        return fromPayload(storage.getItem(key));
    }
    catch {
        return [];
    }
}
export function writeEggProgress(storage, key, ids) {
    try {
        storage.setItem(key, JSON.stringify(normalizeEggIds(ids)));
    }
    catch { /* Current-session progress still works. */ }
}
/** Only the stock demo namespace has a predecessor. Do not mix unrelated custom keys. */
export function legacyEggProgress(storage, key) {
    return key === DEMO_EGG_PROGRESS_KEY ? readEggProgress(storage, LEGACY_DEMO_EGG_PROGRESS_KEY).filter(id => LEGACY_EGG_IDS.includes(id)) : [];
}
/** Read and merge, never delete a V3.3 key. The caller treats this as a silent seed. */
export function migrateEggProgress(storage, key = DEMO_EGG_PROGRESS_KEY) {
    const current = readEggProgress(storage, key), merged = normalizeEggIds([...current, ...legacyEggProgress(storage, key)]);
    if (merged.length !== current.length)
        writeEggProgress(storage, key, merged);
    return merged;
}
export function exportEggProgress(storage, key = DEMO_EGG_PROGRESS_KEY) {
    return { format: EGG_PROGRESS_FORMAT, version: 2, discoveredIds: normalizeEggIds([...readEggProgress(storage, key), ...legacyEggProgress(storage, key)]) };
}
/** Accepts a V3.3 raw ID array/JSON or current portable object/JSON. Never fires events. */
export function importEggProgress(storage, payload, key = DEMO_EGG_PROGRESS_KEY) {
    const cur = migrateEggProgress(storage, key), next = normalizeEggIds([...cur, ...fromPayload(payload)]);
    if (next.length !== cur.length)
        writeEggProgress(storage, key, next);
    return next;
}
export const decodeEggProgress = fromPayload;
export function addEggDiscovery(ids, eggId) {
    const previous = normalizeEggIds(ids);
    if (!isEggId(eggId) || previous.includes(eggId))
        return { ids: previous, added: false, diamond: false, unlocked: null };
    const next = normalizeEggIds([...previous, eggId]);
    const tier = getEggTier(next.length), unlocked = tier?.count === next.length ? tier : null;
    return { ids: next, added: true, diamond: unlocked?.id === 'diamond', unlocked };
}
export function dispatchEggDemoEvent(name, detail) {
    window.dispatchEvent(new CustomEvent(EGG_EVENT_NAMES[name], { detail }));
}
