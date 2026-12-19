import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, TextureLoader } from 'three';
let hot;
/** Module-owned images: immutable optical masks, refcounted per scene rider.
 * Blended 4×4 atlas deliberately uses no mipmaps to prevent frame bleed. */
export function acquireEliteTextures() {
    if (!hot) {
        const base = '/art/cosmetics/v6/effects/';
        const fill = document.createElement('canvas');
        fill.width = fill.height = 1;
        const ctx = fill.getContext('2d');
        if (ctx) {
            ctx.fillStyle = '#808080';
            ctx.fillRect(0, 0, 1, 1);
        }
        const loader = new TextureLoader();
        const make = (key, name, mips) => {
            const tex = loader.load(base + key, (loaded) => {
                // A rider may have switched effects or unmounted before IO finished.
                if (!hot || hot[name] !== loaded) {
                    loaded.dispose();
                }
            }, undefined, () => { });
            tex.source.data = fill;
            tex.needsUpdate = true;
            tex.name = 'FootballRace.V63.Optics.' + name;
            tex.colorSpace = NoColorSpace;
            tex.magFilter = LinearFilter;
            tex.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter;
            tex.generateMipmaps = mips;
            return tex;
        };
        hot = { users: 0, fill, flip: make('optical-flipbook.png', 'flip', false), foil: make('forged-optics.webp', 'foil', true) };
    }
    const owned = hot;
    let released = false;
    owned.users++;
    return { flip: owned.flip, foil: owned.foil, release() {
            if (released)
                return;
            released = true;
            owned.users--;
            if (owned.users === 0 && hot === owned) {
                hot = undefined;
                owned.flip.dispose();
                owned.foil.dispose();
            }
        } };
}
