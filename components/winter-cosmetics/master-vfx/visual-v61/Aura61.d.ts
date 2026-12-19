import { type RefObject } from 'react';
import { type Object3D } from 'three';
export declare const AURA61: readonly ["01", "02", "03", "04", "05", "06"];
export type Id61 = (typeof AURA61)[number];
type Props = {
    id: Id61;
    target: RefObject<Object3D | null>;
    radius: number;
    zoom: number;
    moving: boolean;
    paused: boolean;
    reduced: boolean;
    quality: 'low' | 'medium' | 'high';
    onReady: (id: Id61 | null) => void;
};
export declare function Aura61({ id, target, radius, zoom, moving, paused, reduced, quality, onReady }: Props): null;
export {};
