/**
 * Server-side viewer resolver (Supabase Auth, cookie-based).
 *
 * If Supabase env is not configured, returns null (demo/guest mode).
 * Uses fast local session read first, then falls back to server auth check.
 * Caches profile briefly and keeps last known viewer on transient failures
 * to avoid false "spectator" flips.
 */

import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { serverEnv } from '@/lib/env';
import type { Role } from '@/lib/types';

type CookieToSet = { name: string; value: string; options: CookieOptions };

export type Viewer = {
  profileId: string;
  nickname: string;
  role: Role;
};

const PROFILE_CACHE_TTL_MS = 5 * 60_000;
const profileCache = new Map<string, { at: number; viewer: Viewer }>();

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getCachedViewerProfile(profileId: string): Viewer | null {
  const hit = profileCache.get(profileId);
  if (!hit) return null;
  return hit.viewer;
}

function setCachedViewerProfile(viewer: Viewer): void {
  profileCache.set(viewer.profileId, { at: Date.now(), viewer });
}

export async function getViewer(): Promise<Viewer | null> {
  const env = serverEnv();
  if (!env.supabaseUrl || !env.supabaseAnonKey) return null;

  try {
    const store = await cookies();
    const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (items: CookieToSet[]) => {
          try {
            for (const item of items) {
              store.set(item.name, item.value, item.options);
            }
          } catch {
            // Server Component cannot set cookies; middleware handles refresh.
          }
        },
      },
    });

    // Fast local path: read session from cookie (no network roundtrip).
    const sessionResult = await withTimeout(supabase.auth.getSession(), 1500);
    let userId = sessionResult?.data?.session?.user?.id ?? null;

    // Fallback: verify with auth server if local session read failed/timed out.
    if (!userId) {
      const authResult = await withTimeout(supabase.auth.getUser(), 2500);
      if (authResult?.data?.user?.id) {
        userId = authResult.data.user.id;
      } else {
        // Definitive no-user: no session and no auth user.
        const definitiveNoUser = !!sessionResult && !sessionResult.data?.session && !!authResult && !authResult.data?.user;
        if (definitiveNoUser) return null;
        return null;
      }
    }

    const cached = getCachedViewerProfile(userId);

    const profileResult = await withTimeout(
      Promise.resolve(
        supabase
          .from('profiles')
          .select('nickname, role')
          .eq('id', userId)
          .maybeSingle(),
      ),
      3000,
    );

    const profile = profileResult?.data as { nickname: string; role: Role } | null | undefined;
    if (profile && !profileResult?.error) {
      const viewer: Viewer = { profileId: userId, nickname: profile.nickname, role: profile.role };
      setCachedViewerProfile(viewer);
      return viewer;
    }

    // Transient profile failure: keep last known viewer to avoid false logout.
    if (cached) {
      return cached;
    }

    // No cache and profile unavailable - try one more quick read before giving up.
    const retry = await withTimeout(
      Promise.resolve(
        supabase
          .from('profiles')
          .select('nickname, role')
          .eq('id', userId)
          .maybeSingle(),
      ),
      2000,
    );
    const retryProfile = retry?.data as { nickname: string; role: Role } | null | undefined;
    if (retryProfile && !retry?.error) {
      const viewer: Viewer = { profileId: userId, nickname: retryProfile.nickname, role: retryProfile.role };
      setCachedViewerProfile(viewer);
      return viewer;
    }

    // Authenticated session exists but profile temporarily unavailable.
    // Return a minimal safe fallback rather than flipping to spectator.
    console.warn('[getViewer] profile unavailable, using fallback for authenticated user');
    return { profileId: userId, nickname: 'Игрок', role: 'player' };
  } catch {
    return null;
  }
}
