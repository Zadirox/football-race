'use client';

import { useCallback, useRef, useState } from 'react';
import { WinterEquipmentCollection } from '@/components/winter-identity/WinterEquipmentCollection';
import type { WinterEquipmentIntent, WinterEquipmentSnapshot, WinterEquipmentTransport } from '@/lib/game/winter-equipment-contract';
import { winterEquipmentIntent } from '@/lib/game/winter-equipment-contract';

import type { CollectionItem } from '@/components/winter-identity/owned-collection-view';

export function WinterEquipmentLab({fixture, catalog, showQaCatalog}: {
  fixture: WinterEquipmentSnapshot; catalog: readonly CollectionItem[]; showQaCatalog: boolean;
}) {
  const working = useRef(fixture);
  const number = useRef(0);
  const reject = useRef(false);
  const [rejected, setRejected] = useState(false);

  const submit: WinterEquipmentTransport = useCallback(async (intent: WinterEquipmentIntent) => {
    const current = working.current;
    const valid = winterEquipmentIntent(current, intent.itemId, intent.op);
    if (reject.current || !valid || valid.revision !== intent.revision || valid.slot !== intent.slot) {
      return { source: 'local-preview', kind: 'rejected', message: 'Макет отказа: слот не изменён.' };
    }
    const next: WinterEquipmentSnapshot = {
      revision: `local-example-${++number.current}`, ownedIds: current.ownedIds,
      active: { ...current.active, [intent.slot]: intent.op === 'equip' ? intent.itemId : null },
    };
    working.current = next;
    return { source: 'local-preview', kind: 'accepted', snapshot: next };
  }, []);

  return <main>
    <div style={{padding: '.8rem 1rem', display:'flex', alignItems:'center', flexWrap:'wrap', gap:'1rem'}}>
      <a href="/winter-master-qa">← К проверке Master</a>
      <a href="/winter-master-qa/tactics/inventory">Локальный макет инвентаря тактики</a>
      <a href="/winter-master-qa/equipment?collection=empty">Пустая коллекция</a>
      <a href="/winter-master-qa/equipment?collection=partial">Частичная коллекция</a>
      <a href="/winter-master-qa/equipment?collection=full">Полная коллекция</a>
      <label style={{minHeight:'44px',display:'inline-flex',alignItems:'center',gap:'.4rem'}}>
        <input type="checkbox" checked={rejected} onChange={(event) => {
          reject.current = event.currentTarget.checked;
          setRejected(event.currentTarget.checked);
        }} /> Проверить отказ
      </label>
    </div>
    <WinterEquipmentCollection snapshot={fixture} catalog={catalog} showQaCatalog={showQaCatalog} source="local-preview" submit={submit} muted />
  </main>;
}
