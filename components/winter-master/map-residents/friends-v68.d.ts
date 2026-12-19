import type { ResidentScene } from './catalog';
type Take = {
    seconds: number;
    file: string;
};
export declare const voiceTakeV68: (id: string) => Take | undefined;
export declare const friendsV68Shared: readonly ResidentScene[];
export {};
