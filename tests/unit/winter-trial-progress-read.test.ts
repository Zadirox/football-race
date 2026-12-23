import { describe, expect, it, vi } from 'vitest';
import { readWinterTrialProgress } from '@/lib/repo/winter-trial-progress-read';

function makeTx(rows: { wins?: any[]; aura?: any[]; santa?: any[] }) {
  const fn: any = (strings: TemplateStringsArray) => {
    const q = strings.join(' ');
    if (q.includes('from winter_trial_wins')) return Promise.resolve(rows.wins ?? []);
    if (q.includes('from achievement_grants')) {
      if (rows.aura && (rows.aura as any).__throw) return Promise.reject(new Error('no table'));
      return Promise.resolve(rows.aura ?? []);
    }
    if (q.includes('new_year_campaign_foundations')) {
      if (rows.santa && (rows.santa as any).__throw) return Promise.reject(new Error('no table'));
      return Promise.resolve(rows.santa ?? []);
    }
    return Promise.resolve([]);
  };
  return fn;
}

describe('readWinterTrialProgress', () => {
  it('returns all 8 trials with individual status and dates from server wins', async () => {
    const tx = makeTx({
      wins: [
        { trial_id: 'snowman', won_at: new Date('2026-12-20T10:00:00Z') },
        { trial_id: 'grinch', won_at: new Date('2026-12-19T10:00:00Z') },
      ],
      aura: [],
      santa: [],
    });
    const res = await readWinterTrialProgress(tx as any, 'p1');
    expect(res.totalCount).toBe(8);
    expect(res.completedCount).toBe(2);
    expect(res.allCompleted).toBe(false);
    expect(res.trials).toHaveLength(8);
    const snowman = res.trials.find((t) => t.trialId === 'snowman')!;
    expect(snowman.completed).toBe(true);
    expect(snowman.completedAt).toBe('2026-12-20T10:00:00.000Z');
    expect(snowman.name).toBeTruthy();
    const magic = res.trials.find((t) => t.trialId === 'magic')!;
    expect(magic.completed).toBe(false);
    expect(magic.completedAt).toBeNull();
    expect(res.finalReward.aura.earned).toBe(false);
    expect(res.finalReward.santaGift.status).toBe('not_earned');
  });

  it('marks 8/8 as completed and exposes aura/santa statuses', async () => {
    const ids = ['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
    const tx = makeTx({
      wins: ids.map((id, i) => ({ trial_id: id, won_at: new Date(`2026-12-${10 + i}T10:00:00Z`) })),
      aura: [{ granted_at: new Date('2026-12-25T10:00:00Z') }],
      santa: [{ earned_at: new Date('2026-12-25T10:00:00Z'), chest_status: 'available' }],
    });
    const res = await readWinterTrialProgress(tx as any, 'p1');
    expect(res.completedCount).toBe(8);
    expect(res.allCompleted).toBe(true);
    expect(res.trials.every((t) => t.completed)).toBe(true);
    expect(res.finalReward.aura.earned).toBe(true);
    expect(res.finalReward.aura.name).toBe('Похититель Рождества');
    expect(res.finalReward.santaGift.earned).toBe(true);
    expect(res.finalReward.santaGift.status).toBe('available');
  });

  it('treats 8/8 without foundation row as pending santa (recovery signal)', async () => {
    const ids = ['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
    const tx = makeTx({
      wins: ids.map((id) => ({ trial_id: id, won_at: new Date('2026-12-20T10:00:00Z') })),
      aura: [],
      santa: [],
    });
    const res = await readWinterTrialProgress(tx as any, 'p1');
    expect(res.completedCount).toBe(8);
    expect(res.finalReward.santaGift.status).toBe('pending');
  });
});
