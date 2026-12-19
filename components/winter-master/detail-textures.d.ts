export declare const HD = "/art/map/environment/chapter-02/hd/";
/** The effect shaders borrow only local crops; the DOM pyramid owns all terrain tiles. */
export declare function useDetailMaps(): Partial<Record<"station" | "park" | "market", import("three").Texture<unknown, import("three").TextureEventMap>>> | undefined;
