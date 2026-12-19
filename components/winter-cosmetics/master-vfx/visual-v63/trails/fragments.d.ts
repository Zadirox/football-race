import { InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type Texture } from 'three';
import type { TrailQuality } from '../../token-trails/types';
import type { RouteHistory } from '../../visual-v6/trails/wake';
import type { EliteTrailId } from './art';
export declare function createEliteFragments(id: EliteTrailId, mask: Texture, foil: Texture): {
    mesh: Mesh<InstancedBufferGeometry, ShaderMaterial, import("three").Object3DEventMap>;
    reset: () => void;
    update(history: RouteHistory, now: number, ageWindow: number, radius: number, detail: number, quality: TrailQuality, reduced: boolean, intensity: number, stop: number, show: boolean, pawn: Vector3): void;
    dispose(): void;
};
