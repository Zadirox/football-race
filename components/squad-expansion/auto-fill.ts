import { acceptsRole, availableTargets, cloneDraft, duplicateCard, MAIN_SLOTS, normalizePrimary } from './types';
import type { SquadCard, SquadDraft } from './types';

export function autoFillSquad(
  draft: SquadDraft,
  cards: ReadonlyMap<string, SquadCard>,
  random = Math.random,
): SquadDraft {
  const next = cloneDraft(draft);
  const candidates = [...cards.values()].filter(card => card.eligible && card.canonicalPlayerId && card.availability !== 'unavailable');
  const pick = <T>(options: readonly T[]) => options[Math.floor(random() * options.length)];

  // Fill the role-specific positions before assigning a flexible outfield player.
  for (const slot of MAIN_SLOTS) {
    if (next.main[slot]) continue;
    const card = pick(candidates.filter(candidate => acceptsRole(slot, candidate.roleGroup)
      && !duplicateCard(next, slot, candidate, cards)));
    if (card) next.main[slot] = card.instanceId;
  }
  for (const index of [0, 1] as const) {
    if (next.bench[index].cardId) continue;
    const slot = index === 0 ? 'B1' : 'B2';
    const options = candidates.flatMap(card => {
      if (duplicateCard(next, slot, card, cards)) return [];
      const targets = availableTargets(next, card);
      return targets.length ? [{ card, targets }] : [];
    });
    const covered = next.bench[index === 0 ? 1 : 0].target;
    const uncovered = options.filter(option => option.targets.some(target => target !== covered));
    const choice = pick(uncovered.length ? uncovered : options);
    if (!choice) continue;
    const preferred = choice.targets.filter(target => target !== covered);
    const target = pick(preferred.length ? preferred : choice.targets);
    next.bench[index] = { cardId: choice.card.instanceId, target: target ?? null };
  }
  normalizePrimary(next);
  return next;
}
