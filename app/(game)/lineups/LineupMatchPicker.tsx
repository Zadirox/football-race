'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { teamDisplay } from '@/lib/data/team-names';
import { kickoffLabel } from './lineup-time';
import league from './league-lineup.module.css';

type MatchOption = {
  matchId: string;
  homeName: string;
  awayName: string;
  kickoffUtc: string;
  squad: boolean;
};

export function LineupMatchPicker({ options, activeId }: { options: MatchOption[]; activeId?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = options.find(match => match.matchId === activeId);
  if (!options.length) return null;

  return <div className={league.ticker} aria-busy={pending}>
    <label>Матч
      <select value={active?.matchId ?? ''} disabled={pending} onChange={event => {
        const match = options.find(item => item.matchId === event.target.value);
        if (!match) return;
        const params = new URLSearchParams({ [match.squad ? 'squad' : 'match']: match.matchId });
        startTransition(() => router.push(`/lineups?${params}`, { scroll:false }));
      }}>
        {!active && <option value="" disabled>Выбрать матч</option>}
        {options.map(match => <option key={match.matchId} value={match.matchId}>
          {kickoffLabel(match.kickoffUtc)} · {teamDisplay(match.homeName).name} — {teamDisplay(match.awayName).name}
        </option>)}
      </select>
    </label>
    {active && <details className={league.terms}>
      <summary>Как начисляется бонус</summary>
      <p>{active.squad
        ? 'До пяти основных и двух запасных. Запасной может заменить основного при подтверждённом неучастии.'
        : 'Один вратарь и до двух полевых. Бонус за игрока: 10, 20, 30 или 40 очков в зависимости от редкости и выполнения условия бонуса. Изменения сохраняются автоматически.'}</p>
    </details>}
  </div>;
}
