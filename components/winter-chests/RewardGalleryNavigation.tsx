'use client';
import { createContext } from 'react';

/** A single reward journey stays mounted when the surrounding Collection tabs change. */
export const RewardGalleryNavigation = createContext<{
 section: 'ready' | 'history' | 'all';
 reportReady?: (count: number) => void;
}>({section:'all'});
