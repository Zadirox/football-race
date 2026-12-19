import "server-only";

import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { hasDatabase } from "@/lib/env";
import { gameUpdates, type GameUpdateRegistryItem } from "@/lib/game/update-releases";
import type { GameUpdate } from "@/lib/game/update-release-state";

export type GameUpdateStatus = "draft" | "published" | "withdrawn";

type ReleaseRow = {
  id: string;
  status: GameUpdateStatus;
  published_at: Date | string | null;
  sort_order: number | string;
};

export type VisibleGameUpdate = GameUpdate & {
  status: GameUpdateStatus;
  publishedAtIso: string | null;
  sortOrder: number;
  seenAt: string | null;
};

function registryById(): Map<string, GameUpdateRegistryItem> {
  return new Map(gameUpdates.map((release) => [release.id, release]));
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function compareVisible(a: VisibleGameUpdate, b: VisibleGameUpdate): number {
  const pa = a.publishedAtIso ? Date.parse(a.publishedAtIso) : 0;
  const pb = b.publishedAtIso ? Date.parse(b.publishedAtIso) : 0;
  if (pb !== pa) return pb - pa;
  if (b.sortOrder !== a.sortOrder) return b.sortOrder - a.sortOrder;
  return a.id.localeCompare(b.id);
}

function mergeRelease(row: ReleaseRow, seenAt: string | null, registry: Map<string, GameUpdateRegistryItem>): VisibleGameUpdate | null {
  const entry = registry.get(row.id);
  if (!entry) return null;
  const publishedAtIso = toIso(row.published_at);
  return {
    ...entry,
    status: row.status,
    publication: row.status === "published" ? "published" : "draft",
    publishedAt: publishedAtIso,
    publishedAtIso,
    sortOrder: Number(row.sort_order ?? 0),
    seenAt,
  };
}

/** Published releases visible to an authenticated player. Draft/withdrawn never returned. */
export async function loadVisibleGameUpdatesForViewer(): Promise<VisibleGameUpdate[]> {
  if (!hasDatabase()) return [];
  const viewer = await getViewer();
  if (!viewer) return [];

  const rows = await db()<ReleaseRow[]>`
    select id, status, published_at, sort_order
      from public.game_update_releases
     where status = 'published'
       and published_at is not null
       and published_at <= now()
     order by published_at desc, sort_order desc, id asc
  `;
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const seenRows = await db()<{ release_id: string; seen_at: Date | string }[]>`
    select release_id, seen_at
      from public.game_update_seen
     where profile_id = ${viewer.profileId}::uuid
       and release_id = any(${ids}::text[])
  `;
  const seenMap = new Map(seenRows.map((row) => [row.release_id, toIso(row.seen_at)]));
  const registry = registryById();

  return rows
    .map((row) => mergeRelease(row, seenMap.get(row.id) ?? null, registry))
    .filter((row): row is VisibleGameUpdate => row !== null)
    .sort(compareVisible);
}

export async function loadLatestUnseenPublishedReleaseForViewer(): Promise<VisibleGameUpdate | null> {
  const releases = await loadVisibleGameUpdatesForViewer();
  const newest = releases[0];
  // Auto-show only the newest published release. Never auto-open historical unread backlog.
  return newest && !newest.seenAt ? newest : null;
}

export type MarkGameUpdateSeenResult =
  | { ok: true; seenAt: string; alreadySeen: boolean }
  | { ok: false; code: string; message: string };

export type ClaimGameUpdateAutoShowResult =
  | { ok: true; claimed: boolean }
  | { ok: false; code: string; message: string };

/** Prevents double visual auto-show across devices/tabs. Does NOT mark as seen. */
export async function claimGameUpdateAutoShow(releaseId: string): Promise<ClaimGameUpdateAutoShowResult> {
  if (!hasDatabase()) return { ok: false, code: "CONFIG_MISSING", message: "База данных не настроена." };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, code: "AUTH_REQUIRED", message: "Нужна авторизация." };
  const cleanId = releaseId.trim();
  if (!cleanId || cleanId.length > 120) return { ok: false, code: "INVALID_INPUT", message: "Некорректный идентификатор выпуска." };

  try {
    const rows = await db()<{ claimed: boolean }[]>`
      with allowed as (
        select id
          from public.game_update_releases
         where id = ${cleanId}
           and status = 'published'
           and published_at is not null
           and published_at <= now()
         limit 1
      ), ins as (
        insert into public.game_update_auto_show_claims (profile_id, release_id)
        select ${viewer.profileId}::uuid, allowed.id
          from allowed
        on conflict (profile_id, release_id) do nothing
        returning true as claimed
      )
      select claimed from ins
      union all
      select false as claimed
        from allowed
       where not exists (select 1 from ins)
       limit 1
    `;
    const row = rows[0];
    if (!row) return { ok: false, code: "NOT_FOUND", message: "Выпуск недоступен." };
    return { ok: true, claimed: Boolean(row.claimed) };
  } catch (error) {
    if (isAppError(error)) return { ok: false, code: error.code, message: error.message };
    console.error("[game-updates] claim auto-show failed", error);
    return { ok: false, code: "INTERNAL_ERROR", message: "Не удалось синхронизировать показ обновления." };
  }
}

export async function markGameUpdateSeen(releaseId: string): Promise<MarkGameUpdateSeenResult> {
  if (!hasDatabase()) return { ok: false, code: "CONFIG_MISSING", message: "База данных не настроена." };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, code: "AUTH_REQUIRED", message: "Нужна авторизация." };
  const cleanId = releaseId.trim();
  if (!cleanId || cleanId.length > 120) return { ok: false, code: "INVALID_INPUT", message: "Некорректный идентификатор выпуска." };

  try {
    const rows = await db()<{ seen_at: Date | string; inserted: boolean }[]>`
      with allowed as (
        select id
          from public.game_update_releases
         where id = ${cleanId}
           and status = 'published'
           and published_at is not null
           and published_at <= now()
         limit 1
      ), ins as (
        insert into public.game_update_seen (profile_id, release_id)
        select ${viewer.profileId}::uuid, allowed.id
          from allowed
        on conflict (profile_id, release_id) do nothing
        returning seen_at, true as inserted
      )
      select seen_at, inserted from ins
      union all
      select s.seen_at, false as inserted
        from public.game_update_seen s
        join allowed on allowed.id = s.release_id
       where s.profile_id = ${viewer.profileId}::uuid
       limit 1
    `;
    const row = rows[0];
    if (!row) return { ok: false, code: "NOT_FOUND", message: "Выпуск недоступен." };
    return { ok: true, seenAt: toIso(row.seen_at) ?? new Date().toISOString(), alreadySeen: !row.inserted };
  } catch (error) {
    if (isAppError(error)) return { ok: false, code: error.code, message: error.message };
    console.error("[game-updates] mark seen failed", error);
    return { ok: false, code: "INTERNAL_ERROR", message: "Не удалось обработать запрос." };
  }
}

