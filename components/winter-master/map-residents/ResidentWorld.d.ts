import { type ResidentId } from './catalog';
import { type Bounds, type ResidentsRuntime } from './runtime';
import { type AnimeVoiceSample } from '../anime-v61/AnimeResident';
import { type ResidentProjectedBounds } from '../anime-v62/AnimeResident62';
type Props = {
    runtime: ResidentsRuntime;
    base: string;
    viewport: () => Bounds;
    creative?: (id: string) => boolean;
    anime?: (id: ResidentId) => boolean;
    animeVoice?: AnimeVoiceSample;
    modern?(id: ResidentId): boolean;
    props62?: boolean;
    personality?: boolean;
    onBounds?: (id: ResidentId, bounds: ResidentProjectedBounds | null) => void;
};
export declare function ResidentWorld({ runtime, base, viewport, creative, anime, animeVoice, modern, props62, personality, onBounds }: Props): import("react").JSX.Element;
export {};
