import { MAIN, type MainSlot, type SquadDraft } from './engine';

export const SQUAD_52_PAID_RULE = 'squad-52-full-v1';
export type Participation = 'played' | 'not_played';

/**
 * undefined means pending. null means a proven absence without an available
 * substitute. A positive participation decision always keeps the starter.
 */
export function effectiveSquadCard(
  draft: SquadDraft,
  slot: MainSlot,
  participation: ReadonlyMap<string, Participation>,
): string | null | undefined {
  const starter = draft.main[slot];
  if (!starter) return null;
  const result = participation.get(starter);
  if (result === 'played') return starter;
  if (result !== 'not_played') return undefined;
  for (const reserve of draft.bench) {
    if (reserve.target !== slot || !reserve.cardId) continue;
    const appearance = participation.get(reserve.cardId);
    if (appearance === 'played') return reserve.cardId;
    if (appearance !== 'not_played') return undefined;
  }
  return null;
}

export function paidSquadSeats(draft: SquadDraft, participation: ReadonlyMap<string, Participation>) {
  return MAIN.filter(slot => draft.main[slot]).map(slot => ({
    slot, starter: draft.main[slot]!, effective: effectiveSquadCard(draft, slot, participation),
  }));
}
