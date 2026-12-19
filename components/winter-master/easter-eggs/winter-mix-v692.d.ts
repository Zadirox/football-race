import type { EggCue, EggDefinition, EggMedia } from './types';
import type { KlykConfig } from './klyk';
export declare function winterFirstCue(id: string): EggCue | undefined;
/** Native winter recordings replace unprotected effects, not visual/timing authority.
 * No crowd chant or parody dub is allowed to contradict a subtitle. */
export declare function winterSceneCues(def: EggDefinition, media: EggMedia, klyk?: KlykConfig): EggCue[] | undefined;
