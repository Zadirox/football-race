/** UI boundary only. Server computes eligibility, locks, revisions, rewards. */
export const MAIN_SLOTS = ['GK', 'DEF', 'MID', 'FWD', 'FLEX'] as const;
export const OUTFIELD_SLOTS = ['DEF', 'MID', 'FWD', 'FLEX'] as const;
export type MainSlot = (typeof MAIN_SLOTS)[number];
export type OutfieldSlot = (typeof OUTFIELD_SLOTS)[number];
export type BenchSlot = 'B1' | 'B2';
export type SelectionSlot = MainSlot | BenchSlot;
export type PlayerRole = Exclude<MainSlot, 'FLEX'>;
export type SquadBenchEntry = { cardId: string | null; target: MainSlot | null };
export type SquadDraft = {
  main: Record<MainSlot, string | null>;
  bench: [SquadBenchEntry, SquadBenchEntry];
  primaryOutfield: [OutfieldSlot, OutfieldSlot];
};
export type SquadCard = {
  instanceId: string;
  /** Stable server-provided player identity to avoid club/national aliases when appropriate. */
  canonicalPlayerId: string;
  playerName: string;
  roleGroup: PlayerRole;
  position?: string | null;
  rating: number;
  photoUrl?: string | null;
  clubName?: string | null;
  nationalTeam?: string | null;
  teamLogo?: string | null;
  rarity: 'common' | 'rare' | 'epic' | 'legend';
  side: 'home' | 'away';
  /** Must be computed using existing match eligibility and ownership checks. */
  eligible: boolean;
  eligibilityReason?: string;
  availability?: 'available' | 'uncertain' | 'unavailable' | 'unknown';
  availabilityNote?: string;
};
export type SquadMatch = {
  matchId: string;
  homeName: string;
  awayName: string;
  homeLogo?: string | null;
  awayLogo?: string | null;
  kickoffUtc: string;
  deadlineUtc: string;
  leagueTitle?: string;
  status: 'NS' | 'LIVE' | 'HT' | 'FT' | 'PST' | 'CANC' | 'ABD';
  locked: boolean;
  paid?: boolean;
};
export type SquadSnapshot = { revision: number; draft: SquadDraft; locked?: boolean };
export type SquadSaveRequest = { matchId: string; expectedRevision: number; requestId: string; draft: SquadDraft };
export type SquadSaveResult = {
  ok: boolean;
  revision: number;
  message: string;
  serverDraft?: SquadDraft;
  /** Explicit conflict if the expected revision differs; locked for deadline. */
  status?: 'saved' | 'conflict' | 'locked' | 'invalid' | 'retry';
};
export type SquadReadResult = SquadSnapshot;
export type SquadProtocolEntry = {
  slot: MainSlot;
  playerName: string;
  replacedPlayerName?: string;
  status: 'pending' | 'evaluated' | 'confirmed' | 'no_points' | 'no_minutes' | 'unused';
  points?: number | null;
  detail?: string;
};
export const SLOT_NAMES: Record<SelectionSlot, string> = {
  GK:'Вратарь', DEF:'Защитник', MID:'Полузащитник', FWD:'Нападающий', FLEX:'Универсал', B1:'Первый запасной', B2:'Второй запасной'
};
export function emptySquad(): SquadDraft {
  return { main: {GK:null, DEF:null, MID:null, FWD:null, FLEX:null}, bench:[{cardId:null,target:null},{cardId:null,target:null}], primaryOutfield:['DEF','MID'] };
}
export function cloneDraft(d: SquadDraft): SquadDraft {
  return {main:{...d.main},bench:[{...d.bench[0]},{...d.bench[1]}],primaryOutfield:[...d.primaryOutfield]};
}
export function draftFingerprint(d: SquadDraft): string {
  return JSON.stringify([MAIN_SLOTS.map(k=>d.main[k]),d.bench.map(b=>[b.cardId,b.target]),[...d.primaryOutfield].sort()]);
}
export function acceptsRole(slot: MainSlot, role: PlayerRole): boolean { return slot==='FLEX' ? role!=='GK' : slot===role; }
export function selectedCard(d: SquadDraft, slot: SelectionSlot): string | null {
  return slot==='B1' ? d.bench[0].cardId : slot==='B2' ? d.bench[1].cardId : d.main[slot];
}
export function availableTargets(d: SquadDraft, card: SquadCard): MainSlot[] {
  return MAIN_SLOTS.filter(s=>d.main[s] && acceptsRole(s,card.roleGroup));
}
export function duplicateCard(d: SquadDraft, slot: SelectionSlot, card: SquadCard, cards: ReadonlyMap<string,SquadCard>): boolean {
  return ([...MAIN_SLOTS,'B1','B2'] as SelectionSlot[]).some(s=>{
    const id=selectedCard(d,s); if(s===slot || !id) return false;
    return id===card.instanceId || cards.get(id)?.canonicalPlayerId===card.canonicalPlayerId;
  });
}
/** Keep every selected outfielder in the full group if there are at most two.
 * When three or four are selected, the full group has two occupied slots. */
export function normalizePrimary(d: SquadDraft): void {
  const prior=d.primaryOutfield.filter((s,i,a)=>OUTFIELD_SLOTS.includes(s)&&a.indexOf(s)===i);
  const occupied=OUTFIELD_SLOTS.filter(s=>d.main[s]!==null);
  const picked=[...new Set([...prior.filter(s=>occupied.includes(s)),...occupied,...OUTFIELD_SLOTS])];
  d.primaryOutfield=[picked[0]!,picked[1]!];
}
export function validateDraft(d: SquadDraft, cards: ReadonlyMap<string,SquadCard>, allowEmptyWithdrawal=false): string[] {
  const errors: string[]=[];
  if(d.primaryOutfield.length!==2 || new Set(d.primaryOutfield).size!==2 || d.primaryOutfield.some(s=>!OUTFIELD_SLOTS.includes(s))) errors.push('Выбери два разных основных полевых слота.');
  const occupied=OUTFIELD_SLOTS.filter(s=>d.main[s]!==null);
  const fullOccupied=d.primaryOutfield.filter(s=>d.main[s]!==null).length;
  if(fullOccupied!==Math.min(2,occupied.length)) errors.push('Полный зачёт должен включать доступные основные полевые позиции.');
  for(const slot of [...MAIN_SLOTS,'B1','B2'] as SelectionSlot[]) {
    const id=selectedCard(d,slot); if(!id){if((slot==='B1'||slot==='B2')&&d.bench[slot==='B1'?0:1].target!==null)errors.push(`${SLOT_NAMES[slot]}: без карточки нельзя назначить замену.`);continue;}
    const c=cards.get(id);
    if(!c || !c.eligible || !c.canonicalPlayerId) {errors.push(`${SLOT_NAMES[slot]}: карточка недоступна.`);continue;}
    if(duplicateCard(d,slot,c,cards)) errors.push(`${SLOT_NAMES[slot]}: футболист уже выбран.`);
    if(slot==='B1' || slot==='B2'){
      const target=d.bench[slot==='B1'?0:1].target;
      if(!target || !d.main[target] || !acceptsRole(target,c.roleGroup)) errors.push(`${SLOT_NAMES[slot]}: укажи подходящую занятую позицию.`);
    } else if(!acceptsRole(slot,c.roleGroup)) errors.push(`${SLOT_NAMES[slot]}: неподходящая позиция.`);
  }
  if(!MAIN_SLOTS.some(s=>d.main[s]) && !allowEmptyWithdrawal) errors.push('Выбери хотя бы одного игрока основы.');
  return [...new Set(errors)];
}
