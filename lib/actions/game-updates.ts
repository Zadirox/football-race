"use server";

import { markGameUpdateSeen, claimGameUpdateAutoShow, type MarkGameUpdateSeenResult, type ClaimGameUpdateAutoShowResult } from "@/lib/repo/game-updates";
import { acknowledgeWinterArrival, type AckWinterArrivalResult, type WinterArrivalAckResult } from "@/lib/repo/winter-arrival";
import { invalidateSeasonSnapshotCache } from "@/lib/repo/season";
import { getViewer } from "@/lib/auth/session";

export async function markGameUpdateSeenAction(releaseId: string): Promise<MarkGameUpdateSeenResult> {
  return markGameUpdateSeen(releaseId);
}

export async function claimGameUpdateAutoShowAction(releaseId: string): Promise<ClaimGameUpdateAutoShowResult> {
  return claimGameUpdateAutoShow(releaseId);
}

export async function acknowledgeWinterArrivalAction(
  entryId: string,
  result: WinterArrivalAckResult,
): Promise<AckWinterArrivalResult> {
  const ack = await acknowledgeWinterArrival(entryId, result);
  if (ack.ok) {
    const viewer = await getViewer().catch(() => null);
    invalidateSeasonSnapshotCache(viewer?.profileId ?? null);
  }
  return ack;
}
