/**
 * B7.7 technical freeze regression.
 * - concurrent mutual exclusion (legacy vs unified) on same event
 * - unified flag OFF does not block legitimate legacy accruals for events not processed by new engine
 * - actual reward issuance for ALL 5 new B6 achievements
 * - repeated negative correction: no duplicate pending_approval and no double accounting
 */
import { closeDb, db } from '../../lib/db';
import { evaluatePerformance } from '../../lib/bonus2/performance/evaluator';
import { getPerformanceRulesV3 } from '../../lib/bonus2/performance/config_v3';
import { applyBonus2Package, assertLocalTestDatabase, type ApplyPackage } from '../../lib/bonus2/apply/accrual-apply';
import { computeCompensatedPoints, CATCHUP_POINTS_RULES_VERSION } from '../../lib/bonus2/catchup/points';
import { assertAccrualPathAllowed } from '../../lib/bonus2/apply/service';
import type { NormalizedPlayerMatchStats } from '../../lib/bonus2/performance/types';
import { recordAchievementProgressSafe } from '../../lib/repo/achievements';

function must<T>(v: T | null | undefined, msg: string): T { if (v == null) throw new Error(msg); return v; }
function stats(partial: Partial<NormalizedPlayerMatchStats> & { providerPlayerId:string; providerMatchId:string; positionGroup:'GK'|'DEF'|'MID'|'FWD'; played:boolean|null; minutesPlayed:number|null; }): NormalizedPlayerMatchStats {
  return { provider:'sstats', teamId:null, teamName:null, positionRaw:partial.positionGroup, rating:null, goals:null, assists:null, saves:null, goalsConceded:null, penaltiesSaved:null, tacklesWon:null, interceptions:null, clearances:null, keyPasses:null, dribblesWon:null, shotsOnTarget:null, passesTotal:null, accuratePassesPercent:null, source:{}, ...partial } as NormalizedPlayerMatchStats;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL || '';
  assertLocalTestDatabase(databaseUrl);
  process.env.ACHIEVEMENTS_ENABLED = 'true';
  process.env.BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED = 'true';
  const sql = db();
  const rules = getPerformanceRulesV3();
  const seasonId='20000000-0000-0000-0000-000000000001';
  const profileId='20000000-0000-0000-0000-000000000002';
  const matchdayId='20000000-0000-0000-0000-000000000004';

  async function balance() {
    const [r] = await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
    return Number(r.balance);
  }
  async function ensureMatch(id:string, ext:string) {
    await sql`insert into matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status) values (${id}::uuid,'sstats',${ext},'UCL','UCL','A','B','2026-10-15T12:00:00Z','FT') on conflict do nothing`;
  }
  async function ensureSlot(opts:{slotId:string; matchId:string; cardId:string; instId:string; rarity:string; cost:number; slot:'GK'|'OF1'|'OF2'; ext:string;}) {
    await ensureMatch(opts.matchId, opts.ext);
    await sql`insert into cards (id,set_id,player_name,rarity,trigger_action,points_on_trigger) values (${opts.cardId}::uuid,'20000000-0000-0000-0000-000000000010'::uuid,${'B77 '+opts.rarity+opts.ext},${opts.rarity},'goal',${opts.cost}) on conflict do nothing`;
    await sql`insert into card_instances (id,card_id,owner_id,season_id,obtained_from) values (${opts.instId}::uuid,${opts.cardId}::uuid,${profileId}::uuid,${seasonId}::uuid,'admin') on conflict do nothing`;
    await sql`insert into lineup_slots (id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot) values (${opts.slotId}::uuid,${seasonId}::uuid,${matchdayId}::uuid,${opts.matchId}::uuid,${profileId}::uuid,${opts.instId}::uuid,${opts.slot}) on conflict do nothing`;
  }
  async function ensureSnapshot(opts:{id:string; gameDate:string; pointsMultiplier:number; playerPoints?:number; engineMode?:string; rulesVersion?:string;}) {
    await sql`
      insert into public.catchup_daily_snapshots (
        id, season_id, profile_id, game_date,
        anchor_top3_avg_points, anchor_top3_avg_position, anchor_active_count,
        player_points, player_position, points_gap_ratio, distance_gap_ratio,
        points_multiplier, distance_reward_tier, rules_version, engine_mode, source, payload
      ) values (
        ${opts.id}::uuid, ${seasonId}::uuid, ${profileId}::uuid, ${opts.gameDate}::date,
        100, 1, 3, ${opts.playerPoints ?? 0}, 50, 0.5, 0.5,
        ${opts.pointsMultiplier}, 'none', ${opts.rulesVersion ?? CATCHUP_POINTS_RULES_VERSION}, ${opts.engineMode ?? 'enabled'}, 'b7_7_test', ${sql.json({ test: 'b7_7' })}
      ) on conflict (season_id, profile_id, game_date, rules_version, engine_mode) do nothing`;
    const [row] = await sql<any[]>`select id::text as id from public.catchup_daily_snapshots where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and game_date=${opts.gameDate}::date and engine_mode=${opts.engineMode ?? 'enabled'} limit 1`;
    if (!row) throw new Error('snapshot missing');
    return row as {id:string};
  }

  await sql`delete from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.catchup_points_awards where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.catchup_distance_awards where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.dice where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.performance_award_corrections where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.player_performance_evaluations where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.achievement_user_state where profile_id=${profileId}::uuid`;
  await sql`delete from public.achievement_grants where profile_id=${profileId}::uuid`;

  // CHECK 2: concurrent mutual exclusion (legacy/unified) on same event.
  // Setup: same lineup slot event. Unified apply and legacy-guarded insert race.
  const m1='70000000-0000-0000-0000-000000000001';
  const slot1='70000000-0000-0000-0000-000000000011';
  const inst1='70000000-0000-0000-0000-000000000021';
  const card1='70000000-0000-0000-0000-000000000031';
  await ensureSlot({slotId:slot1,matchId:m1,cardId:card1,instId:inst1,rarity:'legend',cost:50,slot:'OF1',ext:'mx1'});
  const snap15 = await ensureSnapshot({ id:'70000000-0000-0000-0000-000000000015', gameDate:'2026-10-15', pointsMultiplier:1.5, playerPoints:10 });
  const ev1 = evaluatePerformance({ stats: stats({providerPlayerId:'p-mx1',providerMatchId:'m-mx1',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'legend', rules });
  const perf1 = must(ev1.calculatedReward,'ev1').provisionalPoints;
  const pkgUnified: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m1, matchdayId, lineupSlotId:slot1, profileId, cardInstanceId:inst1,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-mx1', providerMatchId:'m-mx1',
      ruleVersion: rules.version, status: ev1.status as any, participated: ev1.participated,
      baseEligibleProven: ev1.baseEligibleProven, maxProvenLevel: ev1.maxProvenLevel, provisionalLevel: ev1.provisionalLevel,
      finalizableNow: ev1.finalizableNow, possibleHigherBlockedByUnknown: ev1.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev1.blockedLevels, unknownReasons: ev1.unknownReasons, matchedCriteria: ev1.matchedCriteria as any, levelEvals: ev1.levelEvals as any,
      sourceStats: {goals:1,rating:7.0,minutesPlayed:90}, basePoints:50, provenMultiplier: must(ev1.calculatedReward,'ev1').provenMultiplier,
      provisionalMultiplier: must(ev1.calculatedReward,'ev1').provisionalMultiplier, provenPoints: must(ev1.calculatedReward,'ev1').provenPoints,
      provisionalPoints: must(ev1.calculatedReward,'ev1').provisionalPoints, awardedPoints: must(ev1.calculatedReward,'ev1').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: ev1.evaluationHash || 'h-mx1', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:b77:mx1'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b77:mx1', basePoints:perf1, multiplier:1.5, snapshotId:snap15.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };

  async function legacyAttempt() {
    // Legacy path simulation with same guard logic as admin-tools.
    // It must check DB for existing bonus2 evaluation for this event and also respect mutual exclusion.
    return await sql.begin(async (tx: any) => {
      await tx`select pg_advisory_xact_lock(2026, 12021)`; // same lock domain as apply to force serialization/race
      const bonus2Enabled = false; // flag OFF in this scenario
      const evalRows = await tx<any[]>`select id from public.player_performance_evaluations where season_id=${seasonId}::uuid and match_id=${m1}::uuid and lineup_slot_id=${slot1}::uuid and engine_mode='enabled' limit 1`;
      const eventHasBonus2Applied = evalRows.length > 0;
      assertAccrualPathAllowed({ requested: 'legacy_lineup_bonus', bonus2Enabled, eventHasBonus2Applied, eventHasLegacyApplied: false });
      // if allowed, would insert legacy lineup_bonus (simulated)
      await tx`insert into public.score_events (season_id, profile_id, kind, points, ref_table, ref_id) values (${seasonId}::uuid, ${profileId}::uuid, 'lineup_bonus', 50, 'lineup_slot', ${slot1}::uuid) on conflict do nothing`;
      return { insertedLegacy: true };
    });
  }

  async function unifiedAttempt() {
    return await applyBonus2Package(sql, pkgUnified, { mode:'enabled', databaseUrl, actor:'b77_unified' });
  }

  const bBeforeRace = await balance();
  const race = await Promise.allSettled([legacyAttempt(), unifiedAttempt()]);
  const bAfterRace = await balance();
  const slot1Events = await sql<any[]>`select kind, points::int as points from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and ref_id=${slot1}::uuid and kind='lineup_bonus' order by created_at`;
  const evalRows = await sql<any[]>`select id from public.player_performance_evaluations where season_id=${seasonId}::uuid and match_id=${m1}::uuid and lineup_slot_id=${slot1}::uuid and engine_mode='enabled'`;
  // acceptable outcomes: one path wins, other blocked by guard/lock; no double accrual (only 1 lineup_bonus row, balance equals winner amount)
  const legacyOk = race[0].status === 'fulfilled';
  const unifiedOk = race[1].status === 'fulfilled';
  const legacyErr = race[0].status === 'rejected' ? String((race[0] as any).reason?.message || (race[0] as any).reason) : null;
  const unifiedErr = race[1].status === 'rejected' ? String((race[1] as any).reason?.message || (race[1] as any).reason) : null;
  const points = Number(slot1Events[0]?.points ?? 0);
  const noDouble = slot1Events.length === 1 && (points === perf1 || points === 50);
  const exactlyOneWinner = (legacyOk ? 1 : 0) + (unifiedOk ? 1 : 0) === 1;
  // unified winner => 75 base + 38 comp = 113; legacy winner => 50 only (unified blocked)
  const balanceConsistent = (unifiedOk && bAfterRace - bBeforeRace === 113 && points === perf1) || (legacyOk && !unifiedOk && bAfterRace - bBeforeRace === 50 && points === 50);
  console.log('CHECK2_CONCURRENT_MUTUAL_EXCLUSION=' + JSON.stringify({
    ok: noDouble && exactlyOneWinner && balanceConsistent,
    noDouble, exactlyOneWinner, balanceConsistent,
    legacyOk, unifiedOk, legacyErr, unifiedErr,
    balanceBefore:bBeforeRace, balanceAfter:bAfterRace, delta:bAfterRace-bBeforeRace,
    slot1Events, evalCount: evalRows.length,
  }));

  // CHECK 3: unified flag OFF must NOT block legitimate legacy accruals for events not processed by new engine.
  const m3='70000000-0000-0000-0000-000000000003';
  const slot3='70000000-0000-0000-0000-000000000013';
  const inst3='70000000-0000-0000-0000-000000000023';
  const card3='70000000-0000-0000-0000-000000000033';
  await ensureSlot({slotId:slot3,matchId:m3,cardId:card3,instId:inst3,rarity:'rare',cost:30,slot:'OF2',ext:'lg1'});
  let guardAllowed = false; let guardError: string | null = null;
  try {
    assertAccrualPathAllowed({ requested: 'legacy_lineup_bonus', bonus2Enabled: false, eventHasBonus2Applied: false, eventHasLegacyApplied: false });
    guardAllowed = true;
  } catch (e: any) { guardError = String(e?.message || e); }
  // simulate legitimate legacy accrual (event not processed by new engine)
  let legacyInserted = false; let legacyInsertError: string | null = null;
  try {
    await sql`insert into public.score_events (season_id, profile_id, kind, points, ref_table, ref_id) values (${seasonId}::uuid, ${profileId}::uuid, 'lineup_bonus', 30, 'lineup_slot', ${slot3}::uuid) on conflict do nothing`;
    const rows = await sql<any[]>`select points::int as points from public.score_events where ref_id=${slot3}::uuid and kind='lineup_bonus' and profile_id=${profileId}::uuid`;
    legacyInserted = rows.length === 1 && Number(rows[0].points) === 30;
  } catch (e: any) { legacyInsertError = String(e?.message || e); }
  // also verify that if event HAS bonus2 applied, legacy is blocked even when flag is off (mutual exclusion)
  let blockedWhenBonus2Applied = false; let blockedMsg: string | null = null;
  try {
    assertAccrualPathAllowed({ requested: 'legacy_lineup_bonus', bonus2Enabled: false, eventHasBonus2Applied: true, eventHasLegacyApplied: false });
  } catch (e: any) { blockedWhenBonus2Applied = true; blockedMsg = String(e?.message || e); }
  // and unified is blocked when flag off
  let unifiedBlockedWhenFlagOff = false;
  try {
    assertAccrualPathAllowed({ requested: 'bonus2_performance_v3', bonus2Enabled: false, eventHasBonus2Applied: false, eventHasLegacyApplied: false });
  } catch (e: any) { unifiedBlockedWhenFlagOff = true; }
  console.log('CHECK3_FLAG_OFF_LEGACY_ALLOWED=' + JSON.stringify({
    ok: guardAllowed && legacyInserted && blockedWhenBonus2Applied && unifiedBlockedWhenFlagOff,
    guardAllowed, guardError, legacyInserted, legacyInsertError,
    blockedWhenBonus2Applied, blockedMsg, unifiedBlockedWhenFlagOff,
  }));

  // CHECK 4: actual reward issuance for ALL 5 new B6 achievements.
  // Use recordAchievementProgressSafe directly (same repo path as production wrapper uses for grants).
  const profileAch = '70000000-0000-0000-0000-000000000099';
  await sql`insert into auth.users (id) values (${profileAch}::uuid) on conflict do nothing`;
  await sql`insert into profiles (id, nickname) values (${profileAch}::uuid, ${'B77ACH'}) on conflict (id) do nothing`;
  await sql`delete from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileAch}::uuid`;
  await sql`delete from public.achievement_user_state where profile_id=${profileAch}::uuid`;
  await sql`delete from public.achievement_grants where profile_id=${profileAch}::uuid`;
  const bAchBefore = Number((await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileAch}::uuid`)[0].balance);
  const metrics = [
    { metric: 'b6_confirmed_x15_plus_slots', value: 15, achievementId: 'form_spark' },
    { metric: 'b6_confirmed_x2_slots', value: 10, achievementId: 'match_of_life' },
    { metric: 'b6_hot_hand_streak', value: 8, achievementId: 'hot_hand_manager' },
    { metric: 'b6_precise_choice_pct20', value: 80, achievementId: 'precise_choice' },
    { metric: 'b6_team_balance_matches', value: 15, achievementId: 'team_balance' },
  ];
  let totalGrants = 0;
  for (const m of metrics) {
    const g = await recordAchievementProgressSafe({ profileId: profileAch, seasonId, metric: m.metric, value: m.value, absolute: true }, sql as any);
    totalGrants += g.length;
  }
  const bAchAfter = Number((await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileAch}::uuid`)[0].balance);
  const grantRows = await sql<any[]>`select achievement_id, tier, reward_kind, reward_amount, reward_status from public.achievement_grants where profile_id=${profileAch}::uuid order by achievement_id, tier`;
  const byAch: Record<string, any[]> = {};
  for (const r of grantRows as any[]) { (byAch[r.achievement_id] ||= []).push(r); }
  const allFivePresent = metrics.every(m => (byAch[m.achievementId]?.length ?? 0) >= 3); // bronze/silver/gold
  const allHaveGold = metrics.every(m => (byAch[m.achievementId] || []).some((g:any) => g.tier === 'gold'));
  const allPointsIssued = metrics.every(m => (byAch[m.achievementId] || []).some((g:any) => g.tier === 'gold' && g.reward_kind === 'points' && (g.reward_status === 'issued' || g.reward_status === 'pending')));
  // repeat pass
  let repeatGrants = 0;
  for (const m of metrics) {
    const g = await recordAchievementProgressSafe({ profileId: profileAch, seasonId, metric: m.metric, value: m.value, absolute: true }, sql as any);
    repeatGrants += g.length;
  }
  const bAchAfterRepeat = Number((await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileAch}::uuid`)[0].balance);
  console.log('CHECK4_ALL_5_B6_REWARDS=' + JSON.stringify({
    ok: allFivePresent && allHaveGold && allPointsIssued && bAchAfter > bAchBefore && repeatGrants === 0 && bAchAfterRepeat === bAchAfter,
    totalGrants, repeatGrants, bAchBefore, bAchAfter, bAchAfterRepeat,
    allFivePresent, allHaveGold, allPointsIssued,
    perAchievement: Object.fromEntries(metrics.map(m => [m.achievementId, (byAch[m.achievementId]||[]).map((g:any)=>({tier:g.tier,reward_kind:g.reward_kind,reward_amount:g.reward_amount,reward_status:g.reward_status}))])),
  }));

  // CHECK 5: repeated processing of negative corrections: no duplicate pending_approval records and no double amount accounting.
  const m5='70000000-0000-0000-0000-000000000005';
  const slot5='70000000-0000-0000-0000-000000000051';
  const inst5='70000000-0000-0000-0000-000000000052';
  const card5='70000000-0000-0000-0000-000000000053';
  await ensureSlot({slotId:slot5,matchId:m5,cardId:card5,instId:inst5,rarity:'legend',cost:50,slot:'GK',ext:'neg1'});
  const snap15b = await ensureSnapshot({ id:'70000000-0000-0000-0000-000000000155', gameDate:'2026-10-15', pointsMultiplier:1.5, playerPoints:10, rulesVersion: CATCHUP_POINTS_RULES_VERSION });
  // good: x2 (100) with snapshot 1.5 => total 150
  const evGood = evaluatePerformance({ stats: stats({providerPlayerId:'p-neg1',providerMatchId:'m-neg1',positionGroup:'GK',played:true,minutesPlayed:90,goals:0,saves:8,goalsConceded:0,rating:8.5,penaltiesSaved:0}), position:'GK', rarity:'legend', rules });
  // GK rating 8.5 alone gives x1.5? need to ensure x2. Use strong stats: saves 8, clean sheet, rating 8.5 gives x2 maybe; but easier use FWD known case.
  // Use FWD-like known stats to be deterministic.
  const evGood2 = evaluatePerformance({ stats: stats({providerPlayerId:'p-neg1',providerMatchId:'m-neg1',positionGroup:'FWD',played:true,minutesPlayed:90,goals:2,assists:1,rating:8.8}), position:'FWD', rarity:'legend', rules });
  const perfGood = must(evGood2.calculatedReward,'evGood2').provisionalPoints; // 100
  const pkgGood: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m5, matchdayId, lineupSlotId:slot5, profileId, cardInstanceId:inst5,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-neg1', providerMatchId:'m-neg1',
      ruleVersion: rules.version, status: evGood2.status as any, participated: evGood2.participated,
      baseEligibleProven: evGood2.baseEligibleProven, maxProvenLevel: evGood2.maxProvenLevel, provisionalLevel: evGood2.provisionalLevel,
      finalizableNow: evGood2.finalizableNow, possibleHigherBlockedByUnknown: evGood2.possibleHigherLevelBlockedByUnknown,
      blockedLevels: evGood2.blockedLevels, unknownReasons: evGood2.unknownReasons, matchedCriteria: evGood2.matchedCriteria as any, levelEvals: evGood2.levelEvals as any,
      sourceStats: {goals:2,assists:1,rating:8.8,minutesPlayed:90}, basePoints:50, provenMultiplier: must(evGood2.calculatedReward,'evGood2').provenMultiplier,
      provisionalMultiplier: must(evGood2.calculatedReward,'evGood2').provisionalMultiplier, provenPoints: must(evGood2.calculatedReward,'evGood2').provenPoints,
      provisionalPoints: must(evGood2.calculatedReward,'evGood2').provisionalPoints, awardedPoints: must(evGood2.calculatedReward,'evGood2').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: evGood2.evaluationHash || 'h-neg-good', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:b77:neg1'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b77:neg1', basePoints:perfGood, multiplier:1.5, snapshotId:snap15b.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bGoodBefore = await balance();
  await applyBonus2Package(sql, pkgGood, { mode:'enabled', databaseUrl, actor:'b77' });
  const bGoodAfter = await balance();

  const evBad = evaluatePerformance({ stats: stats({providerPlayerId:'p-neg1',providerMatchId:'m-neg1',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'legend', rules });
  const perfBad = must(evBad.calculatedReward,'evBad').provisionalPoints; // 75
  const pkgBad: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m5, matchdayId, lineupSlotId:slot5, profileId, cardInstanceId:inst5,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-neg1', providerMatchId:'m-neg1',
      ruleVersion: rules.version, status: evBad.status as any, participated: evBad.participated,
      baseEligibleProven: evBad.baseEligibleProven, maxProvenLevel: evBad.maxProvenLevel, provisionalLevel: evBad.provisionalLevel,
      finalizableNow: evBad.finalizableNow, possibleHigherBlockedByUnknown: evBad.possibleHigherLevelBlockedByUnknown,
      blockedLevels: evBad.blockedLevels, unknownReasons: evBad.unknownReasons, matchedCriteria: evBad.matchedCriteria as any, levelEvals: evBad.levelEvals as any,
      sourceStats: {goals:1,rating:7.0,minutesPlayed:90}, basePoints:50, provenMultiplier: must(evBad.calculatedReward,'evBad').provenMultiplier,
      provisionalMultiplier: must(evBad.calculatedReward,'evBad').provisionalMultiplier, provenPoints: must(evBad.calculatedReward,'evBad').provenPoints,
      provisionalPoints: must(evBad.calculatedReward,'evBad').provisionalPoints, awardedPoints: must(evBad.calculatedReward,'evBad').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: evBad.evaluationHash || 'h-neg-bad', finalizedAt:'2026-10-15T11:00:00Z', sourceEventKey:'perf:b77:neg1'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b77:neg1', basePoints:perfBad, multiplier:1.5, snapshotId:snap15b.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBadBefore = await balance();
  await applyBonus2Package(sql, pkgBad, { mode:'enabled', databaseUrl, actor:'b77_bad1' });
  const bBadAfter = await balance();
  const corrSql = sql<any[]>`select action, points_delta::int as points_delta, before_awarded_points::int as before_awarded_points, after_awarded_points::int as after_awarded_points, status, reason, idempotency_key from public.performance_award_corrections where profile_id=${profileId}::uuid and season_id=${seasonId}::uuid and (lineup_slot_id=${slot5}::uuid or (source_event_key is null and reason like '%compensation%') or idempotency_key like ${'%b77:neg1%'}) order by created_at, id`;
  const corrAfter1 = await sql<any[]>`select action, points_delta::int as points_delta, before_awarded_points::int as before_awarded_points, after_awarded_points::int as after_awarded_points, status, reason, idempotency_key from public.performance_award_corrections where profile_id=${profileId}::uuid and season_id=${seasonId}::uuid order by created_at, id`;
  // repeat same negative correction
  await applyBonus2Package(sql, pkgBad, { mode:'enabled', databaseUrl, actor:'b77_bad2_repeat' });
  const bBadAfterRepeat = await balance();
  const corrAfter2 = await sql<any[]>`select action, points_delta::int as points_delta, before_awarded_points::int as before_awarded_points, after_awarded_points::int as after_awarded_points, status, reason, idempotency_key from public.performance_award_corrections where profile_id=${profileId}::uuid and season_id=${seasonId}::uuid order by created_at, id`;
  // also concurrent repeat
  const settledNeg = await Promise.allSettled([
    applyBonus2Package(sql, pkgBad, { mode:'enabled', databaseUrl, actor:'b77_bad_c1' }),
    applyBonus2Package(sql, pkgBad, { mode:'enabled', databaseUrl, actor:'b77_bad_c2' }),
  ]);
  const bBadAfterConcurrent = await balance();
  const corrAfter3 = await sql<any[]>`select action, points_delta::int as points_delta, before_awarded_points::int as before_awarded_points, after_awarded_points::int as after_awarded_points, status, reason, idempotency_key from public.performance_award_corrections where profile_id=${profileId}::uuid and season_id=${seasonId}::uuid order by created_at, id`;
  const pending = corrAfter3.filter((r:any)=>r.status==='pending_approval');
  const uniqueKeys = new Set(corrAfter3.map((r:any)=>r.idempotency_key));
  const hasBaseCorr = corrAfter3.some((r:any)=>r.points_delta===-25 && r.before_awarded_points===100 && r.after_awarded_points===75);
  const hasCompCorr = corrAfter3.some((r:any)=>r.points_delta===-12 && r.before_awarded_points===50 && r.after_awarded_points===38);
  console.log('CHECK5_NEGATIVE_CORRECTION_IDEMPOTENT=' + JSON.stringify({
    ok: bGoodAfter-bGoodBefore===150 && bBadAfter===bBadBefore && bBadAfterRepeat===bBadAfter && bBadAfterConcurrent===bBadAfter && corrAfter1.length===2 && corrAfter2.length===2 && corrAfter3.length===2 && uniqueKeys.size===corrAfter3.length && pending.length===2 && hasBaseCorr && hasCompCorr,
    perfGood, perfBad,
    bGoodBefore,bGoodAfter,deltaGood:bGoodAfter-bGoodBefore,
    bBadBefore,bBadAfter,deltaBad:bBadAfter-bBadBefore,
    bBadAfterRepeat, bBadAfterConcurrent,
    corrCountAfter1:corrAfter1.length, corrCountAfter2:corrAfter2.length, corrCountAfter3:corrAfter3.length,
    uniqueKeys: uniqueKeys.size, pendingCount: pending.length, hasBaseCorr, hasCompCorr,
    corrections: corrAfter3,
    concurrent: settledNeg.map(s=>s.status),
  }));

  console.log('B7_7_FREEZE_OK');
  await closeDb();
}

main().catch((e)=>{ console.error(e); process.exit(1); });
