import {describe, expect, it} from 'vitest';
import { existsSync } from 'node:fs';
import { readConfirmedScout, safeScoutPortrait } from '@/lib/game/scout-draft-receipt-view';
import { scoutCardPresentation, type ScoutCardRow } from '@/lib/repo/triumph-scout-projection';
import type { TriumphChestReceiptView } from '@/lib/game/triumph-chests';

const sourcePortrait='/cards/national/хорватия/luka-modric.webp';
const rows=['a','b','c','d','e'].map(id=>({
  id,set_id:'national-1',set_kind:'national', player_name:'Лука Модрич', national_team_id:'croatia-1',
  national_team_name:'Хорватия',national_team_slug:'хорватия',nationality:'Croatia',club_id:null,club_name:null,club_slug:null,
  role_group:'MID',position:'CM',rating:87,photo_url:sourcePortrait,rarity:'epic',
} satisfies ScoutCardRow));
function receipt(cards:unknown[], picks=['b','e']):TriumphChestReceiptView {
  return {chestId:'c1',family:'scout_draft',level:4,levelLabel:'Легенда',familyLabel:'Скаутский драфт',summary:'Драфт завершён',completedAt:'2026-12-18T10:00:00Z',rulesVersion:'triumph-chests-v1',details:{options:rows.map(x=>x.id),picks,presentation:{collection:'national',cards}}};
}

describe('confirmed scout receipts with canonical national assets',()=>{
  it('keeps canonical Cyrillic metadata/art and original order while revealing only the persisted selection',()=>{
    expect(existsSync(`public${sourcePortrait}`)).toBe(true);
    const cards=rows.map(scoutCardPresentation);
    expect(cards[0]).toMatchObject({nationalTeamSlug:'хорватия',photoUrl:sourcePortrait,rating:87,position:'CM'});
    const result=readConfirmedScout(receipt(cards.toReversed()));
    expect(result?.cards.map(c=>c.id)).toEqual(['a','b','c','d','e']);
    expect(result?.picks).toEqual(['b','e']);
    expect(result?.cards[0]?.photoUrl).toBe(sourcePortrait);
  });
  it('drops unsafe or obsolete imagery without hiding persisted cards',()=>{
    const [first,...rest]=rows.map(scoutCardPresentation);
    expect(readConfirmedScout(receipt([{...first,nationalTeamSlug:'bad/path',photoUrl:'https://example.test/x.webp'},...rest]))?.cards[0])
      .toMatchObject({nationalTeamSlug:null,photoUrl:null});
    for(const bad of ['/cards/../x.webp','/cards/%2e%2e/x.webp','/cards/x.webp?q=1','//host/cards/a.webp','/cards/x.svg'])
      expect(safeScoutPortrait(bad)).toBeNull();
  });
  it('still rejects duplicate/unlisted selection or mixed collections',()=>{
    const cards=rows.map(scoutCardPresentation);
    expect(readConfirmedScout(receipt(cards,['b','b']))).toBeNull();
    expect(readConfirmedScout(receipt(cards,['b','f']))).toBeNull();
    expect(readConfirmedScout(receipt([{...cards[0],setKind:'club'},...cards.slice(1)]))).toBeNull();
  });
});
