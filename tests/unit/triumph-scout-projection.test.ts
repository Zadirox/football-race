import { describe, expect, it } from 'vitest';
import { buildScoutPresentation, readSavedScoutOffer, readScoutOptions, resolveScoutPickCardIds, scoutCardClues, scoutCardPresentation, scoutOptionKey, type ScoutCardRow } from '@/lib/repo/triumph-scout-projection';

const cards = ['a','b','c','d','e'].map(id => ({
  id, set_id: 'clubs-a', set_kind: 'club', player_name: `Player ${id}`, national_team_id: null,
  national_team_name: null, national_team_slug: null, nationality: 'England', club_id: null,
  club_name: 'Ливерпуль', club_slug: 'liverpool', role_group: 'DEF', position: 'CB', rating: 87,
  photo_url: '/cards/club/player.webp', rarity: 'epic',
} satisfies ScoutCardRow));
const options = cards.map(c => ({cardId:c.id, storedKey:`abcdefghijklmnop${c.id}`}));
const keys = options.map(o => scoutOptionKey('chest1',o,'secret')!);

describe('server scout projection and strict selection', () => {
  it('only exposes approved truthful clues, without portrait, rating or precise position', () => {
    expect(scoutCardClues(cards[0]!)).toEqual({club:'Ливерпуль', league:'Английская Премьер-лига', roleGroup:'DEF'});
    expect(scoutCardClues({...cards[0]!, set_kind:'national', national_team_name:'Англия'})).toEqual({country:'Англия',roleGroup:'DEF'});
    expect(scoutCardClues({...cards[0]!, role_group:'unknown'})).toBeUndefined();
  });

  it('preserves the five-card offer order even if database rows arrive shuffled', () => {
    const order = cards.map(c => c.id);
    expect(buildScoutPresentation('club', order, [...cards].reverse())?.cards.map(c => c.id)).toEqual(order);
    expect(buildScoutPresentation('club', order, cards.slice(0,4))).toBeUndefined();
    expect(buildScoutPresentation('national', order, cards)).toBeUndefined();
    expect(scoutCardPresentation({...cards[0]!, photo_url:'https://example.test/portrait'})?.photoUrl).toBeNull();
    expect(scoutCardPresentation(cards[0]!)).toMatchObject({position:'CB', rating:87, rarity:'epic', photoUrl:cards[0]!.photo_url});
  });

  it('chooses 2 and 5, and rejects incomplete, wrong, repeated, mixed and extra keys', () => {
    const choose = (modern: string[], legacy: string[] = []) => resolveScoutPickCardIds(options,'chest1',modern,legacy,2,'secret');
    expect(choose([keys[1]!, keys[4]!])).toEqual(['b','e']);
    expect(choose([], ['b','e'])).toEqual(['b','e']);
    for (const invalid of [[keys[1]!],['bad',keys[1]!],[keys[1]!,keys[1]!],['b',keys[4]!],[keys[0]!,keys[1]!,keys[4]!]]) {
      expect(() => choose(invalid)).toThrow();
    }
    expect(() => choose([keys[1]!, keys[4]!], ['b','e'])).toThrow();
    expect(() => choose([], ['b','b'])).toThrow();
    const foreign = scoutOptionKey('chest2',{cardId:'a'},'secret')!;
    expect(() => choose([foreign, keys[1]!])).toThrow();
  });

  it('keeps old offers usable with stable per-chest keys, without directly exposing card IDs', () => {
    const old = readScoutOptions([{cardId:'a', playerName:'private'}, {cardId:'b'}]);
    const key = scoutOptionKey('chest1',old[0]!,'secret')!;
    expect(scoutOptionKey('chest1',old[0]!,'secret')).toEqual(key);
    expect(scoutOptionKey('chest2',old[0]!,'secret')).not.toEqual(key);
    expect(scoutOptionKey('chest1',old[0]!)).toBeNull();
    expect(resolveScoutPickCardIds(old,'chest1',[key],[],1,'secret')).toEqual(['a']);
    expect(resolveScoutPickCardIds(old,'chest1',[],['a'],1)).toEqual(['a']);
  });
});

describe('restoring legacy saved offers without changing their pool', () => {
  const ids = Array.from({length:5}, (_,i)=>`a0000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
  const offer = {family:'scout_draft', collection:'national', pickCount:2,
    cards:ids.map(cardId=>({cardId,playerName:'not public'}))};
  it('uses the five committed IDs in order, not a new random pool', () => {
    const saved=readSavedScoutOffer(offer,4);
    expect(saved).toMatchObject({legacy:true,picks:2,collection:'national'});
    expect(saved?.options).toEqual(ids.map(cardId=>({cardId,storedKey:undefined})));
    const publicKeys=saved?.options.map(o=>scoutOptionKey('chest',o,'local-secret')!);
    expect(publicKeys?.some(x=>ids.includes(x))).toBe(false);
    expect(resolveScoutPickCardIds(saved!.options,'chest',[publicKeys![1]!,publicKeys![4]!],[],2,'local-secret'))
      .toEqual([ids[1],ids[4]]);
  });
  it('does not silently replace an explicit invalid list or invent picks', () => {
    expect(readSavedScoutOffer({...offer,options:[]},4)).toBeNull();
    expect(readSavedScoutOffer({...offer,pickCount:1},4)).toBeNull();
    expect(readSavedScoutOffer({...offer,cards:[...offer.cards.slice(0,4),offer.cards[0]]},4)).toBeNull();
    expect(readSavedScoutOffer({...offer,cards:[{cardId:'not-a-catalogue-id'},...offer.cards.slice(1)]},4)).toBeNull();
  });
});
