'use client';

import { useEffect } from 'react';
import { recordMyNewYearVisitAction } from '@/lib/actions/new-year-2027';

/**
 * Registers an authorized visible game-screen visit for New Year 2027 campaign.
 * Mounted in (game) layout only (not QA/cron/prefetch). Server is source of truth.
 */
export function NewYearVisitTracker() {
  useEffect(() => {
    void recordMyNewYearVisitAction().catch(() => null);
  }, []);
  return null;
}
