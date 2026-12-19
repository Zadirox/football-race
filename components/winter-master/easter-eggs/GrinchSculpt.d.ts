import { type RefObject } from 'react';
export declare function GrinchFaceSculpt({ weights }: {
    weights: RefObject<{
        grin: number;
        blink: number;
    }>;
}): import("react").JSX.Element;
export declare function GrinchWisp({ kind, cy, rx, rz }: {
    kind: 'cheek' | 'trim' | 'brow';
    cy?: number;
    rx?: number;
    rz?: number;
}): import("react").JSX.Element;
export declare function GrinchTailor({ hat }: {
    hat?: boolean;
}): import("react").JSX.Element;
