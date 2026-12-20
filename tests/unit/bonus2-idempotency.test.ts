import { describe, expect, it } from 'vitest';
import { evaluatePerformance, B2_CALIBRATED_RULES_V1 } from '@/lib/bonus2/performance/index';
import { normalizeLineupPlayer } from '@/lib/bonus2/performance/normalize';
import type { CardRarity, PerformancePosition } from '@/lib/bonus2/performance/types';

// Simulates idempotent top-up logic (pure, no DB).
function applyEvaluation(existingAwarded: number, ev: ReturnType<typeof evaluatePerformance>) {
  const provisional = ev.calculatedReward?.provisionalPoints ?? 0;
  const delta = Math.max(0, provisional - existingAwarded);
  return { awarded: existingAwarded + delta, delta, topup: delta > 0 && existingAwarded > 0 };
}

describe('bonus2 idempotency/topup', () => {
  it('same input gives same evaluation hash-like payload', () => {
    const stats = { provider:'sstats',providerPlayerId:'1',providerMatchId:'m',teamId:null,teamName:null,positionRaw:'Goalkeeper',positionGroup:'GK' as PerformancePosition,played:true,minutesPlayed:90,rating:7.6,saves:7,goalsConceded:1,goals:0,assists:0,penaltiesSaved:0,tacklesWon:0,interceptions:0,clearances:1,keyPasses:0,dribblesWon:0,shotsOnTarget:0,passesTotal:30,accuratePassesPercent:80,source:{} };
    const a = evaluatePerformance({ stats, position:'GK', rarity:'legend', rules:B2_CALIBRATED_RULES_V1 });
    const b = evaluatePerformance({ stats, position:'GK', rarity:'legend', rules:B2_CALIBRATED_RULES_V1 });
    expect(a).toEqual(b);
  });

  it('provisional x1 then later proven x2 yields one topup delta only', () => {
    const base = { provider:'sstats',providerPlayerId:'1',providerMatchId:'m',teamId:null,teamName:null,positionRaw:'Midfielder',positionGroup:'MID' as PerformancePosition,played:true,minutesPlayed:90,goals:1,assists:1,rating:7.5,tacklesWon:2,interceptions:1,clearances:0,keyPasses:2,dribblesWon:0,shotsOnTarget:1,passesTotal:40,accuratePassesPercent:85,saves:0,goalsConceded:0,penaltiesSaved:0,source:{} };
    // First pass: keyPasses unknown => x1.5 may be blocked? but x2 criterion (goals+assists>=2 and rating>=7.5) is proven.
    // Use a case where x1 proven but x2 unknown first.
    const firstStats = { ...base, rating: 6.5, goals: 0, assists: 1, keyPasses: null, shotsOnTarget: null, dribblesWon: null };
    const first = evaluatePerformance({ stats: firstStats, position:'MID', rarity:'epic', rules:B2_CALIBRATED_RULES_V1 });
    expect(first.baseEligibleProven).toBe(true);
    expect(first.maxProvenLevel).toBe('x1');
    expect(first.calculatedReward?.provisionalPoints).toBe(40);

    let state = applyEvaluation(0, first);
    expect(state).toEqual({ awarded: 40, delta: 40, topup: false }); // initial award

    // Second pass after stats completed: now x1.5 proven
    const secondStats = { ...base, rating: 7.3, goals: 0, assists: 1, keyPasses: 1, shotsOnTarget: 0, dribblesWon: 0 };
    const second = evaluatePerformance({ stats: secondStats, position:'MID', rarity:'epic', rules:B2_CALIBRATED_RULES_V1 });
    expect(second.maxProvenLevel).toBe('x1_5');
    expect(second.calculatedReward?.provisionalPoints).toBe(60);

    state = applyEvaluation(state.awarded, second);
    expect(state).toEqual({ awarded: 60, delta: 20, topup: true });

    // Third pass same as second (re-run) => no delta
    const third = applyEvaluation(state.awarded, second);
    expect(third).toEqual({ awarded: 60, delta: 0, topup: false });
  });

  it('never produces negative delta (no automatic debit)', () => {
    const good = evaluatePerformance({ stats: { provider:'sstats',providerPlayerId:'1',providerMatchId:'m',teamId:null,teamName:null,positionRaw:'Forward',positionGroup:'FWD',played:true,minutesPlayed:90,rating:7.0,goals:2,assists:0,saves:0,goalsConceded:0,penaltiesSaved:0,tacklesWon:0,interceptions:0,clearances:0,keyPasses:0,dribblesWon:0,shotsOnTarget:3,passesTotal:20,accuratePassesPercent:75,source:{} }, position:'FWD', rarity:'legend', rules:B2_CALIBRATED_RULES_V1 });
    // if somehow already awarded more (manual), engine topup logic must not debit
    const state = applyEvaluation(120, good); // already 120, proven is 100
    expect(state.delta).toBe(0);
    expect(state.awarded).toBe(120);
  });
});
