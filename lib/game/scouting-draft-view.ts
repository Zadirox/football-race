import { z } from 'zod';
import type { CardTemplateView } from '@/lib/types';

const opaque = z.string().regex(/^[A-Za-z0-9_-]{1,120}$/);
const token = z.string().trim().min(1).max(64);
const roleGroup = z.enum(['GK','DEF','MID','FWD']);
const clues = z.object({ club: token, league: token, roleGroup }).strict();
const teaser = z.object({ slotId: opaque, clues }).strict();
const card = z.object({
  id: opaque, setId: opaque, playerName: token, nationalTeam: token,
  nationalTeamSlug: opaque.nullish(), clubId: opaque.nullish(), clubName: token,
  setKind: z.literal('club'), roleGroup,
  position: token.nullable(), rarity: z.enum(['common','rare','epic','legend']),
  rating: z.number().int().min(1).max(99),
  photoUrl: z.string().max(260).regex(/^\/cards\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g)$/i).nullable(),
}).strict() satisfies z.ZodType<CardTemplateView>;

const shown = z.object({ slotId: opaque, card }).strict();
const sealed = z.object({
  phase: z.literal('sealed'), draftId: opaque, revision: z.number().int().nonnegative(),
  slots: z.tuple([teaser,teaser,teaser]),
}).strict();
const resolved = z.object({
  phase: z.literal('revealed'), draftId: opaque, revision: z.number().int().nonnegative(),
  selectedSlotId: opaque, receiptId: opaque, awardInstanceId: opaque, slots: z.tuple([shown,shown,shown]),
}).strict();
const contract = z.discriminatedUnion('phase', [sealed,resolved]);

export type DraftSealed = z.infer<typeof sealed>;
export type DraftRevealed = z.infer<typeof resolved>;
export type DraftPresentation = DraftSealed | DraftRevealed;
export type ChooseScoutingSlot = Readonly<{ draftId: string; revision: number; slotId: string; requestId: string }>;
export type ChooseScoutingReply = { ok: true; reveal: unknown } | { ok: false };

export function readScoutingDraft(raw: unknown, draftId?: string): DraftPresentation | null {
  const shape = contract.safeParse(raw);
  if (!shape.success) return null;
  const draft = shape.data;
  if ((draftId && draft.draftId !== draftId) || new Set(draft.slots.map(slot=>slot.slotId)).size !== 3) return null;
  if (draft.phase === 'revealed' &&
      (!draft.slots.some(slot=>slot.slotId===draft.selectedSlotId) || new Set(draft.slots.map(slot=>slot.card.id)).size!==3)) return null;
  return draft;
}

/** Present only a response tied to the same ordered offer; never replace ownership locally. */
export function readScoutingOutcome(raw: unknown, offer: DraftSealed): DraftRevealed | null {
  const incoming = readScoutingDraft(raw,offer.draftId);
  return incoming?.phase === 'revealed' && incoming.revision > offer.revision &&
    incoming.slots.every((slot,i)=>{
      const offered = offer.slots[i];
      return slot.slotId===offered?.slotId && slot.card.clubName===offered.clues.club &&
        slot.card.roleGroup===offered.clues.roleGroup;
    }) ? incoming : null;
}
