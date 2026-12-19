import { type Texture } from 'three';
/** Module-owned images: immutable optical masks, refcounted per scene rider.
 * Blended 4×4 atlas deliberately uses no mipmaps to prevent frame bleed. */
export declare function acquireEliteTextures(): {
    flip: Texture<unknown, import("three").TextureEventMap>;
    foil: Texture<unknown, import("three").TextureEventMap>;
    release(): void;
};
