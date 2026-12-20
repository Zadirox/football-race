import { computePointsMultiplier, computeTop3PointsAnchor, type ActiveParticipant, type PointsAnchor, type PointsMultiplierResult } from './points';
import { computeDistanceGapRatio, computeTop3DistanceAnchor, distanceGapBand, rewardForDistanceGap, type DistanceAnchor, type DistanceGapResult, type DistanceReward } from './distance';

export type CatchupSnapshotRulesVersion = 'b4_catchup_v1';
export const CATCHUP_SNAPSHOT_RULES_VERSION: CatchupSnapshotRulesVersion = 'b4_catchup_v1';

export type DailyCatchupSnapshot = {
  seasonId: string;
  profileId: string;
  gameDate: string;
  pointsAnchor: PointsAnchor;
  distanceAnchor: DistanceAnchor;
  playerPoints: number;
  playerPosition: number;
  points: PointsMultiplierResult;
  distanceGap: DistanceGapResult;
  distanceReward: DistanceReward;
  rulesVersion: CatchupSnapshotRulesVersion;
  immutableAfterCreate: true;
};

export function buildDailyCatchupSnapshot(input: {
  seasonId: string;
  profileId: string;
  gameDate: string;
  playerPoints: number;
  playerPosition: number;
  activeParticipants: ActiveParticipant[];
  rulesVersion?: CatchupSnapshotRulesVersion;
}): DailyCatchupSnapshot {
  const rulesVersion = input.rulesVersion ?? CATCHUP_SNAPSHOT_RULES_VERSION;
  const pointsAnchor = computeTop3PointsAnchor(input.activeParticipants);
  const distanceAnchor = computeTop3DistanceAnchor(input.activeParticipants);
  const points = computePointsMultiplier(input.playerPoints, pointsAnchor);
  const gapRatio = (distanceAnchor.activeCount === 0 || distanceAnchor.top3AveragePosition <= 0)
    ? 0
    : computeDistanceGapRatio(input.playerPosition, distanceAnchor.top3AveragePosition);
  const distanceGap = (distanceAnchor.activeCount === 0 || distanceAnchor.top3AveragePosition <= 0)
    ? { gapRatio: 0, gapPercent: 0, band: 'no_anchor' as const }
    : distanceGapBand(gapRatio);
  const distanceReward = distanceAnchor.activeCount === 0 ? { tier: 'none' as const, wood: 0, silver: 0, total: 0 } : rewardForDistanceGap(gapRatio);
  return {
    seasonId: input.seasonId,
    profileId: input.profileId,
    gameDate: input.gameDate,
    pointsAnchor,
    distanceAnchor,
    playerPoints: input.playerPoints,
    playerPosition: input.playerPosition,
    points,
    distanceGap,
    distanceReward,
    rulesVersion,
    immutableAfterCreate: true,
  };
}
