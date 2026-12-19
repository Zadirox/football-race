import type { WinterTrialId } from '@/lib/game/winter-trials';

type InputTrace = {
  trial: WinterTrialId;
  attemptId?: string;
  phase?: string;
  kind: string;
  stage: 'intent' | 'local' | 'drop' | 'request' | 'response' | 'apply';
  reason?: string;
  seq?: number;
};

/** Off by default. Deliberately excludes answer values, IDs of options and all response payloads. */
export function traceDirectTrialInput(detail: InputTrace) {
  if (typeof document === 'undefined' || document.documentElement.dataset.frTrialTrace !== '1') return;
  window.dispatchEvent(new CustomEvent<InputTrace>('fr-trial-input', { detail }));
}
