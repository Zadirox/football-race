/** Pure gate: use two confirmed samples from the same authoritative event clock.
 * First visit after midnight, stale observations and delayed reads never replay the show. */
export const MIDNIGHT_WINDOW_BEFORE_MS=5*60_000;
export const MIDNIGHT_WINDOW_AFTER_MS=60_000;
export const MIDNIGHT_SCENE_MS=11_200;
export function crossedMidnight(previous:number|null|undefined,current:number|null|undefined,midnight:number):boolean{
 return typeof previous==='number'&&Number.isFinite(previous)&&typeof current==='number'&&Number.isFinite(current)&&Number.isFinite(midnight)&&previous<midnight&&previous>=midnight-MIDNIGHT_WINDOW_BEFORE_MS&&current>=midnight&&current<=midnight+MIDNIGHT_WINDOW_AFTER_MS;
}

/** The native map's existing read-only endpoint does not expose a timestamp.
 * Its confirmed waiting-stage delay targets midnight (+100 ms, min 500 ms).
 * We never convert that value into an invented server clock. A short bounded
 * monotonic interval plus a confirmed stage crossing is enough for decorative VFX. */
export type MidnightMapSample={stage:string;nextCheckMs:number;observedAt:number};
export function confirmedWaitingCrossing(previous:MidnightMapSample|null,current:MidnightMapSample):boolean{
 if(!previous||previous.stage!=='waiting'||!['midnight','one-opened','received'].includes(current.stage))return false;
 const elapsed=current.observedAt-previous.observedAt;
 return Number.isFinite(previous.nextCheckMs)&&previous.nextCheckMs>=500&&previous.nextCheckMs<=MIDNIGHT_WINDOW_BEFORE_MS+100&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=previous.nextCheckMs+MIDNIGHT_WINDOW_AFTER_MS;
}
