import { MeshStandardMaterial, type Object3D, type BufferGeometry } from 'three';
import type { ResidentId, ResidentRole } from '../../map-residents/catalog';
export declare function residentTailoring(m: MeshStandardMaterial, id: ResidentId): void;
export declare function installResidentTrim(scene: Object3D, id: ResidentId, owned: Set<MeshStandardMaterial>): {
    geometries: BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>[];
    items: {
        node: Object3D;
        name: string;
    }[];
};
export declare function ResidentSetTrim({ role }: {
    role: ResidentRole;
}): import("react").JSX.Element;
