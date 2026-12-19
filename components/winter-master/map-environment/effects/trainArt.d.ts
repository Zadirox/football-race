import { Group, Texture } from 'three';
/** Intentional local shunt: no extrapolation onto platforms, buildings, or game route. */
export declare function trainOffset(time: number): number;
export declare function paintTrain(group: Group, map: Texture, hd?: Texture): {
    update(x: number, t: number, v6?: boolean): void;
    dispose(): void;
};
