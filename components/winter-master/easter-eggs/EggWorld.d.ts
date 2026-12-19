import { type RefObject } from 'react';
import type { EggDefinition, EggEnvironment } from './types';
type Board = {
    settings: {
        viewport: readonly [number, number, number, number];
        paused?: boolean;
    };
};
export declare function EggWorld({ defs, env, board, base, conceal }: {
    defs: EggDefinition[];
    env: RefObject<EggEnvironment>;
    board: Board;
    base: string;
    conceal?: boolean;
}): import("react").JSX.Element;
export {};
