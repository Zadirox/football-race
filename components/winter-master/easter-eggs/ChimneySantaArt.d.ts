import { type RefObject } from 'react';
import { DataTexture, Group, LatheGeometry, MeshStandardMaterial, SphereGeometry, TubeGeometry } from 'three';
export declare function useSantaSculpt(): {
    cloth: DataTexture;
    red: MeshStandardMaterial;
    bright: MeshStandardMaterial;
    shade: MeshStandardMaterial;
    fur: MeshStandardMaterial;
    cream: MeshStandardMaterial;
    black: MeshStandardMaterial;
    sole: MeshStandardMaterial;
    gold: MeshStandardMaterial;
    mouth: MeshStandardMaterial;
    tongue: MeshStandardMaterial;
    white: MeshStandardMaterial;
    iris: MeshStandardMaterial;
    eye: MeshStandardMaterial;
    hide: MeshStandardMaterial;
    rope: MeshStandardMaterial;
    skin: MeshStandardMaterial;
    grain: MeshStandardMaterial;
    faceGeo: SphereGeometry;
    furGeo: SphereGeometry;
    beard: SphereGeometry;
    poof: SphereGeometry;
    coat: LatheGeometry;
    sackGeo: LatheGeometry;
    furCuff: LatheGeometry;
    centerSeam: TubeGeometry;
    leftStache: TubeGeometry;
    rightStache: TubeGeometry;
    hatTip: TubeGeometry;
    hatStitch: TubeGeometry;
};
export type SantaSculpt = ReturnType<typeof useSantaSculpt>;
export type SantaRig = {
    body: RefObject<Group | null>;
    head: RefObject<Group | null>;
    left: RefObject<Group | null>;
    right: RefObject<Group | null>;
    legL: RefObject<Group | null>;
    legR: RefObject<Group | null>;
    jaw: RefObject<Group | null>;
    eyes: RefObject<Group | null>;
};
export declare function SantaHat({ a }: {
    a: SantaSculpt;
}): import("react").JSX.Element;
export declare function SantaSack({ a }: {
    a: SantaSculpt;
}): import("react").JSX.Element;
export declare function SantaSculpted({ a, r }: {
    a: SantaSculpt;
    r: SantaRig;
}): import("react").JSX.Element;
