import { Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Material } from 'three';
import type { ReactNode, Ref } from 'react';
export type V3 = [number, number, number];
export declare function useWardrobe(colors: Record<string, string>): {
    [k: string]: ShaderMaterial;
};
export declare function Bead({ p, s, m, rotate, children }: {
    p?: V3;
    s: V3;
    m: Material;
    rotate?: V3;
    children?: ReactNode;
}): import("react").JSX.Element;
export declare function Box({ p, s, m, r }: {
    p?: V3;
    s: V3;
    m: Material;
    r?: V3;
}): import("react").JSX.Element;
export declare function Rod({ rod, m, r0, r1 }: {
    rod: Ref<Mesh>;
    m: Material;
    r0: number;
    r1: number;
}): import("react").JSX.Element;
export declare function SoftShadow({ s, o, p }: {
    s?: [number, number];
    o?: number;
    p?: V3;
}): import("react").JSX.Element;
export declare function Zip({ x, h, d, m }: {
    x?: number;
    h: number;
    d: number;
    m: Material;
}): import("react").JSX.Element;
/** Unit Y-sleeve geometry becomes a tapered articulated segment between joints. */
export declare function poseRod(mesh: Mesh | null, from: Vector3, to: Vector3): void;
/** Cubic ease with flat ends (bounded, useful for easing normalized phase positions). */
export declare function settle(v: number): number;
export declare function CameoBatch({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
