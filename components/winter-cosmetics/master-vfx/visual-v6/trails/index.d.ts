import { type RefObject } from 'react';
import { Vector3, type Object3D, type Camera } from 'three';
import type { TrailId, TrailQuality } from '../../token-trails/types';
export interface V6TokenTrailProps {
    id: TrailId;
    target: RefObject<Object3D | null>;
    radius: number;
    active: boolean;
    quality: TrailQuality;
    intensity: number;
    resetKey?: string | number;
    reducedMotion: boolean;
    paused: boolean;
    zoom: number;
}
export { TRAIL_ART } from './art';
export declare function v6PixelsPerWorld(camera: Camera, size: number, viewPosition: Vector3, fallback: number): number;
/** Local waterline, no added WebGL contexts, textures, post-effects, or hit targets. */
export declare function V6TokenTrail({ id, target, radius, active, quality, intensity, resetKey, reducedMotion, paused, zoom }: V6TokenTrailProps): null;
