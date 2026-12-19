import { describe, expect, it } from 'vitest';
import { readPublicScoutDraft } from '@/lib/game/scout-draft-public-view';

const club={roleGroup:'MID',club:'Интер',league:'Серия А'};
const national={roleGroup:'FWD',country:'Испания'};
const keys=Array.from({length:5},(_,i)=>'safe-option-'+i);
const root={family:'scout_draft',picks:1,collection:'club',options:keys.slice(0,3).map(optionKey=>({optionKey,clues:club}))};
describe('public scout offer',()=>{
  it('accepts one choice at I and five/two at IV without exposing any identity',()=>{
    expect(readPublicScoutDraft(root,1)?.complete).toBe(true);
    expect(readPublicScoutDraft({...root,picks:2,collection:'national',options:keys.map(optionKey=>({optionKey,clues:national}))},4)?.complete).toBe(true);
    expect(readPublicScoutDraft(root,4)).toBeNull();
  });
  it('distinguishes partial clues, malformed shape and an exposed old identity',()=>{
    expect(readPublicScoutDraft({...root,options:[{optionKey:keys[0]}]},1)?.complete).toBe(false);
    expect(readPublicScoutDraft({...root,options:[{optionKey:keys[0],clues:{...club,country:'Италия'}}]},1)?.complete).toBe(false);
    expect(readPublicScoutDraft({...root,options:[{optionKey:keys[0]},{optionKey:keys[0]}]},1)).toBeNull();
    expect(readPublicScoutDraft({...root,options:[{cardId:keys[0],clues:club}]},1)).toBeNull();
    expect(readPublicScoutDraft({...root,options:[{optionKey:keys[0],clues:club,rating:99}]},1)).toBeNull();
  });
});
