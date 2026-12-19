'use client';

import Link from 'next/link';
import { MapDockIcon } from '@/components/map/MapUtilityDock';
import styles from '@/components/map/map-utility-dock.module.css';
import type { WinterEquipmentSnapshot } from '@/lib/game/winter-equipment-contract';
import type { WinterMapCosmeticLoadout } from '@/lib/game/winter-cosmetics-map';

/** The map has one quiet doorway; ownership and equipment are managed on the dedicated page. */
export function WinterCollectionEntry({ equipment }: {
  muted: boolean; equipment?: WinterEquipmentSnapshot; observedLoadout?: WinterMapCosmeticLoadout; exclusiveAura?: boolean;
}) {
  if (!equipment) return null;
  return <Link className={styles.action} href="/personalization" prefetch={false}><MapDockIcon kind="wardrobe"/><span>Персонализация</span></Link>;
}
