import type { Vector3 } from 'three';
import { TrailRibbon62 } from '../../visual-v62/trails/engine';
import type { TrailQuality } from '../../token-trails/types';
import { type EliteTrailId } from './art';
export declare function createElite63(id: EliteTrailId): {
    ribbon: TrailRibbon62;
    fragments: {
        mesh: import("three").Mesh<import("three").InstancedBufferGeometry, import("three").ShaderMaterial, import("three").Object3DEventMap>;
        reset: () => void;
        update(history: import("../../visual-v6/trails/wake").RouteHistory, now: number, ageWindow: number, radius: number, detail: number, quality: TrailQuality, reduced: boolean, intensity: number, stop: number, show: boolean, pawn: Vector3): void;
        dispose(): void;
    };
    update(p: Vector3, active: boolean, dt: number, radius: number, px: number, quality: TrailQuality, reduced: boolean, intensity: number, show: boolean): void;
    hide(): void;
    reset(): void;
    dispose(): void;
};
