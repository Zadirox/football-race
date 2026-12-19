import { DICE_SIDES, type DiceTier } from './dice';
import { TACTICAL_ITEMS, type TacticalItem } from './tactical-inventory';
import type { WinterRewardArtDivision } from './winter-approved-art';

export type RewardContentRow = Readonly<{ key: string; label: string; note?: string }>;
export type TacticalRewardRow = Readonly<{ item: TacticalItem; count: number }>;
export type RacerRewardRow = Readonly<{ tier: DiceTier; count: number }>;
export type DraftRewardPlayer = Readonly<{ id: string; title: string; subtitle?: string; imageSrc?: string }>;

type RewardPayload = {
  promotion: Readonly<{ kind: 'promotion'; division: WinterRewardArtDivision; rows: readonly RewardContentRow[] }>;
  briefcase: Readonly<{ kind: 'briefcase'; division: WinterRewardArtDivision; rows: readonly RewardContentRow[] }>;
  tactical: Readonly<{ kind: 'tactical'; items: readonly TacticalRewardRow[] }>;
  draft: Readonly<{ kind: 'draft'; selected: DraftRewardPlayer }>;
  identity: Readonly<{ kind: 'identity'; cosmeticId: string }>;
  racer: Readonly<{ kind: 'racer'; dice: readonly RacerRewardRow[] }>;
};
export type WinterRewardKind = keyof RewardPayload;
export type ConfirmedWinterRewardReceipt<K extends WinterRewardKind = WinterRewardKind> =
  Readonly<{ source: 'server-confirmed'; receiptId: string } & RewardPayload[K]>;

const divisions = ['professional', 'master', 'elite', 'legend'] as const;
const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const label = (value: unknown, max = 240): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const owns = <T extends object>(record: T, key: unknown): key is keyof T =>
  typeof key === 'string' && Object.hasOwn(record, key);
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const unique = <T>(rows: readonly T[], key: (row: T) => string) =>
  new Set(rows.map(key)).size === rows.length;

export type WinterRewardViewState<K extends WinterRewardKind = WinterRewardKind> =
  | { phase: 'idle' | 'pending' }
  | { phase: 'unavailable' | 'error'; message: string }
  | { phase: 'confirmed'; receipt: ConfirmedWinterRewardReceipt<K> };

/**
 * Proposed presentation adapter, not an API or a proof of authorization.
 * Call after verifying ownership and event identity through the existing trusted
 * host. Never pass local fixtures through this decoder or call any action to replay.
 */
export function readConfirmedWinterReward<K extends WinterRewardKind>(
  raw: unknown, expected: { kind: K; receiptId: string },
): ConfirmedWinterRewardReceipt<K> | null;
export function readConfirmedWinterReward(
  raw: unknown, expected: { kind: WinterRewardKind; receiptId: string },
): ConfirmedWinterRewardReceipt | null {
  if (!object(raw) || raw.source !== 'server-confirmed' || raw.kind !== expected.kind ||
    !label(raw.receiptId, 120) || raw.receiptId !== expected.receiptId) return null;
  let payload: RewardPayload[WinterRewardKind];
  switch (raw.kind) {
    case 'promotion':
    case 'briefcase': {
      const division = divisions.find((candidate) => candidate === raw.division);
      if (!division || !Array.isArray(raw.rows) || raw.rows.length > 200) return null;
      const rows: RewardContentRow[] = [];
      for (const row of raw.rows) {
        if (!object(row) || !label(row.key, 120) || !label(row.label) || (row.note !== undefined && !label(row.note, 360))) return null;
        rows.push({ key: row.key, label: row.label, note: row.note });
      }
      if (!unique(rows, row => row.key)) return null;
      payload = { kind: raw.kind, division, rows };
      break;
    }
    case 'tactical': {
      if (!Array.isArray(raw.items) || !raw.items.length || raw.items.length > Object.keys(TACTICAL_ITEMS).length) return null;
      const items: TacticalRewardRow[] = [];
      for (const row of raw.items) {
        if (!object(row) || !owns(TACTICAL_ITEMS, row.item) || !count(row.count)) return null;
        items.push({ item: row.item, count: row.count });
      }
      if (!unique(items, row => row.item)) return null;
      payload = { kind: 'tactical', items };
      break;
    }
    case 'draft': {
      const selected = raw.selected;
      if (!object(selected) || !label(selected.id, 120) || !label(selected.title) ||
          (selected.subtitle !== undefined && !label(selected.subtitle, 360)) ||
          (selected.imageSrc !== undefined && (!label(selected.imageSrc, 300) ||
            !/^\/(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]+$/.test(selected.imageSrc) ||
            selected.imageSrc.split('/').some(part => part === '.' || part === '..')))) return null;
      payload = { kind: 'draft', selected: { id: selected.id, title: selected.title, subtitle: selected.subtitle, imageSrc: selected.imageSrc } };
      break;
    }
    case 'identity':
      if (!label(raw.cosmeticId, 120)) return null;
      payload = { kind: 'identity', cosmeticId: raw.cosmeticId };
      break;
    case 'racer': {
      if (!Array.isArray(raw.dice) || !raw.dice.length || raw.dice.length > Object.keys(DICE_SIDES).length) return null;
      const dice: RacerRewardRow[] = [];
      for (const row of raw.dice) {
        if (!object(row) || !owns(DICE_SIDES, row.tier) || !count(row.count)) return null;
        dice.push({ tier: row.tier, count: row.count });
      }
      if (!unique(dice, row => row.tier)) return null;
      payload = { kind: 'racer', dice };
      break;
    }
    default: return null;
  }
  return { source: 'server-confirmed', receiptId: raw.receiptId, ...payload };
}
