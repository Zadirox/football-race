'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Notice, SectionTitle } from '@/components/ui/Panel';
import { resolveSyncMatchReviewAction, attachSyncMatchReviewAction } from '@/lib/actions/admin';
import type { SyncMatchReviewRow } from '@/lib/repo/sync-reviews';
import type { AdminRunResult } from '@/lib/actions/admin';

function fmt(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function SyncReviewsAdmin({
  enabled,
  reviews,
}: {
  enabled: boolean;
  reviews: SyncMatchReviewRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ id: string; result: AdminRunResult } | null>(null);

  const pendingReviews = reviews.filter((r) => r.status === 'pending');

  // Compact: if nothing to review, take no space.
  if (pendingReviews.length === 0) return null;

  function attach(id: string) {
    setBusyId(id);
    setFeedback(null);
    startTransition(async () => {
      const result = await attachSyncMatchReviewAction({ reviewId: id });
      setFeedback({ id, result });
      setBusyId(null);
      if (result.ok) router.refresh();
    });
  }

  function skip(id: string) {
    setBusyId(id);
    setFeedback(null);
    startTransition(async () => {
      const result = await resolveSyncMatchReviewAction({ reviewId: id, status: 'ignored', note: 'skipped_from_admin' });
      setFeedback({ id, result });
      setBusyId(null);
      if (result.ok) router.refresh();
    });
  }

  return (
    <details className="stack" style={{ marginTop: 24 }} open>
      <summary style={{ cursor: 'pointer', listStyle: 'none' }}>
        <SectionTitle>Проверка совпадений синка ({pendingReviews.length})</SectionTitle>
      </summary>
      <p className="muted" style={{ margin: '0 0 10px 0', fontSize: 13 }}>
        Матчи, которые синк не привязал автоматически. Можно привязать к дню и создать вопросы или пропустить.
      </p>

      {!enabled && <Notice tone="warning">Демо-режим: действия недоступны.</Notice>}

      <div className="stack" style={{ gap: 10 }}>
        {pendingReviews.map((review) => (
          <div key={review.id} className="card card--soft" style={{ padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700 }}>
                  {review.home_name} — {review.away_name}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {review.league_code ?? 'лига?'} · {review.provider}:{review.external_id} · {fmt(review.kickoff_utc)}
                  {review.matchday_id ? ' · день найден' : ' · день не определён'}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  Причина: {review.reason}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--small"
                  disabled={!enabled || pending || !review.matchday_id}
                  onClick={() => attach(review.id)}
                  title={!review.matchday_id ? 'Нет игрового дня для привязки' : 'Привязать матч к дню и создать вопросы'}
                >
                  {busyId === review.id && pending ? '...' : 'Привязать к дню'}
                </button>
                <button
                  type="button"
                  className="btn btn--small btn--ghost"
                  disabled={!enabled || pending}
                  onClick={() => skip(review.id)}
                >
                  Пропустить
                </button>
              </div>
            </div>
            {feedback?.id === review.id && (
              <div style={{ marginTop: 8 }}>
                <Notice tone={feedback.result.ok ? 'info' : 'danger'}>{feedback.result.message}</Notice>
              </div>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
