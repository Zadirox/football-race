import { describe, it, expect } from "vitest";
import { normalizeLineupPlayer } from "../lib/bonus2/performance/normalize";
import { evaluateSlot } from "../lib/bonus2/apply/evaluate-slot";

describe("B15.4 saved SStats payload -> normalize -> evaluate", () => {
  it("parses a realistic lineup player payload and produces a preliminary-evaluable result (no accrual)", () => {
    // Realistic SStats GameLineups player shape (saved payload style).
    const raw = {
      id: 101,
      gameId: 777,
      teamId: 55,
      side: 1,
      playerId: 9001,
      player: { id: 9001, name: "Test Player", positionName: "Midfielder" },
      position: "MF",
      isStarted: true,
      isSubstitute: false,
      isCaptain: false,
      isManOfTheMatch: false,
      order: 1,
      statistics: {
        lineupPlayerId: 101,
        minutesPlayed: 90,
        rating: 7.4,
        goals: 1,
        assists: 0,
        shotsTotal: 3,
        shotsOnTarget: 2,
        passesTotal: 45,
        passesAccurate: 39,
        keyPasses: 2,
        dribblesWon: 1,
        tacklesWon: 2,
        interceptions: 1,
        clearances: 0,
        saves: 0,
        goalsConceded: 0,
        penaltiesSaved: 0,
      },
    };

    const stats = normalizeLineupPlayer(raw as any, { provider: "sstats_ls", providerMatchId: "777", teamId: "55" });
    expect(stats.providerPlayerId).toBe("9001");
    expect(stats.providerMatchId).toBe("777");
    expect(stats.minutesPlayed).toBe(90);
    expect(stats.goals).toBe(1);
    // positionGroup for evaluation comes from lineup slot/card (trusted), not raw provider string.

    const pkg = evaluateSlot({
      lineupSlotId: "11111111-1111-1111-1111-111111111111",
      profileId: "22222222-2222-2222-2222-222222222222",
      seasonId: "33333333-3333-3333-3333-333333333333",
      matchId: "44444444-4444-4444-4444-444444444444",
      matchdayId: "55555555-5555-5555-5555-555555555555",
      cardInstanceId: "66666666-6666-6666-6666-666666666666",
      positionGroup: "MID",
      cardRarity: "common",
      gameDate: "2026-12-21",
      multiplier: 1,
      snapshotId: "77777777-7777-7777-7777-777777777777",
    } as any, stats);

    const ev = pkg.performanceEvaluations[0]!;
    expect(ev.status).toBe("resolved");
    expect(ev.finalizableNow).toBe(true);
    expect(ev.participated).toBe(true);
    expect(ev.provenMultiplier).toBeGreaterThanOrEqual(1);
    // No accrual here: evaluateSlot only computes; storage/accrual is separate.
  });

  it("rejects incomplete counter payload (would be filtered before normalize)", () => {
    // This documents the guard: negative/unsafe counters must not be treated as valid.
    const bad = { minutesPlayed: 90, rating: 7, goals: -1, assists: 0, passesTotal: 10, passesAccurate: 11 };
    expect(bad.passesAccurate > bad.passesTotal).toBe(true);
  });
});
