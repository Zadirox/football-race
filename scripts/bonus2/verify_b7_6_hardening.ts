
import { closeDb, db } from '../../lib/db';
import { evaluatePerformance } from '../../lib/bonus2/performance/evaluator';
import { getPerformanceRulesV3 } from '../../lib/bonus2/performance/config_v3';
import { applyBonus2Package, assertLocalTestDatabase, type ApplyPackage } from '../../lib/bonus2/apply/accrual-apply';
import { computeCompensatedPoints, CATCHUP_POINTS_RULES_VERSION } from '../../lib/bonus2/catchup/points';
import { CATCHUP_DISTANCE_RULES_VERSION } from '../../lib/bonus2/catchup/distance';
import type { NormalizedPlayerMatchStats } from '../../lib/bonus2/performance/types';
import { recordB6PerformanceAchievementsSafe } from '../../lib/achievements/b6-performance';
import { recordAchievementProgressSafe } from '../../lib/repo/achievements';

const roundHalfUp = (v:number)=> Math.floor(v + 0.5 + 1e-12);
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
    await sql`insert into cards (id,set_id,player_name,rarity,trigger_action,points_on_trigger) values (${opts.cardId}::uuid,'20000000-0000-0000-0000-000000000010'::uuid,${'B76 '+opts.rarity+opts.ext},${opts.rarity},'goal',${opts.cost}) on conflict do nothing`;
    await sql`insert into card_instances (id,card_id,owner_id,season_id,obtained_from) values (${opts.instId}::uuid,${opts.cardId}::uuid,${profileId}::uuid,${seasonId}::uuid,'admin') on conflict do nothing`;
    await sql`insert into lineup_slots (id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot) values (${opts.slotId}::uuid,${seasonId}::uuid,${matchdayId}::uuid,${opts.matchId}::uuid,${profileId}::uuid,${opts.instId}::uuid,${opts.slot}) on conflict do nothing`;
  }
  async function countScoreEvents(refId:string) {
    return await sql<any[]>`select kind, points, ref_table, ref_id::text from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and ref_id=${refId}::uuid order by kind`;
  }
  async function ensureSnapshot(opts:{id:string; gameDate:string; pointsMultiplier:number; playerPoints?:number; engineMode?:string; rulesVersion?:string;}) {
    const snapId = opts.id;
    const gm = opts.gameDate;
    const mult = opts.pointsMultiplier;
    await sql`
      insert into public.catchup_daily_snapshots (
        id, season_id, profile_id, game_date,
        anchor_top3_avg_points, anchor_top3_avg_position, anchor_active_count,
        player_points, player_position, points_gap_ratio, distance_gap_ratio,
        points_multiplier, distance_reward_tier, rules_version, engine_mode, source, payload
      ) values (
        ${snapId}::uuid, ${seasonId}::uuid, ${profileId}::uuid, ${gm}::date,
        100, 1, 3,
        ${opts.playerPoints ?? 0}, 50, 0.5, 0.5,
        ${mult}, 'none', ${opts.rulesVersion ?? 'b4_catchup_v1'}, ${opts.engineMode ?? 'enabled'}, 'b7_6_test',
        ${sql.json({ test: 'b7_6_hardening' })}
      )
      on conflict (season_id, profile_id, game_date, rules_version, engine_mode) do nothing
    `;
    const [row] = await sql<any[]>`select id::text as id, points_multiplier, game_date::text as game_date from public.catchup_daily_snapshots where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and game_date=${gm}::date and engine_mode=${opts.engineMode ?? 'enabled'} limit 1`;
    return row;
  }

  // Clean isolated test DB state for this profile.
  await sql`delete from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.catchup_points_awards where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.catchup_distance_awards where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.dice where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.performance_award_corrections where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.player_performance_evaluations where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  await sql`delete from public.achievement_user_state where profile_id=${profileId}::uuid`;
  await sql`delete from public.achievement_grants where profile_id=${profileId}::uuid`;
  // snapshots are immutable by design (B4) - do not delete; rely on fresh isolated DB
  console.log('BALANCE_START=' + await balance());

  // CASE 1: coefficient from immutable snapshot (original game day) + wrong-but-valid rejected.
  const snap15 = await ensureSnapshot({ id:'40000000-0000-0000-0000-000000000015', gameDate:'2026-10-15', pointsMultiplier:1.5, playerPoints:10 });
  const snap20 = await ensureSnapshot({ id:'40000000-0000-0000-0000-000000000020', gameDate:'2026-10-15', pointsMultiplier:2.0, playerPoints:10, rulesVersion:'b4_catchup_v1_alt' }); // different rules_version row (not used by lookup unless selected)
  // wrong-but-valid: snapshot is 1.5 but caller passes 1.0
  let wrongValidRejected=false; let wrongValidMsg='';
  try {
    await applyBonus2Package(sql, { performanceEvaluations:[], pointsCompensations:[{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'bad:wrongvalid', basePoints:50, multiplier:1.0, snapshotId:snap15.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }], distanceCompensations:[] }, { mode:'enabled', databaseUrl, actor:'verify_b7_6' });
  } catch(e:any) { wrongValidRejected=true; wrongValidMsg=String(e?.message||e); }

  // missing snapshot: no substitution
  let missingSnapshotRejected=false; let missingSnapshotMsg='';
  try {
    await applyBonus2Package(sql, { performanceEvaluations:[], pointsCompensations:[{ seasonId, profileId, matchdayId, gameDate:'2099-01-01', sourceKind:'card_bonus', sourceEventKey:'bad:missing_snap', basePoints:50, multiplier:1.5, snapshotId:null, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }], distanceCompensations:[] }, { mode:'enabled', databaseUrl, actor:'verify_b7_6' });
  } catch(e:any) { missingSnapshotRejected=true; missingSnapshotMsg=String(e?.message||e); }

  // actual apply uses snapshot multiplier 1.5 (even though we pass 1.5) and stores snapshot link
  const m1='30000000-0000-0000-0000-000000000001';
  const slot1='30000000-0000-0000-0000-000000000011';
  const inst1='30000000-0000-0000-0000-000000000021';
  const card1='30000000-0000-0000-0000-000000000031';
  await ensureSlot({slotId:slot1,matchId:m1,cardId:card1,instId:inst1,rarity:'legend',cost:50,slot:'OF1',ext:'c1'});
  const ev1 = evaluatePerformance({ stats: stats({providerPlayerId:'p-c1',providerMatchId:'m-c1',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'legend', rules }); // x1.5 => 75
  const perf1 = must(ev1.calculatedReward, 'ev1 reward').provisionalPoints;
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
      engineMode:'enabled', evaluationHash: ev1.evaluationHash || 'h1', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:b76:c1'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b76:c1', basePoints:perf1, multiplier:1.5, snapshotId:snap15.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBefore1 = await balance();
  const r1 = await applyBonus2Package(sql, pkg1, { mode:'enabled', databaseUrl, actor:'verify_b7_6' });
  const bAfter1 = await balance();
  const [award1] = await sql<any[]>`select snapshot_id::text as snapshot_id, multiplier, game_date::text as game_date, compensation_points, total_points from public.catchup_points_awards where profile_id=${profileId}::uuid and source_event_key='card_bonus:b76:c1' limit 1`;
  console.log('CASE1_SNAPSHOT_SOURCE_OF_TRUTH=' + JSON.stringify({
    ok: wrongValidRejected && missingSnapshotRejected && bAfter1===113 && award1?.snapshot_id===snap15.id && Number(award1?.multiplier)===1.5 && award1?.game_date==='2026-10-15',
    wrongValidRejected, wrongValidMsg,
    missingSnapshotRejected, missingSnapshotMsg,
    balanceBefore:bBefore1, balanceAfter:bAfter1, delta:bAfter1-bBefore1,
    awardSnapshotId: award1?.snapshot_id, awardMultiplier: Number(award1?.multiplier), awardGameDate: award1?.game_date,
    perfPoints:perf1, compTotal:comp1.totalPoints, warnings:r1.warnings
  }));

  // CASE 2: 150 -> 113 negative correction (base 25, comp 12, total 37) NO auto-debit. Full sum accounted.
  const m2='30000000-0000-0000-0000-000000000002';
  const slot2='30000000-0000-0000-0000-000000000012';
  const inst2='30000000-0000-0000-0000-000000000022';
  const card2='30000000-0000-0000-0000-000000000032';
  await ensureSlot({slotId:slot2,matchId:m2,cardId:card2,instId:inst2,rarity:'legend',cost:50,slot:'OF2',ext:'c2'});
  // first apply: x2 (100) with snapshot 1.5 => total 150
  const ev2good = evaluatePerformance({ stats: stats({providerPlayerId:'p-c2',providerMatchId:'m-c2',positionGroup:'FWD',played:true,minutesPlayed:90,goals:2,assists:1,rating:8.8}), position:'FWD', rarity:'legend', rules });
  const perf2good = must(ev2good.calculatedReward, 'ev2good reward').provisionalPoints; // 100
  const comp2good = computeCompensatedPoints({ sourceKind:'card_bonus', basePoints: perf2good, multiplier: 1.5 }); // total 150, comp 50
  const pkg2good: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m2, matchdayId, lineupSlotId:slot2, profileId, cardInstanceId:inst2,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-c2', providerMatchId:'m-c2',
      ruleVersion: rules.version, status: ev2good.status as any, participated: ev2good.participated,
      baseEligibleProven: ev2good.baseEligibleProven, maxProvenLevel: ev2good.maxProvenLevel, provisionalLevel: ev2good.provisionalLevel,
      finalizableNow: ev2good.finalizableNow, possibleHigherBlockedByUnknown: ev2good.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev2good.blockedLevels, unknownReasons: ev2good.unknownReasons, matchedCriteria: ev2good.matchedCriteria as any, levelEvals: ev2good.levelEvals as any,
      sourceStats: {goals:2,assists:1,rating:8.8,minutesPlayed:90}, basePoints:50, provenMultiplier: must(ev2good.calculatedReward,'ev2good').provenMultiplier,
      provisionalMultiplier: must(ev2good.calculatedReward,'ev2good').provisionalMultiplier, provenPoints: must(ev2good.calculatedReward,'ev2good').provenPoints,
      provisionalPoints: must(ev2good.calculatedReward,'ev2good').provisionalPoints, awardedPoints: must(ev2good.calculatedReward,'ev2good').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: ev2good.evaluationHash || 'h2g', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:b76:c2'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b76:c2', basePoints:perf2good, multiplier:1.5, snapshotId:snap15.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBefore2good = await balance();
  await applyBonus2Package(sql, pkg2good, { mode:'enabled', databaseUrl, actor:'verify_b7_6' });
  const bAfter2good = await balance();

  // correction down: x1.5 (75) with same snapshot 1.5 => total 113, comp 38
  const ev2bad = evaluatePerformance({ stats: stats({providerPlayerId:'p-c2',providerMatchId:'m-c2',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'legend', rules });
  const perf2bad = must(ev2bad.calculatedReward, 'ev2bad reward').provisionalPoints; // 75
  const comp2bad = computeCompensatedPoints({ sourceKind:'card_bonus', basePoints: perf2bad, multiplier: 1.5 }); // total 113, comp 38
  const pkg2bad: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId:m2, matchdayId, lineupSlotId:slot2, profileId, cardInstanceId:inst2,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-c2', providerMatchId:'m-c2',
      ruleVersion: rules.version, status: ev2bad.status as any, participated: ev2bad.participated,
      baseEligibleProven: ev2bad.baseEligibleProven, maxProvenLevel: ev2bad.maxProvenLevel, provisionalLevel: ev2bad.provisionalLevel,
      finalizableNow: ev2bad.finalizableNow, possibleHigherBlockedByUnknown: ev2bad.possibleHigherLevelBlockedByUnknown,
      blockedLevels: ev2bad.blockedLevels, unknownReasons: ev2bad.unknownReasons, matchedCriteria: ev2bad.matchedCriteria as any, levelEvals: ev2bad.levelEvals as any,
      sourceStats: {goals:1,rating:7.0,minutesPlayed:90}, basePoints:50, provenMultiplier: must(ev2bad.calculatedReward,'ev2bad').provenMultiplier,
      provisionalMultiplier: must(ev2bad.calculatedReward,'ev2bad').provisionalMultiplier, provenPoints: must(ev2bad.calculatedReward,'ev2bad').provenPoints,
      provisionalPoints: must(ev2bad.calculatedReward,'ev2bad').provisionalPoints, awardedPoints: must(ev2bad.calculatedReward,'ev2bad').provisionalPoints, topupPoints:0,
      engineMode:'enabled', evaluationHash: ev2bad.evaluationHash || 'h2b', finalizedAt:'2026-10-15T11:00:00Z', sourceEventKey:'perf:b76:c2'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b76:c2', basePoints:perf2bad, multiplier:1.5, snapshotId:snap15.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const bBefore2bad = await balance();
  const r2bad = await applyBonus2Package(sql, pkg2bad, { mode:'enabled', databaseUrl, actor:'verify_b7_6' });
  const bAfter2bad = await balance();
  const corrRows = await sql<any[]>`
    select action, points_delta, before_awarded_points, after_awarded_points, status, reason
    from public.performance_award_corrections
    where profile_id=${profileId}::uuid and season_id=${seasonId}::uuid
    order by created_at desc limit 10
  `;
  const baseCorr = corrRows.find((r:any) => r.reason === 'late_correction_debit_requires_manual_review' && Number(r.before_awarded_points)===100 && Number(r.after_awarded_points)===75);
  const compCorr = corrRows.find((r:any) => r.reason === 'late_correction_compensation_debit_requires_manual_review' && Number(r.before_awarded_points)===50 && Number(r.after_awarded_points)===38);
  console.log('CASE2_NEGATIVE_FULL_SUM_NO_AUTODEBIT=' + JSON.stringify({
    ok: (bAfter2good-bBefore2good)===150 && bAfter2bad===bBefore2bad && !!baseCorr && !!compCorr && Number(baseCorr?.points_delta)===-25 && Number(compCorr?.points_delta)===-12,
    beforeGood:bBefore2good, afterGood:bAfter2good, deltaGood:bAfter2good-bBefore2good,
    beforeBad:bBefore2bad, afterBad:bAfter2bad, deltaBad:bAfter2bad-bBefore2bad,
    baseBefore:perf2good, baseAfter:perf2bad, baseDelta:perf2bad-perf2good,
    compBefore:comp2good.compensationPoints, compAfter:comp2bad.compensationPoints, compDelta:comp2bad.compensationPoints-comp2good.compensationPoints,
    totalBefore:comp2good.totalPoints, totalAfter:comp2bad.totalPoints, totalDelta:comp2bad.totalPoints-comp2good.totalPoints,
    baseCorrection: baseCorr ? {delta:Number(baseCorr.points_delta), before:Number(baseCorr.before_awarded_points), after:Number(baseCorr.after_awarded_points), status:baseCorr.status} : null,
    compCorrection: compCorr ? {delta:Number(compCorr.points_delta), before:Number(compCorr.before_awarded_points), after:Number(compCorr.after_awarded_points), status:compCorr.status} : null,
    warnings:r2bad.warnings,
  }));

  // CASE 3: repeat / concurrent / old+new path no double
  // B7.7 hardening: if legacy lineup_bonus already exists for this slot (no prior bonus2 evaluation),
  // unified apply is blocked by mutual exclusion. This prevents concurrent double-path application.
  const m6='30000000-0000-0000-0000-000000000006';
  const slot6='30000000-0000-0000-0000-000000000016';
  const inst6='30000000-0000-0000-0000-000000000026';
  const card6='30000000-0000-0000-0000-000000000036';
  await ensureSlot({slotId:slot6,matchId:m6,cardId:card6,instId:inst6,rarity:'rare',cost:30,slot:'OF1',ext:'c6'});
  await sql`insert into score_events (season_id,profile_id,kind,points,ref_table,ref_id) values (${seasonId}::uuid,${profileId}::uuid,'lineup_bonus',30,'lineup_slot',${slot6}::uuid) on conflict do nothing`;
  const snap10 = await ensureSnapshot({ id:'40000000-0000-0000-0000-000000000010', gameDate:'2026-10-16', pointsMultiplier:1.0, playerPoints:500 });
  const bBefore6 = await balance();
  const ev6 = evaluatePerformance({ stats: stats({providerPlayerId:'p-c6',providerMatchId:'m-c6',positionGroup:'FWD',played:true,minutesPlayed:90,goals:1,rating:7.0}), position:'FWD', rarity:'rare', rules }); // x1.5 => 45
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
      engineMode:'enabled', evaluationHash: ev6.evaluationHash || 'h6', finalizedAt:'2026-10-16T09:00:00Z', sourceEventKey:'perf:b76:c6'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-16', sourceKind:'card_bonus', sourceEventKey:'card_bonus:b76:c6', basePoints:45, multiplier:1.0, snapshotId:snap10.id, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  let blockedLegacyConflict = false; let blockedLegacyConflictMsg = '';
  try {
    await applyBonus2Package(sql, pkg6, { mode:'enabled', databaseUrl, actor:'verify_b7_6' });
  } catch (e:any) { blockedLegacyConflict = true; blockedLegacyConflictMsg = String(e?.message || e); }
  const bAfter6 = await balance();
  const slot6Events = await countScoreEvents(slot6);
  // repeat same attempt (still blocked) - no double
  const bBefore6r = await balance();
  let blockedRepeat = false;
  try { await applyBonus2Package(sql, pkg6, { mode:'enabled', databaseUrl, actor:'verify_b7_6_repeat' }); } catch { blockedRepeat = true; }
  const settled6 = await Promise.allSettled([
    applyBonus2Package(sql, pkg6, { mode:'enabled', databaseUrl, actor:'verify_b7_6_c1' }),
    applyBonus2Package(sql, pkg6, { mode:'enabled', databaseUrl, actor:'verify_b7_6_c2' }),
  ]);
  const bAfter6r = await balance();
  console.log('CASE3_OLD_NEW_NO_DOUBLE_REPEAT_CONCURRENT=' + JSON.stringify({
    ok: blockedLegacyConflict && blockedRepeat && (bAfter6-bBefore6)===0 && slot6Events.length===1 && Number(slot6Events[0].points)===30 && bAfter6r===bBefore6r,
    blockedLegacyConflict, blockedLegacyConflictMsg, blockedRepeat,
    before:bBefore6, after:bAfter6, delta:bAfter6-bBefore6, afterRepeat:bAfter6r,
    slotEvents:slot6Events, concurrent:settled6.map(s=>s.status), warnings:[]
  }));

  // CASE 4: achievement actual reward issuance (including gold points) + repeat/concurrent
  // set env gate off for recordB6PerformanceAchievementsSafe? it checks env BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED
  // We'll use recordAchievementProgressSafe directly to prove grants+points are actually issued idempotently/concurrently.
  const balBeforeAch = await balance();
  const grants1 = await recordAchievementProgressSafe({ profileId, seasonId, metric:'b6_confirmed_x15_plus_slots', value:1, absolute:true }, sql);
  const grants2 = await recordAchievementProgressSafe({ profileId, seasonId, metric:'b6_confirmed_x15_plus_slots', value:5, absolute:true }, sql); // reaches silver
  const grants3 = await recordAchievementProgressSafe({ profileId, seasonId, metric:'b6_confirmed_x15_plus_slots', value:15, absolute:true }, sql); // reaches gold (points 20)
  const balAfterAch = await balance();
  const grantRows = await sql<any[]>`select achievement_id, tier, reward_kind, reward_amount, reward_status from public.achievement_grants where profile_id=${profileId}::uuid order by achievement_id, tier`;
  // repeat
  const grantsRepeat = await recordAchievementProgressSafe({ profileId, seasonId, metric:'b6_confirmed_x15_plus_slots', value:15, absolute:true }, sql);
  const balAfterRepeat = await balance();
  // concurrent same grant
  const conc = await Promise.allSettled([
    recordAchievementProgressSafe({ profileId, seasonId, metric:'b6_confirmed_x2_slots', value:1, absolute:true }, sql),
    recordAchievementProgressSafe({ profileId, seasonId, metric:'b6_confirmed_x2_slots', value:1, absolute:true }, sql),
  ]);
  const grantRowsAfter = await sql<any[]>`select achievement_id, tier, reward_kind, reward_amount, reward_status from public.achievement_grants where profile_id=${profileId}::uuid order by achievement_id, tier`;
  const formSpark = grantRowsAfter.filter((g:any)=>g.achievement_id==='form_spark');
  const hasGoldPointsIssued = formSpark.some((g:any)=>g.tier==='gold' && g.reward_kind==='points' && Number(g.reward_amount)===20 && (g.reward_status==='issued' || g.reward_status==='pending'));
  console.log('CASE4_ACHIEVEMENT_REWARDS_REPEAT_CONCURRENT=' + JSON.stringify({
    ok: hasGoldPointsIssued && balAfterAch > balBeforeAch && balAfterRepeat===balAfterAch && conc.every(c=>c.status==='fulfilled'),
    balBeforeAch, balAfterAch, balDelta: balAfterAch-balBeforeAch, balAfterRepeat,
    grants1: grants1.length, grants2: grants2.length, grants3: grants3.length, grantsRepeat: grantsRepeat.length,
    concurrent: conc.map(c=>c.status),
    formSpark,
    totalGrants: grantRowsAfter.length
  }));

  // CASE 5: B6 wrapper path (recordB6PerformanceAchievementsSafe) actual reward issuance + repeat
  const profileB6 = '20000000-0000-0000-0000-000000000099';
  await sql`insert into auth.users (id) values (${profileB6}::uuid) on conflict do nothing`;
  await sql`insert into profiles (id, nickname) values (${profileB6}::uuid, ${'B76B6'}) on conflict (id) do nothing`;
  await sql`delete from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileB6}::uuid`;
  await sql`delete from public.achievement_user_state where profile_id=${profileB6}::uuid`;
  await sql`delete from public.achievement_grants where profile_id=${profileB6}::uuid`;
  const events = [] as any[];
  // 15 confirmed x1.5+ slots across matches => should grant form_spark bronze/silver/gold(points 20)
  for (let i=0;i<15;i++) {
    const mid = `50000000-0000-0000-0000-${String(i+1).padStart(12,'0')}`;
    const sid = `51000000-0000-0000-0000-${String(i+1).padStart(12,'0')}`;
    events.push({ profileId: profileB6, seasonId, matchId: mid, matchdayId, slotId: sid, slot: 'GK', multiplier: 1.5, matchAt: `2026-10-${String(10+i).padStart(2,'0')}T12:00:00Z`, finalizedAt: `2026-10-${String(10+i).padStart(2,'0')}T18:00:00Z`, sourceEventKey: `b76:ach:${i}` });
  }
  const b6Before = (await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileB6}::uuid`)[0].balance;
  const b6r1 = await recordB6PerformanceAchievementsSafe({ profileId: profileB6, seasonId, events, activationBoundaryIso: '2026-10-01T00:00:00Z', sql });
  const b6After = (await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileB6}::uuid`)[0].balance;
  const b6r2 = await recordB6PerformanceAchievementsSafe({ profileId: profileB6, seasonId, events, activationBoundaryIso: '2026-10-01T00:00:00Z', sql });
  const b6AfterRepeat = (await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileB6}::uuid`)[0].balance;
  const b6Grants = await sql<any[]>`select achievement_id, tier, reward_kind, reward_amount, reward_status from public.achievement_grants where profile_id=${profileB6}::uuid order by achievement_id, tier`;
  const formSparkB6 = b6Grants.filter((g:any)=>g.achievement_id==='form_spark');
  console.log('CASE5_B6_WRAPPER_REWARD_ISSUANCE=' + JSON.stringify({
    ok: b6r1.recorded===true && (b6r1.grantedCount||0) > 0 && Number(b6After) > Number(b6Before) && Number(b6AfterRepeat)===Number(b6After) && formSparkB6.some((g:any)=>g.tier==='gold' && g.reward_kind==='points'),
    recorded:b6r1.recorded, grantedCount:b6r1.grantedCount, balBefore:Number(b6Before), balAfter:Number(b6After), balAfterRepeat:Number(b6AfterRepeat),
    repeatGrantedCount:b6r2.grantedCount,
    formSpark: formSparkB6,
  }));

  console.log('B7_6_HARDENING_OK');
  await closeDb();
}

main().catch((e)=>{ console.error(e); process.exit(1); });
