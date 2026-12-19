export type JournalStation = Readonly<{ id: string; top: number }>;

export function journalStationAt(
  stations: readonly JournalStation[], viewportTop: number, viewportHeight: number,
  remaining: number,
): string {
  if (!stations.length) return 'cover';
  if (remaining <= 2 && stations[0]!.top < viewportTop - 1) return stations[stations.length - 1]!.id;
  const cut = viewportTop + viewportHeight * .33;
  for (let index = stations.length - 1; index >= 0; index--) {
    if (stations[index]!.top <= cut) return stations[index]!.id;
  }
  return 'cover';
}

export type JournalLetterStep = 'sealed' | 'held' | 'unfolding' | 'read';
export const LETTER_BEATS = { extract: 340, ready: 960 } as const;

export function nextLetterStep(step: JournalLetterStep, instant: boolean): JournalLetterStep {
  switch (step) {
    case 'sealed': return 'held';
    case 'held': return instant ? 'read' : 'unfolding';
    case 'unfolding': return 'unfolding';
    case 'read': return 'sealed';
  }
}
