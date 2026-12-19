import { z } from 'zod';
import { scoutDraftShape } from '@/lib/game/scout-draft-public-shape';
import { scoutOpaqueId as opaque, scoutLabel as label, scoutRoleGroup as roleGroup } from '@/lib/game/scout-draft-receipt-view';

const clues = z.object({ club: label.optional(), league: label.optional(), country: label.optional(), roleGroup }).strict();
const dossier = z.object({ optionKey: opaque, clues: clues.optional() }).strict();
const projection = z.object({
  family: z.literal('scout_draft'),
  collection: z.enum(['club','national']),
  picks: z.union([z.literal(1),z.literal(2)]),
  options: z.array(dossier).min(1).max(5),
});

export function readPublicScoutDraft(value:unknown,level:number){
  const decoded=projection.safeParse(value);
  if(!decoded.success)return null;
  const {collection,picks,options}=decoded.data;
  if(scoutDraftShape(level,options.length)?.picks!==picks ||
      new Set(options.map(x=>x.optionKey)).size!==options.length)return null;
  // A legacy stored identity is always projected by the server, never taken from
  // a raw browser DTO. A partial set is readable but cannot be confirmed.
  const complete=options.every(({clues:c})=>Boolean(c&&(collection==='club'
    ? c.club&&c.league&&!c.country
    : c.country&&!c.club&&!c.league)));
  return {collection,picks,options:options.map(({optionKey,clues})=>({key:optionKey,clues})),complete};
}
