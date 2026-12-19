import type { RefObject } from 'react';
import type { KlykConfig, KlykTimes } from './klyk';
export type EggAnimation = 'grinch' | 'snowman' | 'gift' | 'fan' | 'passenger' | 'magic' | 'chimneySanta' | 'manholeUltra';
export type EggPhase = 'idle' | 'hover' | 'active';
export type EggVisualState = {
    phase: EggPhase;
    elapsed: number;
    time: number;
    reduced: boolean;
    aimX: number;
    aimZ: number;
    frozen?: boolean;
    concealed?: boolean;
    giftVariant?: number;
    klykTimes?: KlykTimes;
};
export type EggVisualProps = {
    state: RefObject<EggVisualState>;
    url?: string;
};
export type EggCue = {
    file: string;
    at: number;
    gain: number;
    pan: number;
    length?: number;
};
export type EggMedia = {
    variantId?: string;
    text?: string;
    photo?: string;
    sound?: string;
    cues?: EggCue[];
};
export type EggDefinition = {
    id: string;
    name: string;
    u: number;
    v: number;
    size: number;
    hit: number;
    animation: EggAnimation;
    enabled: boolean;
    model?: string;
    sprite?: string;
    spriteColumns?: number;
    spriteRows?: number;
    spriteFPS?: number;
    photo?: string;
    sound?: string;
    cues?: EggCue[];
    hoverCues?: EggCue[];
    text?: string;
    team?: string;
    chant?: string;
    volume: number;
    duration: number;
    cooldown: number;
    condition: 'always' | 'motionless' | 'found-other';
    media?: EggMedia[];
};
export type EggActivation = {
    definition: EggDefinition;
    started: number;
    stamp: number;
    media: EggMedia;
    variant?: number;
    endedAt: number;
    klyk?: KlykConfig;
};
export type EggEnvironment = {
    active: EggActivation | null;
    aim: {
        u: number;
        v: number;
    } | null;
    hoveredId: string | null;
    enabled: boolean;
    reduced: boolean;
    scare: boolean;
    visuals?: boolean;
};
export declare const EGG_KINDS: readonly EggAnimation[];
