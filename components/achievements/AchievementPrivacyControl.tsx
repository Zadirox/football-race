'use client';

import { useState, useTransition } from 'react';
import { setMyAchievementPrivacyAction } from '@/lib/actions/achievements';
import type { AchievementPrivacyMode } from '@/lib/types';

type Props = {
  initialMode: AchievementPrivacyMode;
};

const OPTIONS: Array<{ mode: AchievementPrivacyMode; label: string; hint: string }> = [
  { mode: 'public', label: 'Публично', hint: 'Все игроки видят ваши достижения' },
  { mode: 'showcase_only', label: 'Витрина', hint: 'Сейчас работает как публичный показ достижений. Выбор отдельных достижений для витрины появится позже.' },
  { mode: 'hidden', label: 'Скрыто', hint: 'Достижения видны только вам' },
];

export function AchievementPrivacyControl({ initialMode }: Props) {
  const [mode, setMode] = useState<AchievementPrivacyMode>(initialMode);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onChange(nextMode: AchievementPrivacyMode) {
    if (nextMode === mode || isPending) return;
    const prev = mode;
    setMode(nextMode);
    setMessage(null);
    startTransition(async () => {
      const res = await setMyAchievementPrivacyAction(nextMode);
      if (!res.ok) {
        setMode(prev);
        setMessage('Не удалось сохранить настройку приватности.');
        return;
      }
      setMessage('Настройка сохранена.');
    });
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 className="card__title" style={{ marginBottom: 8 }}>Приватность достижений</h3>
      <div className="card__meta" style={{ marginBottom: 10 }}>
        Выберите, кто видит ваши достижения в профиле.
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {OPTIONS.map((option) => {
          const active = option.mode === mode;
          return (
            <button
              key={option.mode}
              type="button"
              className={`btn btn--sm ${active ? '' : 'btn--ghost'}`}
              onClick={() => onChange(option.mode)}
              disabled={isPending}
              aria-pressed={active}
              title={option.hint}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <div className="card__meta" style={{ marginTop: 8, minHeight: 20 }}>
        {isPending ? 'Сохраняем...' : message ?? OPTIONS.find((o) => o.mode === mode)?.hint ?? ''}
      </div>
    </div>
  );
}
