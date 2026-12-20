import type { MatchVerificationResult } from './verify';

export type QuarantineRecord = {
  provider_match_id: string | null;
  status: 'quarantined' | 'manual_review' | 'resolved';
  reason: string;
  details: Record<string, unknown>;
  created_at: string;
};

export type ManualReviewItem = {
  id: string;
  kind: 'match_quarantine' | 'identity_ambiguous' | 'stats_pending' | 'stats_conflict' | 'correction_downward';
  severity: 'low' | 'medium' | 'high';
  provider_match_id: string | null;
  provider_player_id: string | null;
  internal_player_key: string | null;
  reason: string;
  payload: Record<string, unknown>;
  status: 'open' | 'resolved' | 'ignored';
  created_at: string;
};

export function quarantineFromVerification(v: MatchVerificationResult, providerMatchId: string | null = null): QuarantineRecord | null {
  if (v.ok && !v.requiresManualReview) return null;
  const firstIssue = v.issues[0];
  return {
    provider_match_id: providerMatchId,
    status: v.ok ? 'manual_review' : 'quarantined',
    reason: firstIssue?.code ?? 'manual_review_required',
    details: { issues: v.issues, ok: v.ok, requiresManualReview: v.requiresManualReview },
    created_at: new Date().toISOString(),
  };
}

export function makeManualReviewItem(input: Omit<ManualReviewItem, 'id' | 'created_at' | 'status'> & { id?: string; status?: ManualReviewItem['status']; created_at?: string }): ManualReviewItem {
  return {
    id: input.id ?? `mr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    created_at: input.created_at ?? new Date().toISOString(),
    status: input.status ?? 'open',
    ...input,
  };
}

export function shouldBlockAutoAccrual(v: MatchVerificationResult): boolean {
  // O-B2-003 conservative policy: mismatch => quarantine, no auto accrual.
  return !v.ok || v.requiresManualReview;
}
