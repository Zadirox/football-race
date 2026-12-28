import { ChristmasEquipmentPanel } from '@/components/art12/ChristmasEquipmentPanel';
import { getMyChristmasEquipmentAction } from '@/lib/actions/secret-wish-equipment';
import { Panel, Notice } from '@/components/ui/Panel';
import { getMyWinterEquipmentAction } from '@/lib/actions/winter-cosmetics';
import { serverEnv } from '@/lib/env';
import { projectOwnedCollection } from '@/components/winter-identity/collection-catalog.server';
import { PersonalizationClient } from './PersonalizationClient';
import styles from '@/components/winter-identity/winter-equipment-collection.module.css';

export const dynamic = 'force-dynamic';

export default async function PersonalizationPage() {
  const { winterCosmeticsEnabled } = serverEnv();

  if (!winterCosmeticsEnabled) {
    return (
      <Panel title="Персонализация" subtitle="Коллекция индивидуальности.">
        <Notice>Персонализация временно недоступна.</Notice>
      </Panel>
    );
  }

  const [state,christmas]=await Promise.all([getMyWinterEquipmentAction(),getMyChristmasEquipmentAction()]);
  if (!state.ok) {
    return (
      <Panel title="Персонализация" subtitle="Коллекция индивидуальности.">
        <Notice tone="info">{state.code === 'AUTH_REQUIRED' ? 'Войдите, чтобы открыть персонализацию.' : state.message}</Notice>
      </Panel>
    );
  }

  return <main className={styles.pageScroll}><PersonalizationClient snapshot={state.snapshot} catalog={projectOwnedCollection(state.snapshot)} />{christmas&&<ChristmasEquipmentPanel initial={christmas}/>}</main>;
}
