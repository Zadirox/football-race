import type { TrailArt62 } from '../../visual-v62/trails/types';
import type { TrailId } from '../../token-trails/types';
export type EliteTrailId = Extract<TrailId, '04' | '05' | '06'>;
export declare const isEliteTrail: (id: TrailId) => id is EliteTrailId;
export declare const eliteArt: Record<EliteTrailId, TrailArt62>;
