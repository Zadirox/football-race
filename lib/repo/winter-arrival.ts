import "server-only";

import type { Sql } from "postgres";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/env";
import { LARGE_SEASON_ROUTE, WINTER_CHAPTER } from "@/lib/game/season-route";
import type { WinterArrivalView } from "@/lib/types";
import { parseWinterArrivalEntryId, winterArrivalEntryId, type WinterArrivalAckResult } from "@/lib/game/winter-arrival-contract";

export type { WinterArrivalAckResult } from "@/lib/game/winter-arrival-contract";
export { winterArrivalEntryId, parseWinterArrivalEntryId } from "@/lib/game/winter-arrival-contract";

export async function loadWinterArrivalForViewer(
  sql: Sql,
  seasonId: string,
  routeVersion: string | undefined,
  profileId: string | null,
  winterBoardVisible: boolean,
): Promise<WinterArrivalView> {
  if (!winterBoardVisible || !profileId || routeVersion !== LARGE_SEASON_ROUTE.version) {
    return { kind: "unavailable", chapter: 2 };
  }

  const rows = await sql<{ entered: boolean; acknowledged: boolean }[]>`
    select
      exists(
        select 1
          from public.season_chapter_entries e
         where e.season_id = ${seasonId}::uuid
           and e.profile_id = ${profileId}::uuid
           and e.chapter = ${WINTER_CHAPTER.chapter}
      ) as entered,
      exists(
        select 1
          from public.season_chapter_arrival_ack a
         where a.season_id = ${seasonId}::uuid
           and a.profile_id = ${profileId}::uuid
           and a.chapter = ${WINTER_CHAPTER.chapter}
      ) as acknowledged
  `;
  const row = rows[0];
  if (!row?.entered) return { kind: "visitor", chapter: 2 };
  if (row.acknowledged) return { kind: "already-visited", chapter: 2 };
  return {
    kind: "own-first-entry",
    chapter: 2,
    seasonId,
    entryId: winterArrivalEntryId(seasonId, profileId, WINTER_CHAPTER.chapter),
  };
}

export type AckWinterArrivalResult =
  | { ok: true; acknowledgedAt: string; alreadyAcknowledged: boolean }
  | { ok: false; code: string; message: string };

export async function acknowledgeWinterArrival(entryId: string, result: WinterArrivalAckResult): Promise<AckWinterArrivalResult> {
  if (!hasDatabase()) return { ok: false, code: "CONFIG_MISSING", message: "База данных не настроена." };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, code: "AUTH_REQUIRED", message: "Нужна авторизация." };
  const parsed = parseWinterArrivalEntryId(entryId);
  if (!parsed) return { ok: false, code: "INVALID_INPUT", message: "Некорректный идентификатор прибытия." };
  if (parsed.profileId !== viewer.profileId.toLowerCase()) {
    return { ok: false, code: "FORBIDDEN", message: "Нельзя подтвердить чужое прибытие." };
  }
  if (result !== "completed" && result !== "skipped" && result !== "reduced-motion") {
    return { ok: false, code: "INVALID_INPUT", message: "Некорректный результат сцены." };
  }

  try {
    const rows = await db()<{ acknowledged_at: Date | string; inserted: boolean }[]>`
      with entry as (
        select season_id, profile_id, chapter
          from public.season_chapter_entries
         where season_id = ${parsed.seasonId}::uuid
           and profile_id = ${viewer.profileId}::uuid
           and chapter = ${parsed.chapter}
         limit 1
      ), ins as (
        insert into public.season_chapter_arrival_ack (season_id, profile_id, chapter, result)
        select season_id, profile_id, chapter, ${result}
          from entry
        on conflict (season_id, profile_id, chapter) do nothing
        returning acknowledged_at, true as inserted
      )
      select acknowledged_at, inserted from ins
      union all
      select a.acknowledged_at, false as inserted
        from public.season_chapter_arrival_ack a
        join entry e on e.season_id = a.season_id and e.profile_id = a.profile_id and e.chapter = a.chapter
       where a.profile_id = ${viewer.profileId}::uuid
       limit 1
    `;
    const row = rows[0];
    if (!row) return { ok: false, code: "NOT_FOUND", message: "Запись входа не найдена." };
    const acknowledgedAt = row.acknowledged_at instanceof Date ? row.acknowledged_at.toISOString() : new Date(row.acknowledged_at).toISOString();
    return { ok: true, acknowledgedAt, alreadyAcknowledged: !row.inserted };
  } catch (error) {
    console.error("[winter-arrival] acknowledge failed", error);
    return { ok: false, code: "INTERNAL_ERROR", message: "Не удалось сохранить подтверждение прибытия." };
  }
}
