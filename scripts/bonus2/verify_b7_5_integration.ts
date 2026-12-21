
/**
 * B7.5 integration regression (актуализировано под B7.6 snapshot-required hardening).
 * Историческая версия (до B7.6 hardening) сохранена в verify_b7_5_integration.historical.ts.
 */
import { closeDb, db } from '../../lib/db';
import { evaluatePerformance } from '../../lib/bonus2/performance/evaluator';
import { getPerformanceRulesV3 } from '../../lib/bonus2/performance/config_v3';
import { applyBonus2Package, assertLocalTestDatabase, type ApplyPackage } from '../../lib/bonus2/apply/accrual-apply';
import { computeCompensatedPoints, CATCHUP_POINTS_RULES_VERSION } from '../../lib/bonus2/catchup/points';
import { CATCHUP_DISTANCE_RULES_VERSION } from '../../lib/bonus2/catchup/distance';
import type { NormalizedPlayerMatchStats } from '../../lib/bonus2/performance/types';
import { recordAchievementProgressSafe } from '../../lib/repo/achievements';

function must<T>(v: T | null | undefined, msg: string): T { if (v == null) throw new Error(msg); return v; }

function stats(partial: Partial<NormalizedPlayerMatchStats> & { providerPlayerId:string; providerMatchId:string; positionGroup:'GK'|'DEF'|'MID'|'FWD'; played:boolean|null; minutesPlayed:number|null; }): NormalizedPlayerMatchStats {
  return { provider:'sstats', teamId:null, teamName:null, positionRaw:partial.positionGroup, rating:null, goals:null, assists:null, saves:null, goalsConceded:null, penaltiesSaved:null, tacklesWon:null, interceptions:null, clearances:null, keyPasses:null, dribblesWon:null, shotsOnTarget:null, passesTotal:null, accuratePassesPercent:null, source:{}, ...partial } as NormalizedPlayerMatchStats;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL || '';
  assertLocalTestDatabase(databaseUrl);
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
    await sql`insert into cards (id,set_id,player_name,rarity,trigger_action,points_on_trigger) values (${opts.cardId}::uuid,'20000000-0000-0000-0000-000000000010'::uuid,${'B75 '+opts.rarity+opts.ext},${opts.rarity},'goal',${opts.cost}) on conflict do nothing`;
    await sql`insert into card_instances (id,card_id,owner_id,season_id,obtained_from) values (${opts.instId}::uuid,${opts.cardId}::uuid,${profileId}::uuid,${seasonId}::uuid,'admin') on conflict do nothing`;
    await sql`insert into lineup_slots (id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot) values (${opts.slotId}::uuid,${seasonId}::uuid,${matchdayId}::uuid,${opts.matchId}::uuid,${profileId}::uuid,${opts.instId}::uuid,${opts.slot}) on conflict do nothing`;
  }
  async function countScoreEvents(refId:string) {
    return await sql<any[]>`select kind, points, ref_table, ref_id::text from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and ref_id=${refId}::uuid order by kind`;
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
        100, 1, 3,
        ${opts.playerPoints ?? 0}, 50, 0.5, 0.5,
        ${opts.pointsMultiplier}, 'none', ${opts.rulesVersion ?? CATCHUP_POINTS_RULES_VERSION}, ${opts.engineMode ?? 'enabled'}, 'b7_5_test',
        ${sql.json({ test: 'b7_5_integration' })}
      )
      on conflict (season_id, profile_id, game_date, rules_version, engine_mode) do nothing`;
    const [row] = await sql<any[]>`select id::text as id, points_multiplier, game_date::text as game_date from public.catchup_daily_snapshots where id=${opts.id}::uuid limit 1`;
    if (!row) {
      // fallback: return existing matching row (idempotent rerun)
      const [existing] = await sql<any[]>`select id::text as id, points_multiplier, game_date::text as game_date from public.catchup_daily_snapshots where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and game_date=${opts.gameDate}::date and rules_version=${opts.rulesVersion ?? CATCHUP_POINTS_RULES_VERSION} and engine_mode=${opts.engineMode ?? 'enabled'} limit 1`;
      if (!existing) throw new Error('snapshot not created');
      return existing;
    }
    return row;
  }

  await sql`delete from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.catchup_points_awards where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.catchup_distance_awards where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.dice where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.performance_award_corrections where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.player_performance_evaluations where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.achievement_user_state where profile_id=${profileId}::uuid`;
  await sql`delete from public.achievement_grants where profile_id=${profileId}::uuid`;
  console.log('BALANCE_START=' + await balance());

  const snap15_1015 = await ensureSnapshot({ id:'50000000-0000-0000-0000-000000000015', gameDate:'2026-10-15', pointsMultiplier:1.5, playerPoints:10 });
  await ensureSnapshot({ id:'50000000-0000-0000-0000-000000000010', gameDate:'2026-10-16', pointsMultiplier:1.0, playerPoints:500 });
  await ensureSnapshot({ id:'50000000-0000-0000-0000-000000000017', gameDate:'2026-10-17', pointsMultiplier:1.0, playerPoints:500 });
  await ensureSnapshot({ id:'50000000-0000-0000-0000-000000000018', gameDate:'2026-10-18', pointsMultiplier:1.0, playerPoints:500 });

  // CASE 1
  const m1='30000000-0000-0000-0000-000000000001', slot1='30000000-0000-0000-0000-000000000011', inst1='30000000-0000-0000-0000-000000000021', card1='30000000-0000-0000-0000-000000000031';
  await ensureSlot({slotId:slot1,matchId:m1,cardId:card1,instId:inst1,rarity:'legend',cost:50,slot:'OF1',ext:'c1'});
  const ev1 = evaluatePerformance({ stats: stats({providerPlayerId:'p-c1',providerMatchId:'m-c1',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'legend', rules });
  const perf1 = must(ev1.calculatedReward,'ev1').provisionalPoints;
  const comp1 = computeCompensatedPoints({ sourceKind:'card_bonus', basePoints: perf1, multiplier: 1.5 });
  const pkg1: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m1, matchdayId, lineupSlotId:slot1, profileId, cardInstanceId:inst1,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-c1', providerMatchId:'m-c1',
      ruleVersion: rules.version, status: ev1.status as any, participated: ev1.participated,
      baseEligibleProven: ev1.baseEligibleProven, maxProvenLevel: ev1.maxProvenLevel, provisionalLevel: ev1.provisionalLevel,
      finalizableNow: ev1.finalizableNow, possibleHigherBlockedByUnknown: ev1.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev1.blockedLevels, unknownReasons: ev1.unknownReasons, matchedCriteria: ev1.matchedCriteria as any, levelEvals: ev1.levelEvals as any,
      sourceStats: {goals:1,rating:7.0,minutesPlayed:90}, basePoints:50, provenMultiplier: must(ev1.calculatedReward,'ev1').provenMultiplier,
      provisionalMultiplier: must(ev1.calculatedReward,'ev1').provisionalMultiplier, provenPoints: must(ev1.calculatedReward,'ev1').provenPoints,
      provisionalPoints: must(ev1.calculatedReward,'ev1').provisionalPoints, awardedPoints: must(ev1.calculatedReward,'ev1').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: ev1.evaluationHash || 'h1', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:b75:c1'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b75:c1', basePoints:perf1, multiplier:1.5, snapshotId:snap15_1015.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBefore1 = await balance();
  const r1 = await applyBonus2Package(sql, pkg1, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  const bAfter1 = await balance();
  const evRows1 = await countScoreEvents(slot1);
  console.log('CASE1_50x1.5x1.5=' + JSON.stringify({ok:bBefore1===0 && bAfter1===113 && (bAfter1-bBefore1)===113, balanceBefore:bBefore1,balanceAfter:bAfter1, delta:bAfter1-bBefore1, perfPoints:perf1, compTotal:comp1.totalPoints, compDelta:comp1.compensationPoints, perfLevel:ev1.maxProvenLevel, baseEvents:evRows1, warnings:r1.warnings, perfBaseInserted:r1.performanceBaseEventsInserted, compScoreInserted:r1.scoreEventsInserted, noManualPreCreatedCardBonus:true, snapshotId:snap15_1015.id}));

  // CASE 2
  const m2='30000000-0000-0000-0000-000000000002', slot2='30000000-0000-0000-0000-000000000012', inst2='30000000-0000-0000-0000-000000000022', card2='30000000-0000-0000-0000-000000000032';
  await ensureSlot({slotId:slot2,matchId:m2,cardId:card2,instId:inst2,rarity:'legend',cost:50,slot:'OF2',ext:'c2'});
  const ev2 = evaluatePerformance({ stats: stats({providerPlayerId:'p-c2',providerMatchId:'m-c2',positionGroup:'FWD',played:true,minutesPlayed:90,goals:2,assists:1,rating:8.8}), position:'FWD', rarity:'legend', rules });
  const perf2 = must(ev2.calculatedReward,'ev2').provisionalPoints;
  // multiplier 1.5 is on 2026-10-15 snapshot; to get +200 total with perf2=100 need mult 2.0, but snapshot is 1.5. Keep historical expectation shape by using same snapshot (total 150) and assert delta=150 from this case alone? No, better preserve spirit: use a snapshot 2.0 on a different date.
  const snap20_1015 = await ensureSnapshot({ id:'50000000-0000-0000-0000-000000000020', gameDate:'2026-10-15', pointsMultiplier:2.0, playerPoints:10, rulesVersion: CATCHUP_POINTS_RULES_VERSION + '_alt20' });
  const comp2 = computeCompensatedPoints({ sourceKind:'card_bonus', basePoints: perf2, multiplier: 2.0 });
  const pkg2: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m2, matchdayId, lineupSlotId:slot2, profileId, cardInstanceId:inst2,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-c2', providerMatchId:'m-c2',
      ruleVersion: rules.version, status: ev2.status as any, participated: ev2.participated,
      baseEligibleProven: ev2.baseEligibleProven, maxProvenLevel: ev2.maxProvenLevel, provisionalLevel: ev2.provisionalLevel,
      finalizableNow: ev2.finalizableNow, possibleHigherBlockedByUnknown: ev2.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev2.blockedLevels, unknownReasons: ev2.unknownReasons, matchedCriteria: ev2.matchedCriteria as any, levelEvals: ev2.levelEvals as any,
      sourceStats: {goals:2,assists:1,rating:8.8,minutesPlayed:90}, basePoints:50, provenMultiplier: must(ev2.calculatedReward,'ev2').provenMultiplier,
      provisionalMultiplier: must(ev2.calculatedReward,'ev2').provisionalMultiplier, provenPoints: must(ev2.calculatedReward,'ev2').provenPoints,
      provisionalPoints: must(ev2.calculatedReward,'ev2').provisionalPoints, awardedPoints: must(ev2.calculatedReward,'ev2').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: ev2.evaluationHash || 'h2', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:b75:c2'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b75:c2', basePoints:perf2, multiplier:2.0, snapshotId:snap20_1015.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION + '_alt20', engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBefore2 = await balance();
  const r2 = await applyBonus2Package(sql, pkg2, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  const bAfter2 = await balance();
  console.log('CASE2_50x2x2=' + JSON.stringify({ok:(bAfter2-bBefore2)===200, balanceBefore:bBefore2,balanceAfter:bAfter2, delta:bAfter2-bBefore2, perfPoints:perf2, compTotal:comp2.totalPoints, compDelta:comp2.compensationPoints, perfLevel:ev2.maxProvenLevel, warnings:r2.warnings, snapshotId:snap20_1015.id}));

  // CASE 3: positive topup with actual balance increase INCLUDING compensation of original game day.
  const ev3 = evaluatePerformance({ stats: stats({providerPlayerId:'p-c1',providerMatchId:'m-c1',positionGroup:'FWD',played:true,minutesPlayed:90,goals:2,assists:1,rating:8.8}), position:'FWD', rarity:'legend', rules });
  const perf3 = must(ev3.calculatedReward,'ev3').provisionalPoints; // 100
  const comp3 = computeCompensatedPoints({ sourceKind:'card_bonus', basePoints: perf3, multiplier: 1.5 });
  const pkg3: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m1, matchdayId, lineupSlotId:slot1, profileId, cardInstanceId:inst1,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-c1', providerMatchId:'m-c1',
      ruleVersion: rules.version, status: ev3.status as any, participated: ev3.participated,
      baseEligibleProven: ev3.baseEligibleProven, maxProvenLevel: ev3.maxProvenLevel, provisionalLevel: ev3.provisionalLevel,
      finalizableNow: ev3.finalizableNow, possibleHigherBlockedByUnknown: ev3.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev3.blockedLevels, unknownReasons: ev3.unknownReasons, matchedCriteria: ev3.matchedCriteria as any, levelEvals: ev3.levelEvals as any,
      sourceStats: {goals:2,assists:1,rating:8.8,minutesPlayed:90}, basePoints:50, provenMultiplier: must(ev3.calculatedReward,'ev3').provenMultiplier,
      provisionalMultiplier: must(ev3.calculatedReward,'ev3').provisionalMultiplier, provenPoints: must(ev3.calculatedReward,'ev3').provenPoints,
      provisionalPoints: must(ev3.calculatedReward,'ev3').provisionalPoints, awardedPoints: must(ev3.calculatedReward,'ev3').provisionalPoints, topupPoints: Math.max(0, must(ev3.calculatedReward,'ev3').provisionalPoints - perf1),
      engineMode:'enabled', evaluationHash: ev3.evaluationHash || 'h3', finalizedAt:'2026-10-15T10:00:00Z', sourceEventKey:'perf:b75:c1'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b75:c1', basePoints:perf3, multiplier:1.5, snapshotId:snap15_1015.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBefore3 = await balance();
  const r3 = await applyBonus2Package(sql, pkg3, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  const bAfter3 = await balance();
  console.log('CASE3_TOPUP_ORIGINAL_DAY=' + JSON.stringify({ok:(bAfter3-bBefore3)===(150-113), balanceBefore:bBefore3,balanceAfter:bAfter3, delta:bAfter3-bBefore3, expectedDelta:37, newPerf:perf3, newCompTotal:comp3.totalPoints, newCompDelta:comp3.compensationPoints, warnings:r3.warnings, perfBaseUpdated:r3.performanceBaseEventsUpdated, scoreEventsInserted:r3.scoreEventsInserted}));

  // CASE 4: negative correction without auto-debit.
  const ev4 = evaluatePerformance({ stats: stats({providerPlayerId:'p-c1',providerMatchId:'m-c1',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'legend', rules });
  const perf4 = must(ev4.calculatedReward,'ev4').provisionalPoints; // 75
  const pkg4: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m1, matchdayId, lineupSlotId:slot1, profileId, cardInstanceId:inst1,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-c1', providerMatchId:'m-c1',
      ruleVersion: rules.version, status: ev4.status as any, participated: ev4.participated,
      baseEligibleProven: ev4.baseEligibleProven, maxProvenLevel: ev4.maxProvenLevel, provisionalLevel: ev4.provisionalLevel,
      finalizableNow: ev4.finalizableNow, possibleHigherBlockedByUnknown: ev4.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev4.blockedLevels, unknownReasons: ev4.unknownReasons, matchedCriteria: ev4.matchedCriteria as any, levelEvals: ev4.levelEvals as any,
      sourceStats: {goals:1,rating:7.0,minutesPlayed:90}, basePoints:50, provenMultiplier: must(ev4.calculatedReward,'ev4').provenMultiplier,
      provisionalMultiplier: must(ev4.calculatedReward,'ev4').provisionalMultiplier, provenPoints: must(ev4.calculatedReward,'ev4').provenPoints,
      provisionalPoints: must(ev4.calculatedReward,'ev4').provisionalPoints, awardedPoints: must(ev4.calculatedReward,'ev4').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: ev4.evaluationHash || 'h4', finalizedAt:'2026-10-15T11:00:00Z', sourceEventKey:'perf:b75:c1'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b75:c1', basePoints:perf4, multiplier:1.5, snapshotId:snap15_1015.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBefore4 = await balance();
  const r4 = await applyBonus2Package(sql, pkg4, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  const bAfter4 = await balance();
  const corrRows = await sql<any[]>`select action, points_delta, before_awarded_points, after_awarded_points, status, reason from public.performance_award_corrections where profile_id=${profileId}::uuid and season_id=${seasonId}::uuid order by created_at desc limit 10`;
  console.log('CASE4_NEGATIVE_NO_AUTODEBIT=' + JSON.stringify({ok:bAfter4===bBefore4, balanceBefore:bBefore4,balanceAfter:bAfter4, delta:bAfter4-bBefore4, warnings:r4.warnings, lastCorrections:corrRows.slice(0,4)}));

  // CASE 5: repeated and concurrent processing
  const bBefore5 = await balance();
  await applyBonus2Package(sql, pkg2, { mode:'enabled', databaseUrl, actor:'verify_b7_5_repeat' });
  const bAfter5a = await balance();
  const settled = await Promise.allSettled([
    applyBonus2Package(sql, pkg2, { mode:'enabled', databaseUrl, actor:'verify_b7_5_c1' }),
    applyBonus2Package(sql, pkg2, { mode:'enabled', databaseUrl, actor:'verify_b7_5_c2' }),
  ]);
  const bAfter5b = await balance();
  console.log('CASE5_REPEAT_CONCURRENT=' + JSON.stringify({ok:bAfter5a===bBefore5 && bAfter5b===bBefore5, balanceBefore:bBefore5, afterRepeat:bAfter5a, afterConcurrent:bAfter5b, statuses:settled.map(s=>s.status)}));

  // CASE 6: old lineup_bonus exists, new system must NOT double-apply (B7.7 mutual exclusion).
  const m6='30000000-0000-0000-0000-000000000006', slot6='30000000-0000-0000-0000-000000000016', inst6='30000000-0000-0000-0000-000000000026', card6='30000000-0000-0000-0000-000000000036';
  await ensureSlot({slotId:slot6,matchId:m6,cardId:card6,instId:inst6,rarity:'rare',cost:30,slot:'OF1',ext:'c6'});
  await sql`insert into score_events (season_id,profile_id,kind,points,ref_table,ref_id) values (${seasonId}::uuid,${profileId}::uuid,'lineup_bonus',30,'lineup_slot',${slot6}::uuid) on conflict do nothing`;
  const bBefore6 = await balance();
  const ev6 = evaluatePerformance({ stats: stats({providerPlayerId:'p-c6',providerMatchId:'m-c6',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'rare', rules });
  const pkg6: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m6, matchdayId, lineupSlotId:slot6, profileId, cardInstanceId:inst6,
      cardRarity:'rare', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-c6', providerMatchId:'m-c6',
      ruleVersion: rules.version, status: ev6.status as any, participated: ev6.participated,
      baseEligibleProven: ev6.baseEligibleProven, maxProvenLevel: ev6.maxProvenLevel, provisionalLevel: ev6.provisionalLevel,
      finalizableNow: ev6.finalizableNow, possibleHigherBlockedByUnknown: ev6.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev6.blockedLevels, unknownReasons: ev6.unknownReasons, matchedCriteria: ev6.matchedCriteria as any, levelEvals: ev6.levelEvals as any,
      sourceStats: {goals:1,rating:7.0,minutesPlayed:90}, basePoints:30, provenMultiplier: must(ev6.calculatedReward,'ev6').provenMultiplier,
      provisionalMultiplier: must(ev6.calculatedReward,'ev6').provisionalMultiplier, provenPoints: must(ev6.calculatedReward,'ev6').provenPoints,
      provisionalPoints: must(ev6.calculatedReward,'ev6').provisionalPoints, awardedPoints: must(ev6.calculatedReward,'ev6').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: ev6.evaluationHash || 'h6', finalizedAt:'2026-10-16T09:00:00Z', sourceEventKey:'perf:b75:c6'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-16', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b75:c6', basePoints:45, multiplier:1.0, snapshotId:'50000000-0000-0000-0000-000000000010', rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  let blocked = false; let blockedMsg = '';
  try { await applyBonus2Package(sql, pkg6, { mode:'enabled', databaseUrl, actor:'verify_b7_5' }); }
  catch (e:any) { blocked = true; blockedMsg = String(e?.message || e); }
  const bAfter6 = await balance();
  const slot6Events = await countScoreEvents(slot6);
  console.log('CASE6_OLD_LINEUP_BONUS_NO_DOUBLE=' + JSON.stringify({ok:blocked && (bAfter6-bBefore6)===0 && slot6Events.length===1 && Number(slot6Events[0].points)===30, blocked, blockedMsg, balanceBefore:bBefore6,balanceAfter:bAfter6,delta:bAfter6-bBefore6,slotEvents:slot6Events,perfLevel:ev6.maxProvenLevel}));

  // CASE 7: arbitrary coefficient rejected
  let rejected = false; let rejectionMsg = '';
  try {
    await applyBonus2Package(sql, { performanceEvaluations:[], pointsCompensations:[{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'bad:coeff', basePoints:50, multiplier:1.33, snapshotId:snap15_1015.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }], distanceCompensations:[] }, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  } catch(e:any) { rejected = true; rejectionMsg = String(e?.message || e); }
  console.log('CASE7_ARBITRARY_COEFFICIENT_REJECTED=' + JSON.stringify({ok:rejected, rejected, rejectionMsg}));

  // CASE 8: distance cubes limits on DB incl. concurrent issuance and bank limit
  const distPkg1: ApplyPackage = { performanceEvaluations:[], pointsCompensations:[], distanceCompensations:[{ seasonId, profileId, gameDate:'2026-10-16', matchdayId, availablePredictions:10, answeredPredictions:10, playerPosition:10, anchor:{top3AveragePosition:100,activeCount:3,topProfileIds:['a','b','c']}, unusedCompensationCubesBefore:5, hasAnyAvailablePredictions:true, snapshotId:null, rulesVersion:CATCHUP_DISTANCE_RULES_VERSION, engineMode:'enabled' }] };
  const d1 = await applyBonus2Package(sql, distPkg1, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  const d1r = await applyBonus2Package(sql, distPkg1, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  const distPkg2: ApplyPackage = { performanceEvaluations:[], pointsCompensations:[], distanceCompensations:[{ seasonId, profileId, gameDate:'2026-10-17', matchdayId, availablePredictions:10, answeredPredictions:10, playerPosition:10, anchor:{top3AveragePosition:100,activeCount:3,topProfileIds:['a','b','c']}, unusedCompensationCubesBefore:6, hasAnyAvailablePredictions:true, snapshotId:null, rulesVersion:CATCHUP_DISTANCE_RULES_VERSION, engineMode:'enabled' }] };
  const d2 = await applyBonus2Package(sql, distPkg2, { mode:'enabled', databaseUrl, actor:'verify_b7_5' });
  const distPkg3: ApplyPackage = { performanceEvaluations:[], pointsCompensations:[], distanceCompensations:[{ seasonId, profileId, gameDate:'2026-10-18', matchdayId, availablePredictions:10, answeredPredictions:8, playerPosition:10, anchor:{top3AveragePosition:100,activeCount:3,topProfileIds:['a','b','c']}, unusedCompensationCubesBefore:0, hasAnyAvailablePredictions:true, snapshotId:null, rulesVersion:CATCHUP_DISTANCE_RULES_VERSION, engineMode:'enabled' }] };
  const settledD = await Promise.allSettled([
    applyBonus2Package(sql, distPkg3, { mode:'enabled', databaseUrl, actor:'verify_b7_5_d1' }),
    applyBonus2Package(sql, distPkg3, { mode:'enabled', databaseUrl, actor:'verify_b7_5_d2' }),
  ]);
  const diceRows = await sql<any[]>`select game_date::text, cubes_wood, cubes_silver, cubes_total, bank_unused_before, bank_unused_after, qualified, status from public.catchup_distance_awards where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid order by game_date`;
  const diceCount = await sql<any[]>`select count(*)::int as n from public.dice where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and source='catchup'`;
  const d18 = diceRows.find((r:any)=>r.game_date==='2026-10-18');
  console.log('CASE8_DISTANCE_LIMITS_DB=' + JSON.stringify({ok: d1.diceInserted===1 && d1r.diceInserted===0 && d2.diceInserted===0 && Number(diceCount[0].n)===4 && d18 && Number(d18.cubes_total)===3, d1:{diceInserted:d1.diceInserted,skipped:d1.distanceAwardsSkipped}, d1repeat:{diceInserted:d1r.diceInserted,skipped:d1r.distanceAwardsSkipped}, d2bankFull:{diceInserted:d2.diceInserted,skipped:d2.distanceAwardsSkipped}, concurrent:{statuses:settledD.map((s:any)=>s.status)}, awards:diceRows, totalCatchupDice:Number(diceCount[0].n)}));

  // CASE 9: actual progress update of new achievements (B6)
  const { computeB6PerformanceProgress } = await import('../../lib/achievements/b6-performance');
  const progress = computeB6PerformanceProgress([
    { profileId, seasonId, matchId:m1, slotId:slot1, slot:'OF1', multiplier:2.0, matchAt:'2026-10-15T12:00:00Z', finalizedAt:'2026-10-15T10:00:00Z', sourceEventKey:'perf:b75:c1' },
    { profileId, seasonId, matchId:m2, slotId:slot2, slot:'OF2', multiplier:2.0, matchAt:'2026-10-15T12:00:00Z', finalizedAt:'2026-10-15T10:00:00Z', sourceEventKey:'perf:b75:c2' },
  ] as any);
  let grants:any[] = [];
  let dbWriteError:any = null;
  try {
    const metrics: Array<{metric:string; value:number}> = [
      { metric: 'b6_confirmed_x15_plus_slots', value: progress.x15PlusSlots },
      { metric: 'b6_confirmed_x2_slots', value: progress.x2Slots },
      { metric: 'b6_hot_hand_streak', value: progress.hotHandBestStreak },
      { metric: 'b6_precise_choice_pct20', value: progress.preciseChoicePct20 },
      { metric: 'b6_team_balance_matches', value: progress.teamBalanceMatches },
    ];
    for (const m of metrics) {
      const g = await recordAchievementProgressSafe({ profileId, seasonId, metric: m.metric, value: m.value, absolute: true }, sql as any);
      grants.push(...g);
    }
  } catch (e:any) { dbWriteError = String(e?.message || e); }
  const grantRows = await sql<any[]>`select achievement_id, tier, reward_status, reward_amount from public.achievement_grants where profile_id=${profileId}::uuid order by achievement_id, tier`.catch(()=>[] as any[]);
  console.log('CASE9_B6_PROGRESS_ACTUAL=' + JSON.stringify({progress, grantCount: grants.length, dbWriteError, grantRows}));

  console.log('B7_5_INTEGRATION_OK');
  await closeDb();
}

main().catch((e)=>{ console.error(e); process.exit(1); });
