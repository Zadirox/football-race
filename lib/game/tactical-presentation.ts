import type { TacticalItem } from './tactical-inventory';

/** These values are displayed, never used to validate or apply an effect. */
export type TacticalTarget = Readonly<{
  token: string;
  label: string;
  detail?: string;
}>;
export type TacticalAvailability =
  | { kind: 'unavailable'; message: string }
  | { kind: 'ready'; confirmation: string }
  | { kind: 'target'; confirmation: string; legend: string; options: readonly TacticalTarget[] };
export type TacticalPresentation = Readonly<{
  source: 'local-preview' | 'server';
  sequences: Readonly<Record<TacticalItem, TacticalAvailability>>;
}>;

export type TacticalPresentationIntent = Readonly<{
  item: TacticalItem;
  targetToken?: string;
}>;

type TacticalNotice = { audience: 'viewer'; title: string; text: string };
export type TacticalPresentationReceipt = Readonly<{
  source: 'local-preview' | 'server';
  eventId: string;
  item: TacticalItem;
  kind: 'played' | 'rejected';
  heading: string;
  detail: string;
  notice?: TacticalNotice;
}>;

/** UI projection check; a server must independently check ownership, state and rules. */
export function presentableIntent(item: TacticalItem, availability: TacticalAvailability, targetToken: string): TacticalPresentationIntent | null {
  if (availability.kind === 'unavailable') return null;
  if (availability.kind === 'ready') return { item };
  if (!availability.options.some(option => option.token === targetToken)) return null;
  return { item, targetToken };
}

export function acceptsTacticalReceipt(intent: TacticalPresentationIntent, view: TacticalPresentation, receipt: TacticalPresentationReceipt) {
  return view.source === receipt.source && intent.item === receipt.item && receipt.eventId.trim().length > 0;
}
