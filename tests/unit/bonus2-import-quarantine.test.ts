import { describe, expect, it } from 'vitest';
import { importConfirmedMappings, importManualReviewDecisions } from '@/lib/bonus2/performance/import_mappings';
import { quarantineFromVerification, shouldBlockAutoAccrual } from '@/lib/bonus2/performance/quarantine';

describe('bonus2 import mappings', () => {
  it('imports only confirmed/auto_confirmed mappings', () => {
    const rows = importConfirmedMappings([
      { internalKey: 'club:a:b', kind: 'club', playerName: 'B', teamKey: 'a', teamName: 'A', roleGroup: 'FWD', finalStatus: 'auto_confirmed', ls: { selected: { id: 10, name: 'B LS' }, method: 'roster', confidence: 99 } },
      { internalKey: 'club:a:c', kind: 'club', finalStatus: 'ambiguous', ls: { selected: { id: 11 } } },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.provider_player_id).toBe('10');
    expect(rows[0]!.status).toBe('auto_confirmed');
  });

  it('imports manual confirm decisions from HTML tool export', () => {
    const pack = new Map([['club:a:b', { kind: 'club', playerName: 'B', teamKey: 'a', teamName: 'A', roleGroup: 'MID', canonicalPlayerKey: 'canon:1' }]]);
    const rows = importManualReviewDecisions([{ internal_player_key: 'club:a:b', provider_player_id: '55', decision: 'confirm' }], pack);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.provider_player_id).toBe('55');
    expect(rows[0]!.match_method).toBe('manual_html_review');
  });
});

describe('bonus2 quarantine O-B2-003', () => {
  it('blocks auto accrual on mismatch and creates quarantine', () => {
    const v = { ok: false, requiresManualReview: true, issues: [{ code: 'team_mismatch', severity: 'error', message: 'mismatch' }] } as any;
    expect(shouldBlockAutoAccrual(v)).toBe(true);
    expect(quarantineFromVerification(v, '9')?.status).toBe('quarantined');
  });
});

