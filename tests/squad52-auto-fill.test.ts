import { describe, expect, it } from 'vitest';
import { autoFillSquad } from '@/components/squad-expansion/auto-fill';
import { emptySquad, validateDraft, type SquadCard } from '@/components/squad-expansion/types';

function card(instanceId: string, roleGroup: SquadCard['roleGroup'], extra: Partial<SquadCard> = {}): SquadCard {
  return { instanceId, canonicalPlayerId: instanceId, roleGroup, playerName: instanceId,
    rating: 80, rarity: 'rare', side: 'home', eligible: true, ...extra };
}
function catalog(...cards: SquadCard[]) {
  return new Map(cards.map(entry => [entry.instanceId, entry]));
}

describe('автоподбор черновика 5+2', () => {
  it('заполняет основу и запас, исключая дубли и недоступные карточки', () => {
    const cards = catalog(
      card('injured', 'GK', { availability: 'unavailable' }),
      card('ineligible', 'GK', { eligible: false }),
      card('keeper', 'GK'),
      card('defender', 'DEF'),
      card('defender-national', 'DEF', { canonicalPlayerId: 'defender' }),
      card('midfielder', 'MID'),
      card('forward', 'FWD'),
      card('second-forward', 'FWD'),
      card('keeper-cover', 'GK'),
      card('defender-cover', 'DEF'),
    );
    const original = emptySquad();
    const draft = autoFillSquad(original, cards, () => 0);
    expect(draft.main).toEqual({ GK:'keeper', DEF:'defender', MID:'midfielder', FWD:'forward', FLEX:'second-forward' });
    expect(draft.bench).toEqual([{ cardId:'keeper-cover', target:'GK' }, { cardId:'defender-cover', target:'DEF' }]);
    expect(validateDraft(draft, cards)).toEqual([]);
    expect(original).toEqual(emptySquad());
  });

  it('сохраняет выбранных игроков и цель замены при неполном составе', () => {
    const cards = catalog(card('starter', 'DEF'), card('reserved', 'DEF'), card('option-a', 'MID'), card('option-b', 'MID'));
    const original = emptySquad();
    original.main.DEF = 'starter';
    original.bench[0] = { cardId:'reserved', target:'DEF' };
    const draft = autoFillSquad(original, cards, () => 0.99);
    expect(draft.main).toEqual({ GK:null, DEF:'starter', MID:'option-b', FWD:null, FLEX:'option-a' });
    expect(draft.bench).toEqual(original.bench);
    expect(validateDraft(draft, cards)).toEqual([]);
  });

  it('оставляет пустые места при отсутствии кандидатов', () => {
    expect(autoFillSquad(emptySquad(), catalog(), () => 0)).toEqual(emptySquad());
  });
});
