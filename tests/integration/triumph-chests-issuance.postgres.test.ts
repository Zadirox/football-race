import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres from 'postgres';
import {
  selectTriumphChestFamily,
  confirmTriumphChestScoutDraft,
  resolveTriumphChestCaseCollectionChoice,
  registerPromotionChestRight,
  ensurePromotionChestAvailable,
  getOwnTriumphChestResult,
  applyTacticalPendingDelivery,
  listTriumphChestFamilyOptions,
  advanceEarnedTriumphQueueForProfile,
} from '@/lib/repo/triumph-chests';
import { consumeTacticalItem } from '@/lib/repo/tactical-applications';
import { grantNationalPack, openPackGrant } from '@/lib/repo/cards';
import { TRIUMPH_CHEST_CONFIG } from '@/lib/game/triumph-chests';
import { grantMandatoryCosmeticBonus } from '@/lib/repo/winter-cosmetics';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

function seqRandom(values: number[]) {
  let i = 0;
  return () => {
    const v = values[Math.min(i, values.length - 1)] ?? 0;
    i++;
    return v;
  };
}

test.skipIf(!connection)('Stage 04.2.2: triumph chest server discrepancies fixed (targeted)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 8 });

  const seasonId = randomUUID();
  const profileId = randomUUID();
  const otherProfile = randomUUID();

  async function seedPlayer(pid: string, position = 81) {
    await sql`insert into auth.users (id) values (${pid}) on conflict do nothing`;
    await sql`insert into public.profiles (id, nickname) values (${pid}, ${'S422-' + pid.slice(0, 8)}) on conflict (id) do nothing`;
    await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${pid}, ${position}, true) on conflict do nothing`;
  }
  async function seedChapterEntry(pid: string, chapter: number) {
    await sql`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${seasonId}, ${pid}, ${chapter}) on conflict do nothing`;
  }
  async function makePromotionChest(pid: string, chapter: number) {
    return sql.begin((tx) => registerPromotionChestRight(tx, { seasonId, profileId: pid, chapter, makeAvailable: true }));
  }
  async function seedCards() {
    const nationalIds: string[] = [];
    const sets = await sql<{ id: string; kind: string }[]>`select id, kind from public.card_sets where is_active = true`;
    for (const set of sets) {
      for (const rarity of ['common','rare','epic','legend'] as const) {
        for (let i = 0; i < 6; i++) {
          const cid = randomUUID();
          if (set.kind === 'national') nationalIds.push(cid);
          await sql`insert into public.cards (id, set_id, player_name, rarity, trigger_action, points_on_trigger, nationality, club_name, role_group, position, rating)
                    values (${cid}, ${set.id}, ${`${set.kind}-${rarity}-${i}-${cid.slice(0,4)}`}, ${rarity}, ${'goal'}, ${1}, ${'Англия'}, ${'Ливерпуль'}, ${'DEF'}, ${'CB'}, ${81})`;
        }
      }
    }
    return nationalIds;
  }

  try {
    await sql.begin(async (tx) => {
      await tx`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
               values (${seasonId}, ${seasonId}, 'S422', current_date, current_date, 1, 'large-season-v1', 'active')`;
    });
    const nationalFixtureIds = await seedCards();
    await seedPlayer(profileId, 81);
    await seedPlayer(otherProfile, 81);
    for (const ch of [2,3,4,5]) await seedChapterEntry(profileId, ch);
    await seedChapterEntry(otherProfile, 2);
    await seedChapterEntry(otherProfile, 3);

    // ---- Racer pack (regression / level I) ----
    const racerChest = await makePromotionChest(profileId, 2);
    const r1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: racerChest.id, profileId, family: 'racer_pack' }));
    assert.equal(r1.state, 'completed');
    assert.equal(r1.receipt?.family, 'racer_pack');
    const diceRows = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${profileId} and source='event'`;
    assert.equal(diceRows[0]?.n, 1); // I => 1 gold
    const r1b = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: racerChest.id, profileId, family: 'racer_pack' }));
    assert.equal(r1b.receipt?.details?.diceCount, 1);
    const diceRows2 = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${profileId} and source='event'`;
    assert.equal(diceRows2[0]?.n, 1);

    // ---- Promotion pack (level II, choose national) - GRANTED, NOT OPENED (04.2.2) ----
    const promoChest = await makePromotionChest(profileId, 3); // level II
    const p1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: promoChest.id, profileId, family: 'promotion_pack', collection: 'national' }));
    assert.equal(p1.state, 'completed');
    const promoGrantId = (p1.receipt?.details as any)?.pack?.grantId;
    assert.ok(promoGrantId);
    const grantRow = await sql<any[]>`select * from public.pack_grants where id=${promoGrantId}`;
    assert.equal(grantRow[0]?.source, 'triumph_chest');
    assert.equal(grantRow[0]?.triumph_chest_id, promoChest.id);
    assert.deepEqual(grantRow[0]?.odds_override, { common: 3000, rare: 4000, epic: 2300, legend: 700 });
    assert.equal(grantRow[0]?.cards_count_override, 1);
    assert.equal(grantRow[0]?.opened_at, null); // NOT auto-opened
    const promoOpenings = await sql<{ n: number }[]>`select count(*)::int as n from public.pack_openings where pack_grant_id=${promoGrantId}`;
    assert.equal(promoOpenings[0]?.n, 0);
    // idempotent
    await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: promoChest.id, profileId, family: 'promotion_pack', collection: 'national' }));
    const grantsCount = await sql<{ n: number }[]>`select count(*)::int as n from public.pack_grants where triumph_chest_id=${promoChest.id}`;
    assert.equal(grantsCount[0]?.n, 1);
    // can be opened later via normal interface
    const openedLater = await openPackGrant({ grantId: promoGrantId, profileId, seasonId }, sql as any);
    assert.equal(openedLater.grantId, promoGrantId);
    assert.equal(openedLater.cards.length, 1);
    const promoCards = await sql<{ n: number }[]>`select count(*)::int as n from public.pack_opening_cards poc join public.pack_openings po on po.id=poc.opening_id where po.pack_grant_id=${promoGrantId}`;
    assert.equal(promoCards[0]?.n, 1);

    // ---- Tactical set (level III => 2 items) ----
    const tacChest = await makePromotionChest(profileId, 4); // level III
    const t1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: tacChest.id, profileId, family: 'tactical_set', random: () => 0 }));
    assert.equal(t1.state, 'completed');
    const tacItems = await sql<any[]>`select item from public.season_tactical_items where season_id=${seasonId} and profile_id=${profileId} order by slot`;
    assert.equal(tacItems.length, 2);
    assert.ok(tacItems.every((r: any) => r.item === 'shield'));

    // ---- Tactical overflow queue (unchanged) ----
    const pFull = randomUUID();
    await seedPlayer(pFull, 81);
    for (const ch of [2,3,4,5]) await seedChapterEntry(pFull, ch);
    const items = ['shield','shield','second-chance','second-chance','cleanse'] as const;
    for (let i=0;i<items.length;i++) {
      const item = items[i]!;
      const copy = (item === 'shield' || item === 'second-chance') ? ((i===0||i===2) ? 1 : 2) : 1;
      await sql`insert into public.season_tactical_items (season_id, profile_id, slot, item, copy) values (${seasonId}, ${pFull}, ${i+1}, ${item}, ${copy})`;
    }
    const tacOverflowChest = await makePromotionChest(pFull, 2);
    const tOv = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: tacOverflowChest.id, profileId: pFull, family: 'tactical_set', random: () => 0.95 }));
    assert.equal(tOv.state, 'completed');
    const pending = await sql<any[]>`select * from public.season_tactical_pending where season_id=${seasonId} and profile_id=${pFull} and status='pending'`;
    assert.equal(pending.length, 1);
    await sql`delete from public.season_tactical_items where season_id=${seasonId} and profile_id=${pFull} and slot=5`;
    const delivered = await sql.begin((tx) => applyTacticalPendingDelivery(tx, { seasonId, profileId: pFull, now: new Date('2026-01-02T00:00:00Z') }));
    assert.equal(delivered.delivered.length, 1);
    // Keep shield copy 2 in slot 2; consuming copy 1 must reuse that index, not try copy 2 again.
    const queuedAt = new Date();
    const [queuedShield] = await sql<{ id: string }[]>`
      insert into public.season_tactical_pending (season_id,profile_id,item,source_chest_id,created_at,deliver_after)
      values (${seasonId},${pFull},'shield',${tacOverflowChest.id},${queuedAt.toISOString()},${queuedAt.toISOString()}) returning id`;
    assert(queuedShield);
    const removed = await sql.begin((tx) => consumeTacticalItem(tx, { seasonId, profileId: pFull, item: 'shield', now: queuedAt }));
    assert.equal(removed.copy, 1);
    const shields = await sql`select slot,copy from public.season_tactical_items where season_id=${seasonId} and profile_id=${pFull} and item='shield' order by slot`;
    assert.deepEqual(Array.from(shields), [{ slot: 1, copy: 1 }, { slot: 2, copy: 2 }]);
    const [matchedQueue] = await sql`select status,delivered_slot from public.season_tactical_pending where id=${queuedShield.id}`;
    assert.deepEqual(matchedQueue, { status: 'delivered', delivered_slot: 1 });
    const once = await sql.begin((tx) => applyTacticalPendingDelivery(tx, { seasonId, profileId: pFull, now: queuedAt }));
    assert.deepEqual(once.delivered, []);

    // ---- Scout admission: a pre-imported promotion chest is not the chapter right ----
    const [missingChapterChest] = await sql<{id:string}[]>`
      insert into public.triumph_chests (season_id,profile_id,source_kind,source_event_id,chapter,level_earned,level_final,rules_version,status,available_at)
      values (${seasonId},${otherProfile},'promotion','chapter:4',4,3,3,'triumph-v1','available',now()) returning id`;
    assert(missingChapterChest);
    const missingChoice = await sql.begin(tx => listTriumphChestFamilyOptions(tx,{chestId:missingChapterChest.id,profileId:otherProfile}));
    const blockedDraft = missingChoice.options.find(o => o.family==='scout_draft');
    assert.equal(blockedDraft?.available,false);
    assert.equal(blockedDraft?.reasonCode,'promotion_right_missing');
    assert.deepEqual(blockedDraft?.allowedCollections,[]);
    await assert.rejects(() => sql.begin(tx => selectTriumphChestFamily(tx,{
      chestId:missingChapterChest.id,profileId:otherProfile,family:'scout_draft',collection:'club',
    })), (e: any) => e?.code === 'DRAFT_RIGHT_UNAVAILABLE');
    const beforeRetry = await getOwnTriumphChestResult(sql,otherProfile,missingChapterChest.id);
    assert.equal(beforeRetry?.chest.status,'available');
    assert.equal(beforeRetry?.pending,null);
    assert.equal(beforeRetry?.receipt,null);
    const [missingWrites] = await sql<{transitions:number;claims:number}[]>`
      select (select count(*)::int from public.triumph_chest_transitions where chest_id=${missingChapterChest.id}) as transitions,
        (select count(*)::int from public.season_promotion_claims where season_id=${seasonId} and profile_id=${otherProfile} and chapter=4) as claims`;
    assert.deepEqual(missingWrites,{transitions:0,claims:0});
    await assert.rejects(() => sql.begin(tx => confirmTriumphChestScoutDraft(tx,{
      chestId:missingChapterChest.id,profileId:otherProfile,pickOptionKeys:[randomUUID()],
    })), (e:any) => e?.code === 'DRAFT_STATE_STALE');

    // ---- Scout draft (level IV => pick 2 of 5) with collection choice (04.2.2) ----
    const scoutChest = await makePromotionChest(profileId, 5);
    // National templates are global across seasons. Reject contamination from
    // earlier suites by making all non-fixture templates owned by this player.
    await sql`
      insert into public.card_instances (season_id, owner_id, card_id, obtained_from)
      select ${seasonId}, ${profileId}, c.id, 'reward'
      from public.cards c join public.card_sets cs on cs.id=c.set_id
      where cs.is_active=true and cs.kind='national' and not(c.id=any(${sql.array(nationalFixtureIds)}::uuid[]))
        and not exists (select 1 from public.card_instances ci where ci.season_id=${seasonId} and ci.owner_id=${profileId} and ci.card_id=c.id)`;
    // missing collection rejected
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: scoutChest.id, profileId, family: 'scout_draft', random: seqRandom([0]) })), (e: any) => e?.code === 'INVALID_INPUT');
    const s1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: scoutChest.id, profileId, family: 'scout_draft', collection: 'national', random: seqRandom([0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9]) }));
    assert.equal(s1.state, 'pending_choice');
    const offer = (s1.pending as any);
    assert.equal(offer.collection, 'national');
    assert.equal(offer.picks, 2);
    assert.equal(offer.options.length, 5);
    // re-entry / repeat request must NOT change collection or reroll pool
    const s1b = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: scoutChest.id, profileId, family: 'scout_draft', collection: 'club', random: seqRandom([0.9,0.8,0.7,0.6,0.5]) }));
    assert.equal(s1b.state, 'pending_choice');
    const offerB = (s1b.pending as any);
    assert.equal(offerB.collection, 'national');
    assert.deepEqual(offerB.options, offer.options);
    assert.equal(new Set(offer.options.map((o: any) => o.optionKey)).size, 5);
    for (const option of offer.options) {
      assert.deepEqual(option.clues, { country: 'Англия', roleGroup: 'DEF' });
      assert.deepEqual(Object.keys(option).sort(), ['clues','optionKey']);
    }
    const [persisted] = await sql<{ offer: { options: {cardId:string}[] } }[]>`
      select offer from public.triumph_chests where id=${scoutChest.id}`;
    const before = await getOwnTriumphChestResult(sql, profileId, scoutChest.id);
    assert.deepEqual((before?.pending as any).options, offer.options);
    const order = persisted!.offer.options.map(o => o.cardId);
    assert(order.every(id => nationalFixtureIds.includes(id)));
    const wanted = [order[1]!, order[4]!];
    const key2 = offer.options[1].optionKey;
    const key5 = offer.options[4].optionKey;
    const confirm = (pickOptionKeys: string[], pickCardIds?: string[]) =>
      sql.begin(tx => confirmTriumphChestScoutDraft(tx, { chestId: scoutChest.id, profileId, pickOptionKeys, pickCardIds }));
    for (const keys of [[key2,key2], [randomUUID(),key5], [key2], [key2,key5,key2], [order[1]!,key5]]) {
      await assert.rejects(() => confirm(keys), (e: any) => e?.code === 'INVALID_INPUT');
    }
    await assert.rejects(() => confirm([key2,key5],wanted), (e: any) => e?.code === 'INVALID_INPUT');
    await assert.rejects(() => sql.begin(tx => confirmTriumphChestScoutDraft(tx, {
      chestId: scoutChest.id, profileId: otherProfile, pickOptionKeys: [key2,key5],
    })), (e: any) => e?.code === 'FORBIDDEN');
    const stillPending = await getOwnTriumphChestResult(sql, profileId, scoutChest.id);
    assert.equal(stillPending?.chest.status, 'pending_choice');
    assert.equal(stillPending?.receipt, null);
    const owned = () => sql<{ card_id: string }[]>`
      select card_id from public.card_instances where owner_id=${profileId} and season_id=${seasonId}
        and card_id = any(${sql.array(order)}::uuid[]) order by card_id`;
    assert.equal((await owned()).length, 0);

    const [s2, s3] = await Promise.all([confirm([key2,key5]), confirm([key2,key5])]);
    assert.equal(s2.state, 'completed');
    assert.deepEqual(s2.receipt?.details.picks, wanted);
    assert.deepEqual(s3.receipt, s2.receipt);
    // A stale tab may submit a different, otherwise valid pair after the first commit.
    await assert.rejects(() => confirm([offer.options[0].optionKey, offer.options[2].optionKey]), { code: 'DRAFT_STATE_STALE' });
    const after = await getOwnTriumphChestResult(sql, profileId, scoutChest.id);
    assert.deepEqual(after?.receipt, s2.receipt);
    assert.equal(after?.pending, null);
    assert.deepEqual((after?.receipt?.details.presentation as any).cards.map((c:any) => c.id), order);
    assert.deepEqual((await owned()).map(o => o.card_id), [...wanted].sort());

    // ---- Mystery case (level II) jackpot => embedded promotion_pack pending; grant NOT auto-opened (04.2.2) ----
    const caseChest = await makePromotionChest(otherProfile, 3); // level II
    const c1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: caseChest.id, profileId: otherProfile, family: 'mystery_case', random: () => 0.999 }));
    assert.equal(c1.state, 'pending_choice');
    assert.deepEqual(c1.pending?.allowedCollections, ['national', 'club']);
    const resumedCase = await getOwnTriumphChestResult(sql, otherProfile, caseChest.id);
    assert.deepEqual(resumedCase?.pending?.allowedCollections, ['national', 'club']);
    const caseDice = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${otherProfile} and source='event'`;
    assert.equal(caseDice[0]?.n, 2); // level II jackpot gives 2 gold
    // old promotion reward unavailable while waiting for embedded reward (04.2.2 check #4.3)
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: caseChest.id, profileId: otherProfile, family: 'racer_pack' })), (e: any) => e?.code === 'CONFLICT');
    const c2 = await sql.begin((tx) => resolveTriumphChestCaseCollectionChoice(tx, { chestId: caseChest.id, profileId: otherProfile, collection: 'national' }));
    assert.equal(c2.state, 'completed');
    const caseGrants = await sql<any[]>`select * from public.pack_grants where triumph_chest_id=${caseChest.id} order by grant_index`;
    assert.ok(caseGrants.length >= 1);
    const embedded = caseGrants.find((g: any) => g.cards_count_override === 1);
    assert.equal(embedded?.source, 'triumph_chest');
    assert.equal(embedded?.opened_at, null); // NOT auto-opened
    const caseOpenings = await sql<{ n: number }[]>`select count(*)::int as n from public.pack_openings where pack_grant_id=${embedded.id}`;
    assert.equal(caseOpenings[0]?.n, 0);
    // idempotent resolve
    const c3 = await sql.begin((tx) => resolveTriumphChestCaseCollectionChoice(tx, { chestId: caseChest.id, profileId: otherProfile, collection: 'national' }));
    assert.equal(c3.state, 'completed');
    const caseGrantsAfter = await sql<any[]>`select * from public.pack_grants where triumph_chest_id=${caseChest.id}`;
    assert.equal(caseGrantsAfter.length, caseGrants.length);

    // ---- Mystery case lucky (ordinary pack granted but NOT opened) ----
    const luckyProfile = randomUUID();
    await seedPlayer(luckyProfile, 20);
    await seedChapterEntry(luckyProfile, 2);
    const luckyChest = await makePromotionChest(luckyProfile, 2); // level I
    const luckyRes = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: luckyChest.id, profileId: luckyProfile, family: 'mystery_case', random: () => 0.4 }));
    assert.equal(luckyRes.state, 'completed');
    const luckyPacks = await sql<any[]>`select * from public.pack_grants where triumph_chest_id=${luckyChest.id}`;
    assert.equal(luckyPacks.length, 1);
    assert.equal(luckyPacks[0]?.source, 'triumph_chest');
    assert.equal(luckyPacks[0]?.opened_at, null); // NOT auto-opened
    const luckyCards = await sql<{ n: number }[]>`select count(*)::int as n from public.pack_openings where pack_grant_id=${luckyPacks[0].id}`;
    assert.equal(luckyCards[0]?.n, 0);

    // ---- Individuality set (level I) normal grant ----
    const indChest = await makePromotionChest(otherProfile, 2); // level I
    const i1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: indChest.id, profileId: otherProfile, family: 'individuality_set', random: () => 0 }));
    assert.equal(i1.state, 'completed');
    const ownedCos = await sql<any[]>`select item_id from public.winter_cosmetic_grants where profile_id=${otherProfile}`;
    assert.equal(ownedCos.length, 1);

    // ---- 24/24 voluntary choice BLOCKED for any source (04.2.2) ----
    const pCat = randomUUID();
    await seedPlayer(pCat, 10);
    const allItems = ['token-01','token-02','token-03','token-04','token-05','token-06','dice-absolute-zero','dice-magma','dice-emperor','dice-matrix','dice-christmas','dice-singularity','trail-01','trail-02','trail-03','trail-04','trail-05','trail-06','aura-01','aura-02','aura-03','aura-04','aura-05','aura-06'];
    for (const itemId of allItems) {
      const slot = itemId.startsWith('token-') ? 'token' : itemId.startsWith('dice-') ? 'dice' : itemId.startsWith('trail-') ? 'trail' : 'aura';
      await sql`insert into public.winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id) values (${pCat}, ${itemId}, ${slot}, 'test_fixture', ${'seed-'+itemId}) on conflict do nothing`;
    }
    const chestId = randomUUID();
    await sql`insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, chapter, level_earned, level_final, rules_version, status, earned_at, available_at, updated_at)
      values (${chestId}, ${pCat}, ${seasonId}, 'manual_test', 'manual-full', null, 1, 1, 'triumph-chests-v1', 'available', now(), now(), now())`;
    const opts = await sql.begin((tx) => listTriumphChestFamilyOptions(tx, { chestId, profileId: pCat }));
    const indOpt = opts.options.find(o => o.family === 'individuality_set');
    assert.equal(indOpt?.available, false);
    assert.equal(indOpt?.reasonCode, 'individuality_catalog_complete');
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId, profileId: pCat, family: 'individuality_set', random: () => 0 })), (e: any) => e?.code === 'CONFLICT');
    // chest remains available (no compensation, no completion)
    const chestAfter = await sql<any[]>`select status, selected_family from public.triumph_chests where id=${chestId}`;
    assert.equal(chestAfter[0]?.status, 'available');
    assert.equal(chestAfter[0]?.selected_family, null);
    const compDice = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${pCat} and tier='gold' and source='event'`;
    assert.equal(compDice[0]?.n, 0);

    // ---- 23/24 race: one gets last item, other keeps right to choose another reward (04.2.2) ----
    const pRace23 = randomUUID();
    await seedPlayer(pRace23, 11);
    const allButOne = allItems.slice(0, 23); // missing aura-06
    for (const itemId of allButOne) {
      const slot = itemId.startsWith('token-') ? 'token' : itemId.startsWith('dice-') ? 'dice' : itemId.startsWith('trail-') ? 'trail' : 'aura';
      await sql`insert into public.winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id) values (${pRace23}, ${itemId}, ${slot}, 'test_fixture', ${'seed-'+itemId}) on conflict do nothing`;
    }
    const chestA = randomUUID();
    const chestB = randomUUID();
    for (const [cid, ev] of [[chestA,'a'],[chestB,'b']] as const) {
      await sql`insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, chapter, level_earned, level_final, rules_version, status, earned_at, available_at, updated_at)
        values (${cid}, ${pRace23}, ${seasonId}, 'manual_test', ${'manual-race23-'+ev}, null, 1, 1, 'triumph-chests-v1', 'available', now(), now(), now())`;
    }
    const race23 = await Promise.allSettled([
      sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chestA, profileId: pRace23, family: 'individuality_set', random: () => 0.99 })),
      sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chestB, profileId: pRace23, family: 'individuality_set', random: () => 0.99 })),
    ]);
    const ok23 = race23.filter(r => r.status === 'fulfilled');
    const bad23 = race23.filter(r => r.status === 'rejected') as PromiseRejectedResult[];
    assert.equal(ok23.length, 1);
    assert.equal(bad23.length, 1);
    assert.equal((bad23[0]!.reason as any)?.code, 'CONFLICT');
    const grants23 = await sql<{ item_id: string }[]>`select item_id from public.winter_cosmetic_grants where profile_id=${pRace23} order by item_id`;
    assert.equal(grants23.length, 24); // exactly one item added
    const finalA = await sql<any[]>`select status, selected_family from public.triumph_chests where id=${chestA}`;
    const finalB = await sql<any[]>`select status, selected_family from public.triumph_chests where id=${chestB}`;
    const stA = finalA[0]!;
    const stB = finalB[0]!;
    const statuses = [stA.status, stB.status].sort();
    assert.deepEqual(statuses, ['available', 'completed']); // loser keeps right to choose another reward
    const loserId = stA.status === 'available' ? chestA : chestB;
    // loser can choose another family (racer_pack)
    const loserRetry = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: loserId, profileId: pRace23, family: 'racer_pack' }));
    assert.equal(loserRetry.state, 'completed');

    // ---- Racer pack from non-promotion (manual_test) source (04.2.1 universality) ----
    const pManual = randomUUID();
    await seedPlayer(pManual, 10);
    const manualChestId = randomUUID();
    await sql`insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, chapter, level_earned, level_final, rules_version, status, earned_at, available_at, updated_at)
      values (${manualChestId}, ${pManual}, ${seasonId}, 'manual_test', 'manual-racer', null, 2, 2, 'triumph-chests-v1', 'available', now(), now(), now())`;
    const manualRacer = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: manualChestId, profileId: pManual, family: 'racer_pack' }));
    assert.equal(manualRacer.state, 'completed');
    const manualDice = await sql<{ tier: string; n: number }[]>`select tier, count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${pManual} and source='event' group by tier order by tier`;
    assert.deepEqual(manualDice.map((r: any) => [r.tier, r.n]).sort(), [['gold', 1], ['silver', 1]].sort());
    const legacyClaim = await sql<{ n: number }[]>`select count(*)::int as n from public.season_promotion_claims where season_id=${seasonId} and profile_id=${pManual}`;
    assert.equal(legacyClaim[0]?.n, 0);

    // ---- Additional check 4.1: real achievement_threshold chest passes through F queue before Racer Set choice ----
    const pAch = randomUUID();
    await seedPlayer(pAch, 12);
    const achChestId = randomUUID();
    await sql`insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, chapter, direction, level_earned, level_final, rules_version, status, earned_at, available_at, updated_at)
      values (${achChestId}, ${pAch}, ${seasonId}, 'achievement_threshold', 'ach:test:7', null, 'trajectory', 1, null, 'triumph-chests-v1', 'earned', '2026-01-01T00:00:00Z'::timestamptz, null, '2026-01-01T00:00:00Z'::timestamptz)`;
    // not available yet
    const beforeQueue = await sql<any[]>`select status, level_final from public.triumph_chests where id=${achChestId}`;
    assert.equal(beforeQueue[0].status, 'earned');
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: achChestId, profileId: pAch, family: 'racer_pack' })), (e: any) => e?.code === 'CONFLICT');
    // advance queue F
    const q = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: pAch, now: new Date('2026-01-02T00:00:00Z'), random: () => 0 })); // final level stays I by default roll
    assert.ok(q.madeAvailable.includes(achChestId));
    const afterQueue = await sql<any[]>`select status, level_final from public.triumph_chests where id=${achChestId}`;
    assert.equal(afterQueue[0].status, 'available');
    assert.equal(afterQueue[0].level_final, 1);
    const achRes = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: achChestId, profileId: pAch, family: 'racer_pack' }));
    assert.equal(achRes.state, 'completed');
    const achDice = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${pAch} and source='event' and tier='gold'`;
    assert.equal(achDice[0]?.n, 1);

    // ---- Additional check 4.2: embedded promotion pack right preserved when both collections exhausted ----
    // Create player who owns all cards in both active collections, then get jackpot pending_choice and try to resolve.
    const pEx = randomUUID();
    await seedPlayer(pEx, 20);
    await seedChapterEntry(pEx, 2);
    // give ownership of all cards in season to pEx
    const allCards = await sql<{ id: string }[]>`select id from public.cards`;
    for (const c of allCards) {
      await sql`insert into public.card_instances (card_id, owner_id, season_id, obtained_from) values (${c.id}, ${pEx}, ${seasonId}, 'test_fixture') on conflict do nothing`;
    }
    const exChest = await makePromotionChest(pEx, 2); // level I
    const ex1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: exChest.id, profileId: pEx, family: 'mystery_case', random: () => 0.999 })); // jackpot
    assert.equal(ex1.state, 'pending_choice');
    // both collections exhausted -> resolve must fail but chest remains pending_choice (right preserved)
    await assert.rejects(() => sql.begin((tx) => resolveTriumphChestCaseCollectionChoice(tx, { chestId: exChest.id, profileId: pEx, collection: 'national' })), (e: any) => e?.code === 'CONFLICT');
    await assert.rejects(() => sql.begin((tx) => resolveTriumphChestCaseCollectionChoice(tx, { chestId: exChest.id, profileId: pEx, collection: 'club' })), (e: any) => e?.code === 'CONFLICT');
    const exState = await sql<any[]>`select status, selected_family from public.triumph_chests where id=${exChest.id}`;
    assert.equal(exState[0].status, 'pending_choice');
    assert.equal(exState[0].selected_family, 'mystery_case');
    // no embedded pack grant created
    const exGrants = await sql<{ n: number }[]>`select count(*)::int as n from public.pack_grants where triumph_chest_id=${exChest.id}`;
    assert.equal(exGrants[0]?.n, 0);

    // ---- Race: two different family choices on same chest => one wins ----
    const raceProfile = randomUUID();
    await seedPlayer(raceProfile, 81);
    await seedChapterEntry(raceProfile, 3);
    const raceChest = await makePromotionChest(raceProfile, 3);
    const race = await Promise.allSettled([
      sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: raceChest.id, profileId: raceProfile, family: 'racer_pack' })),
      sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: raceChest.id, profileId: raceProfile, family: 'tactical_set', random: () => 0 })),
    ]);
    const ok = race.filter(r => r.status === 'fulfilled');
    const bad = race.filter(r => r.status === 'rejected');
    assert.equal(ok.length, 1);
    assert.equal(bad.length, 1);
    const final = await sql<any[]>`select status, selected_family from public.triumph_chests where id=${raceChest.id}`;
    assert.equal(final[0]?.status, 'completed');
    assert.ok(['racer_pack','tactical_set'].includes(final[0]?.selected_family));

    // ---- Atomic rollback on forced mid-tx error, then successful retry ----
    const rbP = randomUUID();
    await seedPlayer(rbP, 81);
    await seedChapterEntry(rbP, 3);
    const rbChest = await makePromotionChest(rbP, 3); // level II
    await assert.rejects(() => sql.begin(async (tx) => {
      await tx`insert into public.dice (season_id, profile_id, tier, sides, source) values (${seasonId}, ${rbP}, 'gold', 6, 'event')`;
      await tx`update public.triumph_chests set status='pending_choice', selected_family='mystery_case' where id=${rbChest.id}`;
      throw new Error('boom-mid');
    }), /boom-mid/);
    const rbDiceBefore = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${rbP}`;
    const rbChestState = await sql<any[]>`select status, selected_family from public.triumph_chests where id=${rbChest.id}`;
    assert.equal(rbDiceBefore[0]?.n, 0);
    assert.equal(rbChestState[0]?.status, 'available');
    assert.equal(rbChestState[0]?.selected_family, null);
    const rbRes = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: rbChest.id, profileId: rbP, family: 'mystery_case', random: () => 0.999 }));
    assert.equal(rbRes.state, 'pending_choice');
    const rbDiceAfter = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${rbP}`;
    assert.equal(rbDiceAfter[0]?.n, 2);
    const rbRes2 = await sql.begin((tx) => resolveTriumphChestCaseCollectionChoice(tx, { chestId: rbChest.id, profileId: rbP, collection: 'club' }));
    assert.equal(rbRes2.state, 'completed');
    const rbRes3 = await sql.begin((tx) => resolveTriumphChestCaseCollectionChoice(tx, { chestId: rbChest.id, profileId: rbP, collection: 'club' }));
    assert.equal(rbRes3.state, 'completed');
    const rbDiceFinal = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id=${seasonId} and profile_id=${rbP}`;
    assert.equal(rbDiceFinal[0]?.n, 2);
    // embedded grant exists but NOT auto-opened (04.2.2)
    const rbGrant = await sql<any[]>`select opened_at from public.pack_grants where triumph_chest_id=${rbChest.id} order by grant_index`;
    assert.ok(rbGrant.length >= 1);
    assert.equal(rbGrant[0].opened_at, null);

    // ---- Concurrency: multiple guaranteed pack grants opened later; ownership change between grant and opening (04.2.2) ----
    const pConc = randomUUID();
    await seedPlayer(pConc, 30);
    await seedChapterEntry(pConc, 2);
    await seedChapterEntry(pConc, 3);
    const concChest1 = await makePromotionChest(pConc, 2); // level I
    const concChest2 = await makePromotionChest(pConc, 3); // level II
    const concRes1 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: concChest1.id, profileId: pConc, family: 'promotion_pack', collection: 'national' }));
    const concRes2 = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: concChest2.id, profileId: pConc, family: 'promotion_pack', collection: 'national' }));
    const g1 = (concRes1.receipt?.details as any)?.pack?.grantId;
    const g2 = (concRes2.receipt?.details as any)?.pack?.grantId;
    assert.ok(g1 && g2);
    // ownership changes between grant and opening: own one national card before opening g1
    const oneNational = await sql<{ id: string }[]>`select c.id from public.cards c join public.card_sets cs on cs.id=c.set_id where cs.kind='national' and cs.is_active=true limit 1`;
    const preOwnedId = oneNational[0]!.id;
    await sql`insert into public.card_instances (card_id, owner_id, season_id, obtained_from) values (${preOwnedId}, ${pConc}, ${seasonId}, 'test_fixture') on conflict do nothing`;
    const opens = await Promise.all([
      openPackGrant({ grantId: g1, profileId: pConc, seasonId }, sql as any),
      openPackGrant({ grantId: g2, profileId: pConc, seasonId }, sql as any),
    ]);
    const open0 = opens[0]!;
    const open1 = opens[1]!;
    assert.equal(open0.cards.length, 1);
    assert.equal(open1.cards.length, 1);
    // opened card ids are different (no duplicate) and neither is the pre-owned one
    const cardId0 = open0.cards[0]!.id;
    const cardId1 = open1.cards[0]!.id;
    assert.notEqual(cardId0, cardId1);
    assert.notEqual(cardId0, preOwnedId);
    assert.notEqual(cardId1, preOwnedId);

    // ---- Ordinary pack path still works (grant + open manually) ----
    const packGrant = await grantNationalPack({ seasonId, profileId, source: 'admin' }, sql as any);
    assert.ok(packGrant?.id);

  } finally {
    await sql.end();
  }

});

test.skipIf(!connection)('Stage 04.2.3: mandatory cosmetic bonus internal operation (synthetic)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 8 });

  const seasonId = randomUUID();
  const owner = randomUUID();
  await sql`insert into auth.users (id) values (${owner}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${owner}, ${'S423-' + owner.slice(0,8)}) on conflict do nothing`;
  await sql`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
           values (${seasonId}, ${'s423-' + seasonId.slice(0,8)}, 'S423', current_date, current_date, 1, 'large-season-v1', 'active')`;
  await sql`insert into public.season_players (season_id, profile_id, is_active) values (${seasonId}, ${owner}, true) on conflict do nothing`;

  const pId = randomUUID();
  await sql`insert into auth.users (id) values (${pId}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${pId}, ${'w423_' + pId.slice(0,8)}) on conflict do nothing`;
  await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${pId}, 81, true) on conflict do nothing`;
  await sql`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${seasonId}, ${pId}, 2), (${seasonId}, ${pId}, 3) on conflict do nothing`;
  const p = { id: pId };
  const all = TRIUMPH_CHEST_CONFIG.individualityCatalog;

  try {
    // 22/24: two different items possible (mandatory bonus + voluntary chest pick different items)
    for (const item of all.slice(0, 22)) {
      await sql`insert into public.winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id) values (${p.id}, ${item.id}, ${item.slot}, 'test_fixture', ${'seed-22-' + item.id}) on conflict do nothing`;
    }
    const bonus1 = await sql.begin((tx) => grantMandatoryCosmeticBonus(tx, {
      profileId: p.id,
      source: { kind: 'test_fixture', id: 'santa-gift-test-22' },
      seasonId,
      now: new Date('2026-01-02T00:00:00Z'),
      random: () => 0,
      selectionPolicy: { kind: 'test_uniform' },
    }));
    assert.equal(bonus1.outcomeKind, 'cosmetic_item');
    assert.ok(bonus1.cosmeticItemId);
    const afterBonus1 = await sql<{ item_id: string }[]>`select item_id from public.winter_cosmetic_grants where profile_id=${p.id} order by item_id`;
    assert.equal(afterBonus1.length, 23);

    // voluntary chest gives a different item (23/24 -> 24/24)
    const chestVol = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId, profileId: p.id, chapter: 2, makeAvailable: true, now: new Date('2026-01-02T00:00:01Z') }));
    const volRes = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chestVol.id, profileId: p.id, family: 'individuality_set', random: () => 0, now: new Date('2026-01-02T00:00:02Z') }));
    assert.equal(volRes.state, 'completed');
    const volItem = volRes.receipt?.details?.itemId as string;
    assert.ok(volItem);
    assert.notEqual(volItem, bonus1.cosmeticItemId);
    const afterVol = await sql<{ item_id: string }[]>`select item_id from public.winter_cosmetic_grants where profile_id=${p.id} order by item_id`;
    assert.equal(afterVol.length, 24);

    // 23/24: mandatory bonus gives the last item; other chest choices remain available (chest not consumed)
    const p23Id = randomUUID(); await sql`insert into auth.users (id) values (${p23Id}) on conflict do nothing`; await sql`insert into public.profiles (id, nickname) values (${p23Id}, ${'w423b_' + p23Id.slice(0,7)}) on conflict do nothing`; await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${p23Id}, 81, true) on conflict do nothing`; await sql`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${seasonId}, ${p23Id}, 2) on conflict do nothing`; const p23 = { id: p23Id };
    for (const item of all.slice(0, 23)) {
      await sql`insert into public.winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id) values (${p23.id}, ${item.id}, ${item.slot}, 'test_fixture', ${'seed-23-' + item.id}) on conflict do nothing`;
    }
    const chest23 = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId, profileId: p23.id, chapter: 2, makeAvailable: true, now: new Date('2026-01-02T00:00:02Z') }));
    const bonus23 = await sql.begin((tx) => grantMandatoryCosmeticBonus(tx, {
      profileId: p23.id,
      source: { kind: 'test_fixture', id: 'santa-gift-test-23' },
      seasonId,
      now: new Date('2026-01-02T00:00:03Z'),
      random: () => 0,
      selectionPolicy: { kind: 'test_uniform' },
    }));
    assert.equal(bonus23.outcomeKind, 'cosmetic_item');
    const owned23 = await sql<{ item_id: string }[]>`select item_id from public.winter_cosmetic_grants where profile_id=${p23.id} order by item_id`;
    assert.equal(owned23.length, 24);
    // chest choice preserved: voluntary individuality now blocked, but chest remains available for other choices
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chest23.id, profileId: p23.id, family: 'individuality_set', random: () => 0 })), (e: any) => e?.code === 'CONFLICT');
    const chest23State = await sql<any[]>`select status, selected_family from public.triumph_chests where id=${chest23.id}`;
    assert.equal(chest23State[0].status, 'available');
    assert.equal(chest23State[0].selected_family, null);

    // 24/24: voluntary individuality blocked
    const chestBlocked = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId, profileId: p.id, chapter: 3, makeAvailable: true, now: new Date('2026-01-02T00:00:03Z') }));
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chestBlocked.id, profileId: p.id, family: 'individuality_set', random: () => 0 })), (e: any) => e?.code === 'CONFLICT');
    const blockedState = await sql<any[]>`select status, selected_family, completed_at from public.triumph_chests where id=${chestBlocked.id}`;
    assert.equal(blockedState[0].status, 'available');
    assert.equal(blockedState[0].selected_family, null);

    // 24/24: mandatory bonus gives exactly one gold die; repeat returns same receipt
    const bonus24a = await sql.begin((tx) => grantMandatoryCosmeticBonus(tx, {
      profileId: p.id,
      source: { kind: 'test_fixture', id: 'santa-gift-test-24' },
      seasonId,
      now: new Date('2026-01-02T00:00:04Z'),
      random: () => 0,
      selectionPolicy: { kind: 'test_uniform' },
    }));
    assert.equal(bonus24a.outcomeKind, 'gold_die');
    assert.equal(bonus24a.diceTier, 'gold');
    assert.equal(bonus24a.diceCount, 1);
    assert.equal(bonus24a.idempotent, false);
    const bonus24b = await sql.begin((tx) => grantMandatoryCosmeticBonus(tx, {
      profileId: p.id,
      source: { kind: 'test_fixture', id: 'santa-gift-test-24' },
      seasonId,
      now: new Date('2026-01-02T00:00:05Z'),
      random: () => 0,
      selectionPolicy: { kind: 'test_uniform' },
    }));
    assert.equal(bonus24b.idempotent, true);
    assert.equal(bonus24b.outcomeKind, 'gold_die');
    assert.equal(bonus24b.createdAt, bonus24a.createdAt);
    const diceRows = await sql<{ id: string }[]>`select id from public.dice where profile_id=${p.id} and season_id=${seasonId} and tier='gold' and source='event'`;
    assert.equal(diceRows.length, 1);

    // concurrency: same source should not duplicate gold die
    const p2Id = randomUUID(); await sql`insert into auth.users (id) values (${p2Id}) on conflict do nothing`; await sql`insert into public.profiles (id, nickname) values (${p2Id}, ${'w423c_' + p2Id.slice(0,7)}) on conflict do nothing`; const p2 = { id: p2Id };
    for (const item of all) {
      await sql`insert into public.winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id) values (${p2.id}, ${item.id}, ${item.slot}, 'test_fixture', ${'seed-24c-' + item.id}) on conflict do nothing`;
    }
    const [c1, c2] = await Promise.allSettled([
      sql.begin((tx) => grantMandatoryCosmeticBonus(tx, { profileId: p2.id, source: { kind: 'test_fixture', id: 'santa-gift-concurrent' }, seasonId, now: new Date('2026-01-02T00:00:06Z'), random: () => 0, selectionPolicy: { kind: 'test_uniform' } })),
      sql.begin((tx) => grantMandatoryCosmeticBonus(tx, { profileId: p2.id, source: { kind: 'test_fixture', id: 'santa-gift-concurrent' }, seasonId, now: new Date('2026-01-02T00:00:06Z'), random: () => 0, selectionPolicy: { kind: 'test_uniform' } })),
    ]);
    const fulfilled = [c1, c2].filter(r => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
    const rejected = [c1, c2].filter(r => r.status === 'rejected') as PromiseRejectedResult[];
    assert.ok(fulfilled.length >= 1);
    for (const r of rejected) assert.ok(['CONFLICT', 'CONFLICT_RETRY'].includes((r.reason as any)?.code));
    const bonusAfterRace = await sql.begin((tx) => grantMandatoryCosmeticBonus(tx, { profileId: p2.id, source: { kind: 'test_fixture', id: 'santa-gift-concurrent' }, seasonId, now: new Date('2026-01-02T00:00:07Z'), random: () => 0, selectionPolicy: { kind: 'test_uniform' } }));
    assert.equal(bonusAfterRace.outcomeKind, 'gold_die');
    assert.equal(bonusAfterRace.idempotent, true);
    const diceRows2 = await sql<{ id: string }[]>`select id from public.dice where profile_id=${p2.id} and season_id=${seasonId} and tier='gold' and source='event'`;
    assert.equal(diceRows2.length, 1);

    // rollback preserves right
    const p3Id = randomUUID(); await sql`insert into auth.users (id) values (${p3Id}) on conflict do nothing`; await sql`insert into public.profiles (id, nickname) values (${p3Id}, ${'w423d_' + p3Id.slice(0,7)}) on conflict do nothing`; const p3 = { id: p3Id };
    for (const item of all.slice(0, 23)) {
      await sql`insert into public.winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id) values (${p3.id}, ${item.id}, ${item.slot}, 'test_fixture', ${'seed-rb-' + item.id}) on conflict do nothing`;
    }
    await assert.rejects(() => sql.begin(async (tx) => {
      await grantMandatoryCosmeticBonus(tx, { profileId: p3.id, source: { kind: 'test_fixture', id: 'santa-gift-rb' }, seasonId, now: new Date('2026-01-02T00:00:08Z'), random: () => 0, selectionPolicy: { kind: 'test_uniform' } });
      throw new Error('force_rollback');
    }), /force_rollback/);
    const receiptsRb = await sql<{ id: string }[]>`select id from public.winter_mandatory_cosmetic_bonus_receipts where profile_id=${p3.id} and source_id='santa-gift-rb'`;
    assert.equal(receiptsRb.length, 0);
    const grantsRb = await sql<{ item_id: string }[]>`select item_id from public.winter_cosmetic_grants where profile_id=${p3.id}`;
    assert.equal(grantsRb.length, 23);
    const afterRb = await sql.begin((tx) => grantMandatoryCosmeticBonus(tx, { profileId: p3.id, source: { kind: 'test_fixture', id: 'santa-gift-rb' }, seasonId, now: new Date('2026-01-02T00:00:09Z'), random: () => 0, selectionPolicy: { kind: 'test_uniform' } }));
    assert.equal(afterRb.outcomeKind, 'cosmetic_item');
    assert.equal(afterRb.idempotent, false);
  } finally {
    await sql.end();
  }
});
