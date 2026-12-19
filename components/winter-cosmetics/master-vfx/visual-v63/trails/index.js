import { TrailRibbon62 } from '../../visual-v62/trails/engine';
import { eliteArt } from './art';
import { createEliteFragments } from './fragments';
import { acquireEliteTextures } from './textures';
export function createElite63(id) {
    const textures = acquireEliteTextures();
    const ribbon = new TrailRibbon62(id, eliteArt[id], textures);
    ribbon.mesh.name = 'FootballRace.V63.Trail.' + id + '.Ribbon';
    const fragments = createEliteFragments(id, textures.flip, textures.foil);
    return {
        // Both layers use the exact same measured route history. Turning, moving
        // backward or skipping a short frame cannot spawn off-route emitters.
        ribbon, fragments,
        update(p, active, dt, radius, px, quality, reduced, intensity, show) {
            ribbon.update(p, active, dt, radius, px, quality, reduced, intensity, show);
            const detail = Math.max(0, Math.min(1, (px * radius - 4.5) / 18.5));
            fragments.update(ribbon.history, ribbon.sampleTime, eliteArt[id].age * (reduced ? .81 : 1), radius, detail, quality, reduced, intensity, ribbon.stopProgress, show && ribbon.mesh.visible, p);
        },
        hide() { ribbon.mesh.visible = false; fragments.reset(); },
        reset() { ribbon.reset(); fragments.reset(); },
        dispose() { ribbon.dispose(); fragments.dispose(); textures.release(); },
    };
}
