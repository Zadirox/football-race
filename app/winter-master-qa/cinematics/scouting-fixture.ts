import type { CardTemplateView } from '@/lib/types';
import type { DraftRevealed, DraftSealed } from '@/lib/game/scouting-draft-view';
import { promotionQaFootballer } from '@/components/winter-promotions/promotion-footballer-qa';

type ClubCard = CardTemplateView & {setKind: 'club'; clubName: string};
const CardData = (key: 'master' | 'elite'): ClubCard => {
  const { instanceId: _instance, obtainedAt: _obtained, ...card } = promotionQaFootballer(key).card;
  if (card.setKind!=='club' || !card.clubName) throw new Error('Expected a club card in the scouting fixture.');
  return { ...card, setKind:card.setKind, clubName:card.clubName };
};
export const scoutingOffer: DraftSealed = {
  draftId:'local-scouting-round-2', phase:'sealed', revision:1, slots:[
    {slotId:'folio-a',clues:{club:'Арсенал',league:'Премьер-лига',roleGroup:'MID'}},
    {slotId:'folio-b',clues:{club:'Бавария',league:'Бундеслига',roleGroup:'FWD'}},
    {slotId:'folio-c',clues:{club:'Манчестер Сити',league:'Премьер-лига',roleGroup:'FWD'}},
  ],
};
export function resolveScoutingFixture(selectedSlotId: string): DraftRevealed | null {
  if (!scoutingOffer.slots.some(slot=>slot.slotId===selectedSlotId)) return null;
  return { phase:'revealed', draftId:scoutingOffer.draftId, revision:2, selectedSlotId,
    receiptId:'local-presentation-only', awardInstanceId:'local-no-grant', slots:[
      {slotId:'folio-a',card:{
        id:'lab-declan-rice',setId:'winter-qa',playerName:'Деклан Райс',nationalTeam:'Англия',
        clubName:'Арсенал',setKind:'club',roleGroup:'MID',position:'ЦОП',rating:88,
        rarity:'legend',photoUrl:'/cards/clubs/arsenal/declan-rice.webp',
      }},
      {slotId:'folio-b',card:CardData('master')},
      {slotId:'folio-c',card:CardData('elite')},
    ],
  };
}
