import type { EggCue, EggDefinition, EggMedia } from './types';
import type { KlykConfig } from './klyk';
export declare const ULTRA_SPEECH_AT = 2.06;
export declare function winterFirstCue(id: string): EggCue | undefined;
/** Keep art and event clocks authoritative. All map audio is local, with sparse effects outside speech. */
export declare function winterSceneCues(def: EggDefinition, media: EggMedia, klyk?: KlykConfig): EggCue[] | undefined;
