'use server';

/**
 * Ручные действия админки: синк расписания, закрытие дня и авто-закрытие
 * брошенных ожиданий. Те же функции, что дёргает cron, но с проверкой
 * роли: админ не должен носить `CRON_SECRET` в браузере.
 *
 * В демо-режиме возвращается `CONFIG_MISSING` — без базы прогонять нечего.
 */

import { revalidatePath } from 'next/cache';
import {
  diceGrantSchema,
  lineupBonusBatchSubmitSchema,
  lineupBonusManualSchema,
  lineupBonusReviewSchema,
  matchUpdateSchema,
  packGrantSchema,
  pendingCloseSchema,
  fanSectorResolveSchema,
  roleChangeSchema,
  syncFixturesSchema,
  syncMatchReviewResolveSchema,
  syncMatchReviewAttachSchema,
} from '@/lib/actions/admin-schemas';
import { getViewer, type Viewer } from '@/lib/auth/session';
import { hasDatabase, serverEnv } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import {
  awardManualLineupBonus,
  forceClosePending,
  resolveFanSectorPending,
  grantDice,
  grantPackToProfile,
  reviewManualLineupBonus,
  setRole,
  submitManualLineupBonusBatch,
  updateMatch,
} from '@/lib/repo/admin-tools';
import { resolveSyncMatchReview, attachSyncMatchReview } from '@/lib/repo/sync-reviews';
import { expirePending } from '@/lib/repo/pending';
import { advanceMatchdays, syncFixtures } from '@/lib/repo/sync';

export type AdminRunResult = {
  ok: boolean;
  message: string;
};

function demoOnly(): AdminRunResult {
  return { ok: false, message: 'Демо-режим: база не подключена, прогон недоступен' };
}

function toResult(error: unknown): AdminRunResult {
  if (isAppError(error)) {
    return { ok: false, message: `${error.code}: ${error.message}` };
  }
  console.error('Админское действие не выполнено:', error);
  return { ok: false, message: (error as Error)?.message ?? 'Не получилось' };
}

async function requireAdmin(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new AppError('AUTH_REQUIRED');
  if (viewer.role !== 'admin') throw new AppError('FORBIDDEN', 'Только админ сезона');
  return viewer;
}

function invalidInput(error: unknown): AdminRunResult | null {
  if (typeof error !== 'object' || error === null || !('issues' in error)) return null;
  const issues = (error as { issues: Array<{ path: Array<string | number>; message: string }> }).issues;
  const first = issues[0];
  const field = first?.path.length ? `${first.path.join('.')}: ` : '';
  return { ok: false, message: `Проверь поля — ${field}${first?.message ?? 'некорректные данные'}` };
}

function revalidateAdmin(): void {
  revalidatePath('/admin');
}

function revalidateAdminGlobal(): void {
  revalidatePath('/', 'layout');
  revalidatePath('/admin');
}

/** Синк фикстур: обычное окно или разовый период, если указаны даты. */
export async function runSyncAction(input?: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();

  try {
    await requireAdmin();
    const parsed = syncFixturesSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь даты периода' };

    const window =
      parsed.data?.from && parsed.data?.to ? { from: parsed.data.from, to: parsed.data.to } : undefined;
    const report = await syncFixtures(window ? { window } : undefined);
    revalidateAdminGlobal();

    if (report.reason) {
      return {
        ok: false,
        message: `Синк не выполнен: ${report.reason}${report.error ? ` (${report.error})` : ''}`,
      };
    }

    const period = window ? ` за ${window.from}–${window.to}` : '';
    return {
      ok: true,
      message: `Синк${period}: получено ${report.fetched}, в игре ${report.kept}, сохранено матчей ${report.matches}, дней ${report.matchdays}, вопросов ${report.questions} за ${report.durationMs} мс`,
    };
  } catch (error) {
    return toResult(error);
  }
}

/** Переходы статусов дня и авто-резолв завершённых дней. */
export async function runAdvanceAction(): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();

  try {
    await requireAdmin();
    const report = await advanceMatchdays();
    revalidateAdminGlobal();

    const message = `Дни: проверено ${report.checked}, изменено ${report.changed}, закрыто ${report.resolved}`;
    return report.ok
      ? { ok: true, message }
      : { ok: false, message: `${message}. Ошибки: ${report.errors.join('; ')}` };
  } catch (error) {
    return toResult(error);
  }
}

/** Закрывает просроченные ожидания безопасными ветками (D7). */
export async function runExpireAction(): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();

  try {
    await requireAdmin();
    const report = await expirePending();
    revalidateAdminGlobal();

    const message = `Ожидания: проверено ${report.checked}, закрыто ${report.expired}, пропущено ${report.skipped}`;
    return report.ok
      ? { ok: true, message }
      : { ok: false, message: `${message}. Ошибки: ${report.errors.join('; ')}` };
  } catch (error) {
    return toResult(error);
  }
}

/** Правка счёта, статуса и минуты матча. */
export async function updateMatchAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();

  try {
    const viewer = await requireAdmin();
    const parsed = matchUpdateSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };

    await updateMatch(viewer.profileId, parsed.data);
    revalidateAdminGlobal();
    return { ok: true, message: `Матч обновлён: ${parsed.data.status}` };
  } catch (error) {
    return toResult(error);
  }
}

/** Ручная выдача кубиков: бонус, компенсация, подарок. */
export async function grantDiceAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();

  try {
    const viewer = await requireAdmin();
    const parsed = diceGrantSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };

    await grantDice(viewer.profileId, parsed.data);
    revalidateAdmin();
    revalidatePath('/participants');
    revalidatePath('/ratings');
    return { ok: true, message: `Выдано кубиков: ${parsed.data.count} (${parsed.data.tier})` };
  } catch (error) {
    return toResult(error);
  }
}

/** Закрыть застрявшее ожидание, не дожидаясь авто-закрытия. */
export async function forceClosePendingAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();

  try {
    const viewer = await requireAdmin();
    const parsed = pendingCloseSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };

    await forceClosePending(viewer.profileId, parsed.data);
    revalidateAdminGlobal();
    return { ok: true, message: 'Ожидание закрыто безопасной веткой' };
  } catch (error) {
    return toResult(error);
  }
}

export async function resolveFanSectorAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();
  try {
    const viewer = await requireAdmin();
    const parsed = fanSectorResolveSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };
    await resolveFanSectorPending(viewer.profileId, parsed.data);
    revalidateAdminGlobal();
    return { ok: true, message: parsed.data.approved ? 'Фан-сектор одобрен (+2)' : 'Фан-сектор отклонён' };
  } catch (error) {
    return toResult(error);
  }
}

/** Смена роли: игрок ↔ зритель ↔ админ. */
export async function changeRoleAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();

  try {
    const viewer = await requireAdmin();
    const parsed = roleChangeSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };

    await setRole(viewer.profileId, parsed.data);
    revalidateAdmin();
    revalidatePath('/participants');
    revalidatePath('/ratings');
    return { ok: true, message: `Роль изменена: ${parsed.data.role}` };
  } catch (error) {
    return toResult(error);
  }
}

/** Ручная выдача паков (сборные/клубные) активного сезона. */
export async function grantPackAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();
  if (!serverEnv().cardsEnabled) return { ok: false, message: 'Раздел карточек и паков временно недоступен' };

  try {
    const viewer = await requireAdmin();
    const parsed = packGrantSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };

    await grantPackToProfile(viewer.profileId, parsed.data);
    revalidateAdmin();
    revalidatePath('/collection');
    revalidatePath('/lineups');
    const n = parsed.data.count;
    const label = parsed.data.packKind === 'club' ? 'клубных паков' : 'паков сборных';
    return { ok: true, message: `Выдано ${label}: ${n}` };
  } catch (error) {
    return toResult(error);
  }
}

/** Ручной бонус состава: засчитать/снять для любой позиции после FT (без автоматики). */
export async function awardLineupBonusAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();
  if (!serverEnv().cardsEnabled) return { ok: false, message: 'Раздел карточек и составов временно недоступен' };

  try {
    const viewer = await requireAdmin();
    const parsed = lineupBonusManualSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };

    await awardManualLineupBonus(viewer.profileId, parsed.data);
    revalidateAdmin();
    revalidatePath('/lineups');
    revalidatePath('/ratings');
    return {
      ok: true,
      message: parsed.data.triggered ? 'Бонус состава засчитан' : 'Бонус состава снят',
    };
  } catch (error) {
    return toResult(error);
  }
}

export async function submitLineupBonusBatchAction(input: unknown): Promise<AdminRunResult & { report?: import('@/lib/types').AdminCardBonusBatchResultView }> {
  if (!hasDatabase()) return demoOnly();
  if (!serverEnv().cardsEnabled) return { ok: false, message: 'Раздел карточек и составов временно недоступен' };
  try {
    const viewer = await requireAdmin();
    const parsed = lineupBonusBatchSubmitSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };
    const report = await submitManualLineupBonusBatch(viewer.profileId, parsed.data);
    revalidateAdmin();
    revalidatePath('/lineups');
    revalidatePath('/ratings');
    return {
      ok: true,
      message: `Обработано: ${report.processedCount}, начислено: ${report.awardedCount}, без очков: ${report.noPointsCount}`,
      report,
    };
  } catch (error) {
    return toResult(error);
  }
}

export async function reviewLineupBonusAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();
  if (!serverEnv().cardsEnabled) return { ok: false, message: 'Карточки и составы временно недоступны' };
  try {
    const viewer = await requireAdmin();
    const parsed = lineupBonusReviewSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь ввод' };
    await reviewManualLineupBonus(viewer.profileId, parsed.data);
    revalidateAdmin();
    return { ok: true, message: parsed.data.reviewed ? 'Отмечено как проверенное.' : 'Возвращено в очередь.' };
  } catch (error) {
    return toResult(error);
  }
}

/** Разбор подозрительного совпадения матча из sync (1A/2A). */
export async function resolveSyncMatchReviewAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();
  try {
    const viewer = await requireAdmin();
    const parsed = syncMatchReviewResolveSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };
    const result = await resolveSyncMatchReview({
      id: parsed.data.reviewId,
      status: parsed.data.status,
      note: parsed.data.note ?? null,
      actorId: viewer.profileId,
    });
    if (!result.ok) {
      const reasonMap: Record<string, string> = {
        TABLE_MISSING: 'Таблица проверки синка ещё не создана (нужна миграция).',
        NOT_FOUND_OR_ALREADY_RESOLVED: 'Запись уже разобрана или не найдена.',
        CONFIG_MISSING: 'База не подключена.',
      };
      return { ok: false, message: reasonMap[result.reason ?? ''] ?? `Не удалось обновить: ${result.reason ?? 'unknown'}` };
    }
    revalidateAdmin();
    return {
      ok: true,
      message: parsed.data.status === 'resolved' ? 'Совпадение отмечено как разобранное.' : 'Совпадение помечено как пропущенное.',
    };
  } catch (error) {
    return toResult(error);
  }
}


export async function attachSyncMatchReviewAction(input: unknown): Promise<AdminRunResult> {
  if (!hasDatabase()) return demoOnly();
  try {
    const viewer = await requireAdmin();
    const parsed = syncMatchReviewAttachSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь поля' };
    const result = await attachSyncMatchReview({
      id: parsed.data.reviewId,
      actorId: viewer.profileId,
    });
    if (!result.ok) return { ok: false, message: `Не удалось привязать матч (${result.reason ?? 'ошибка'})` };
    revalidateAdminGlobal();
    const q = result.createdQuestions ?? 0;
    return { ok: true, message: q > 0 ? `Матч привязан к дню, вопросов создано: ${q}.` : 'Матч привязан к дню (вопросы уже были).' };
  } catch (error) {
    return toResult(error);
  }
}
