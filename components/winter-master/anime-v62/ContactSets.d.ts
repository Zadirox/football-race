import { type RefObject } from 'react';
import type { ResidentRole } from '../map-residents/catalog';
import type { ResidentWorldContacts } from './AnimeResident62';
export declare function ResidentSet62({ role, kind, personality }: {
    role: ResidentRole;
    kind: 'bench' | 'table';
    personality?: boolean;
}): import("react").JSX.Element;
export declare function Footprint62({ source, role }: {
    source: RefObject<ResidentWorldContacts | null>;
    role: ResidentRole;
}): import("react").JSX.Element;
