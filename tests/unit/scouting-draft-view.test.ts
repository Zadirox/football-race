import {describe,expect,it} from 'vitest';
import {readScoutingDraft,readScoutingOutcome} from '@/lib/game/scouting-draft-view';
import {scoutingOffer,resolveScoutingFixture} from '@/app/winter-master-qa/cinematics/scouting-fixture';

describe('scouting draft v2 presentation',()=>{
  const shown=resolveScoutingFixture('folio-b')!;
  it('accepts only club, league and broad role on each of three sealed slots',()=>{
    expect(readScoutingDraft(scoutingOffer)).toEqual(scoutingOffer);
    expect(readScoutingDraft({...scoutingOffer,slots:[...scoutingOffer.slots.slice(0,2),
      {...scoutingOffer.slots[2],card:shown.slots[2].card}]})).toBeNull();
    expect(readScoutingDraft({...scoutingOffer,slots:scoutingOffer.slots.slice(0,2)})).toBeNull();
  });
  it('shows all three real template-shaped cards and a single authoritative selection',()=>{
    expect(readScoutingOutcome(shown,scoutingOffer)?.selectedSlotId).toBe('folio-b');
    expect(readScoutingOutcome({...shown,selectedSlotId:'foreign'},scoutingOffer)).toBeNull();
  });
  it('rejects stale, foreign, rearranged and repeated slots',()=>{
    expect(readScoutingOutcome({...shown,revision:1},scoutingOffer)).toBeNull();
    expect(readScoutingOutcome({...shown,draftId:'foreign'},scoutingOffer)).toBeNull();
    expect(readScoutingOutcome({...shown,slots:[shown.slots[1],shown.slots[0],shown.slots[2]]},scoutingOffer)).toBeNull();
    expect(readScoutingDraft({...shown,slots:[shown.slots[1],shown.slots[1],shown.slots[2]]})).toBeNull();
  });
  it('rejects closed-slot identity, country, exact position, rating, rarity and extra fields',()=>{
    const [first, second, third] = scoutingOffer.slots;
    const cases = {country:'Англия',flag:'ENG',clubId:'arsenal-id',position:'ЦОП',rating:88,
      rarity:'legend',playerName:'Деклан Райс',photoUrl:'/cards/clubs/arsenal/declan-rice.webp'};
    for (const [k,v] of Object.entries(cases)) {
      expect(readScoutingDraft({...scoutingOffer,slots:[{...first,[k]:v},second,third]})).toBeNull();
      expect(readScoutingDraft({...scoutingOffer,slots:[{...first,clues:{...first.clues,[k]:v}},second,third]})).toBeNull();
    }
    const {league:_league,...missing}=first.clues;
    expect(readScoutingDraft({...scoutingOffer,slots:[{...first,clues:missing},second,third]})).toBeNull();
  });
  it('rejects repeated card templates even in distinct slots, and non-club cards',()=>{
    const [first,second,third]=shown.slots;
    expect(readScoutingDraft({...shown,slots:[first,{...second,card:first.card},third]})).toBeNull();
    expect(readScoutingDraft({...shown,slots:[first,{...second,card:{...second.card,setKind:'national'}},third]})).toBeNull();
  });
  it('ties revealed club and broad role back to their public clues',()=>{
    const [first,second,third]=shown.slots;
    expect(readScoutingOutcome({...shown,slots:[first,{...second,card:{...second.card,clubName:'Арсенал'}},third]},scoutingOffer)).toBeNull();
    expect(readScoutingOutcome({...shown,slots:[first,{...second,card:{...second.card,roleGroup:'GK'}},third]},scoutingOffer)).toBeNull();
  });
  it('disallows remote or navigational card photo paths',()=>{
    for (const photoUrl of ['https://outside.test/portrait.webp','/cards/../portrait.webp','//outside.test/cards/portrait.webp']) {
      expect(readScoutingDraft({...shown,slots:[shown.slots[0],shown.slots[1],
        {...shown.slots[2],card:{...shown.slots[2].card,photoUrl}}]})).toBeNull();
    }
  });
});
