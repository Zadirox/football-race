import Link from 'next/link';
import { Panel, Notice } from '@/components/ui/Panel';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase, serverEnv } from '@/lib/env';
import {
  CLUB_CARD_SET_ID,
  NATIONAL_CARD_SET_ID,
  getCollectionProgresses,
  listCollection,
  listUnopenedPacks,
} from '@/lib/repo/cards';
import { CollectionClient } from './CollectionClient';

async function getActiveSeasonId(): Promise<string | null> {
  try {
    const rows = await db()<{ id: string }[]>`
      select id
        from seasons
       where status = 'active'
       order by starts_on desc
       limit 1
    `;
    return rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

export default async function CollectionPage() {
  const { cardsEnabled } = serverEnv();
  if (!cardsEnabled) {
    return (
      <Panel title="РљРѕР»Р»РµРєС†РёСЏ" subtitle="РљР°СЂС‚РѕС‡РєРё РёРіСЂРѕРєРѕРІ СЃР±РѕСЂРЅС‹С… Рё РїР°РєРё." size="wide">
        <Notice>Р Р°Р·РґРµР» РєР°СЂС‚РѕС‡РµРє Рё РїР°РєРѕРІ РІСЂРµРјРµРЅРЅРѕ СЃРєСЂС‹С‚. РЎРєРѕСЂРѕ РІРµСЂРЅС‘С‚СЃСЏ.</Notice>
      </Panel>
    );
  }

  if (!hasDatabase()) {
    return (
      <Panel title="РљРѕР»Р»РµРєС†РёСЏ" subtitle="РљР°СЂС‚РѕС‡РєРё РёРіСЂРѕРєРѕРІ СЃР±РѕСЂРЅС‹С… Рё РїР°РєРё." size="wide">
        <Notice>Р”РµРјРѕ-СЂРµР¶РёРј: Р±Р°Р·Р° РЅРµ РїРѕРґРєР»СЋС‡РµРЅР°, РєРѕР»Р»РµРєС†РёСЏ Рё РїР°РєРё РЅРµРґРѕСЃС‚СѓРїРЅС‹.</Notice>
      </Panel>
    );
  }

  const viewer = await getViewer();
  const profileId = viewer?.profileId ?? null;
  const seasonId = await getActiveSeasonId();

  if (!profileId || !seasonId) {
    return (
      <Panel title="РљРѕР»Р»РµРєС†РёСЏ" subtitle="РљР°СЂС‚РѕС‡РєРё РёРіСЂРѕРєРѕРІ СЃР±РѕСЂРЅС‹С… Рё РїР°РєРё." size="wide">
        <Notice tone="info">Р’РѕР№РґРёС‚Рµ РІ Р°РєРєР°СѓРЅС‚ Рё СѓР±РµРґРёС‚РµСЃСЊ, С‡С‚Рѕ СЃРµР·РѕРЅ Р°РєС‚РёРІРµРЅ, С‡С‚РѕР±С‹ РІРёРґРµС‚СЊ СЃРІРѕРё РїР°РєРё Рё РєРѕР»Р»РµРєС†РёСЋ.</Notice>
        <div style={{ marginTop: 12 }}>
          <Link href="/login" className="btn btn--primary">Р’РѕР№С‚Рё</Link>
        </div>
      </Panel>
    );
  }

  try {
    const [packs, cards, progresses] = await Promise.all([
      listUnopenedPacks(profileId, seasonId),
      listCollection(profileId, seasonId),
      getCollectionProgresses(profileId, seasonId, [NATIONAL_CARD_SET_ID, CLUB_CARD_SET_ID]),
    ]);

    return (
      <Panel
        title="РљРѕР»Р»РµРєС†РёСЏ"
        subtitle="РћС‚РєСЂС‹РІР°Р№С‚Рµ РїР°РєРµС‚С‹ Рё РїРѕРїРѕР»РЅСЏР№С‚Рµ РєР°СЂС‚РѕС‡РєРё Р»СЋР±РёРјС‹С… РёРіСЂРѕРєРѕРІ."
        size="wide"
      >
        <CollectionClient packs={packs} cards={cards} progresses={progresses} />
      </Panel>
    );
  } catch {
    return (
      <Panel title="РљРѕР»Р»РµРєС†РёСЏ" subtitle="РћС‚РєСЂС‹РІР°Р№С‚Рµ РїР°РєРµС‚С‹ Рё РїРѕРїРѕР»РЅСЏР№С‚Рµ РєР°СЂС‚РѕС‡РєРё Р»СЋР±РёРјС‹С… РёРіСЂРѕРєРѕРІ." size="wide">
        <Notice tone="danger">РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ РєРѕР»Р»РµРєС†РёСЋ. РџРѕРїСЂРѕР±СѓР№С‚Рµ РѕР±РЅРѕРІРёС‚СЊ СЃС‚СЂР°РЅРёС†Сѓ.</Notice>
      </Panel>
    );
  }
}
