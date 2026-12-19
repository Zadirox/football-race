'use server';

import { revalidatePath } from 'next/cache';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase, serverEnv } from '@/lib/env';
import { parseAchievementPrivacyMode } from '@/lib/achievements/privacy';
import {
  getAchievementsStateForProfile,
  markAchievementUnlocksSeen,
  setAchievementPrivacy,
} from '@/lib/repo/achievements';
import type { AchievementsStateView } from '@/lib/types';

async function getActiveSeasonId(): Promise<string | null> {
  const rows = await db()<{ id: string }[]>`
    select id
      from seasons
     where status = 'active'
     order by starts_on desc
     limit 1
  `;
  return rows[0]?.id ?? null;
}

function emptyAchievementsState(profileId: string, viewerId: string | null, isOwner: boolean): AchievementsStateView {
  return {
    profileId,
    viewerId,
    canView: isOwner,
    privacyMode: 'public',
    isOwner,
    unseenCount: 0,
    achievements: [],
    recentGrants: [],
  };
}

export async function getMyAchievementsStateAction(): Promise<AchievementsStateView> {
  if (!serverEnv().achievementsEnabled) return emptyAchievementsState('', null, false);
  if (!hasDatabase()) return emptyAchievementsState('', null, false);
  try {
    const viewer = await getViewer();
    if (!viewer) return emptyAchievementsState('', null, false);
    const seasonId = await getActiveSeasonId();
    if (!seasonId) return emptyAchievementsState(viewer.profileId, viewer.profileId, true);
    return await getAchievementsStateForProfile(viewer.profileId, seasonId, viewer.profileId);
  } catch {
    return emptyAchievementsState('', null, false);
  }
}

export async function markMyAchievementUnlocksSeenAction(ids?: string[]): Promise<{ ok: boolean }> {
  if (!serverEnv().achievementsEnabled) return { ok: false };
  if (!hasDatabase()) return { ok: false };
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false };
    await markAchievementUnlocksSeen(viewer.profileId, ids);
    revalidatePath('/achievements');
    revalidatePath(`/profile/${viewer.profileId}`);
    revalidatePath('/profile');
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// Atomic one-time ownership of a passive announcement; it never creates or changes a grant.
export async function claimMyAchievementAnnouncementAction(id: string): Promise<{ ok: boolean; claimed: boolean }> {
  if (!serverEnv().achievementsEnabled || !hasDatabase() ||
      typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    return { ok: false, claimed: false };
  }
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false, claimed: false };
    const rows = await db()<{ grant_id: string }[]>`
      insert into achievement_unlock_seen (grant_id, profile_id, seen_at)
      select g.id, g.profile_id, now()
        from achievement_grants g
       where g.id = ${id}::uuid and g.profile_id = ${viewer.profileId}::uuid
         and not (g.achievement_id = 'secret_hunter' and g.tier = 'diamond' and g.reward_kind = 'cosmetic')
      on conflict (grant_id, profile_id) do nothing
      returning grant_id
    `;
    return { ok: true, claimed: rows.length === 1 };
  } catch {
    return { ok: false, claimed: false };
  }
}

export async function setMyAchievementPrivacyAction(mode: unknown): Promise<{ ok: boolean }> {
  if (!serverEnv().achievementsEnabled) return { ok: false };
  if (!hasDatabase()) return { ok: false };
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false };
    const parsed = parseAchievementPrivacyMode(mode);
    await setAchievementPrivacy(viewer.profileId, parsed);
    revalidatePath('/achievements');
    revalidatePath(`/profile/${viewer.profileId}`);
    revalidatePath('/profile');
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function getProfileAchievementsShowcaseAction(profileId: string): Promise<AchievementsStateView> {
  if (!serverEnv().achievementsEnabled) return emptyAchievementsState(profileId, null, false);
  if (!hasDatabase()) return emptyAchievementsState(profileId, null, false);
  try {
    const viewer = await getViewer();
    const viewerId = viewer?.profileId ?? null;
    const seasonId = await getActiveSeasonId();
    if (!seasonId) {
      return emptyAchievementsState(profileId, viewerId, viewerId === profileId);
    }
    return await getAchievementsStateForProfile(profileId, seasonId, viewerId);
  } catch {
    return emptyAchievementsState(profileId, null, false);
  }
}
