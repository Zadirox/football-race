import {describe,expect,it} from 'vitest';
import {divisionByLevel,TRIUMPH_CHEST_CONFIG} from '../../lib/game/triumph-chests';
import {scoutDraftShape} from '../../lib/game/scout-draft-public-shape';

describe('public scouting dossier bounds',()=>{
  it.each([1,2,3,4] as const)('accepts precisely the authoritative range for tier %s',tier=>{
    const {options,picks}=TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(tier)].draft;
    for(let n=0;n<=6;n++){
      expect(scoutDraftShape(tier,n)).toEqual(n>=picks&&n<=options?{picks}:null);
    }
  });
  it('rejects malformed or unknown levels and counts',()=>{
    for(const [tier,count] of [[0,3],[5,4],[1.5,2],[4,2.7],[3,NaN]] as const)expect(scoutDraftShape(tier,count)).toBeNull();
  });
});
