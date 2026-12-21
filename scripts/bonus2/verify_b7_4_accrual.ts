// @ts-nocheck -- historical script; B7.6 hardening introduced snapshot-required API changes.
import { closeDb, db } from '../../lib/db';
import { evaluatePerformance } from '../../lib/bonus2/performance/evaluator';
import { getPerformanceRulesV3 } from '../../lib/bonus2/performance/config_v3';
import { applyBonus2Package, assertLocalTestDatabase, type ApplyPackage } from '../../lib/bonus2/apply/accrual-apply';
import { CATCHUP_POINTS_RULES_VERSION } from '../../lib/bonus2/catchup/points';
import type { NormalizedPlayerMatchStats } from '../../lib/bonus2/performance/types';

type Case = { name: string; rarity: 'common'|'rare'|'epic'|'legend'; base: number; perf: number; comp: number; expectedTotal: number; stats: Partial<NormalizedPlayerMatchStats> & { played: boolean|null; minutesPlayed: number|null }; position: 'GK'|'DEF'|'MID'|'FWD' };

const roundHalfUp = (v:number)=> Math.floor(v + 0.5 + 1e-12);

async function main() {
  const databaseUrl = process.env.DATABASE_URL || '';
  assertLocalTestDatabase(databaseUrl);
  const sql = db();
  const rules = getPerformanceRulesV3();
  const seasonId='20000000-0000-0000-0000-000000000001';
  const profileId='20000000-0000-0000-0000-000000000002';
  const matchdayId='20000000-0000-0000-0000-000000000004';
  const matchIdCommon='20000000-0000-0000-0000-000000000003';

  const cases: Case[] = [
    { name:'20x1x1=20', rarity:'common', base:20, perf:1, comp:1.0, expectedTotal:20, position:'FWD', stats:{ played:true, minutesPlayed:90, rating:6.2, goals:0, assists:0, saves:0, goalsConceded:0, penaltiesSaved:0, tacklesWon:0, interceptions:0, clearances:0, keyPasses:0, dribblesWon:0, shotsOnTarget:0 } },
    { name:'30x1.5x1=45', rarity:'rare', base:30, perf:1.5, comp:1.0, expectedTotal:45, position:'FWD', stats:{ played:true, minutesPlayed:90, rating:7.0, goals:1, assists:0, saves:0, goalsConceded:0, penaltiesSaved:0, tacklesWon:0, interceptions:0, clearances:0, keyPasses:0, dribblesWon:0, shotsOnTarget:1 } },
    { name:'40x2x1.25=100', rarity:'epic', base:40, perf:2, comp:1.25, expectedTotal:100, position:'FWD', stats:{ played:true, minutesPlayed:90, rating:8.6, goals:2, assists:0, saves:0, goalsConceded:0, penaltiesSaved:0, tacklesWon:0, interceptions:0, clearances:0, keyPasses:0, dribblesWon:0, shotsOnTarget:3 } },
    { name:'50x1.5x1.5=113', rarity:'legend', base:50, perf:1.5, comp:1.5, expectedTotal:113, position:'FWD', stats:{ played:true, minutesPlayed:90, rating:7.0, goals:1, assists:0, saves:0, goalsConceded:0, penaltiesSaved:0, tacklesWon:0, interceptions:0, clearances:0, keyPasses:0, dribblesWon:0, shotsOnTarget:1 } },
    { name:'50x2x2=200', rarity:'legend', base:50, perf:2, comp:2.0, expectedTotal:200, position:'FWD', stats:{ played:true, minutesPlayed:90, rating:8.8, goals:2, assists:1, saves:0, goalsConceded:0, penaltiesSaved:0, tacklesWon:0, interceptions:0, clearances:0, keyPasses:0, dribblesWon:0, shotsOnTarget:4 } },
  ];

  // x0 confirmed
  const x0Stats: NormalizedPlayerMatchStats = { provider:'sstats', providerPlayerId:'p0', providerMatchId:'m0', teamId:null, teamName:null, positionRaw:'FWD', positionGroup:'FWD', played:false, minutesPlayed:0, rating:null, goals:null, assists:null, saves:null, goalsConceded:null, penaltiesSaved:null, tacklesWon:null, interceptions:null, clearances:null, keyPasses:null, dribblesWon:null, shotsOnTarget:null, passesTotal:null, accuratePassesPercent:null, source:{} };
  const x0Eval = evaluatePerformance({ stats:x0Stats, position:'FWD', rarity:'common', rules });
  console.log('X0_EVAL=' + JSON.stringify({ status:x0Eval.status, finalizableNow:x0Eval.finalizableNow, maxProvenLevel:x0Eval.maxProvenLevel, provisionalPoints:x0Eval.calculatedReward?.provisionalPoints, awardedSafe:x0Eval.calculatedReward?.provisionalMultiplier }));

  const results:any[] = [];
  for (const c of cases) {
    const stats: NormalizedPlayerMatchStats = { provider:'sstats', providerPlayerId:`p-${c.name}`, providerMatchId:`m-${c.name}`, teamId:null, teamName:null, positionRaw:c.position, positionGroup:c.position, played:c.stats.played, minutesPlayed:c.stats.minutesPlayed ?? null, rating:c.stats.rating ?? null, goals:c.stats.goals ?? null, assists:c.stats.assists ?? null, saves:c.stats.saves ?? null, goalsConceded:c.stats.goalsConceded ?? null, penaltiesSaved:c.stats.penaltiesSaved ?? null, tacklesWon:c.stats.tacklesWon ?? null, interceptions:c.stats.interceptions ?? null, clearances:c.stats.clearances ?? null, keyPasses:c.stats.keyPasses ?? null, dribblesWon:c.stats.dribblesWon ?? null, shotsOnTarget:c.stats.shotsOnTarget ?? null, passesTotal:null, accuratePassesPercent:null, source:{rawRef:c.name} };
    const ev = evaluatePerformance({ stats, position:c.position, rarity:c.rarity, rules });
    const perfPoints = ev.calculatedReward?.provisionalPoints ?? 0;
    const total = roundHalfUp(perfPoints * c.comp);
    const compensationDelta = Math.max(0, total - perfPoints);
    const ok = perfPoints === roundHalfUp(c.base * c.perf) && total === c.expectedTotal && ev.maxProvenLevel === (c.perf===2?'x2':c.perf===1.5?'x1_5':'x1');
    results.push({ name:c.name, rarity:c.rarity, base:c.base, perfMultiplierFromEval:ev.calculatedReward?.provisionalMultiplier, perfLevel:ev.maxProvenLevel, perfPoints, comp:c.comp, total, compensationDelta, expectedTotal:c.expectedTotal, ok, status:ev.status, finalizableNow:ev.finalizableNow });
  }
  console.log('FORMULA_CASES=' + JSON.stringify(results));

  const [before] = await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  console.log('BALANCE_BEFORE='+before.balance);

  const cardIds: Record<string,string> = { common:'20000000-0000-0000-0000-000000000011', rare:'20000000-0000-0000-0000-000000000012', epic:'20000000-0000-0000-0000-000000000013', legend:'20000000-0000-0000-0000-000000000014' };
  const instIds: Record<string,string> = { common:'20000000-0000-0000-0000-000000000006', rare:'20000000-0000-0000-0000-000000000016', epic:'20000000-0000-0000-0000-000000000017', legend:'20000000-0000-0000-0000-000000000018' };
  const slotIds: Record<string,string> = { common:'20000000-0000-0000-0000-000000000005', rare:'20000000-0000-0000-0000-000000000025', epic:'20000000-0000-0000-0000-000000000026', legend:'20000000-0000-0000-0000-000000000027' };
  const matchIds: Record<string,string> = { common:'20000000-0000-0000-0000-000000000003', rare:'20000000-0000-0000-0000-000000000031', epic:'20000000-0000-0000-0000-000000000032', legend:'20000000-0000-0000-0000-000000000033' };
  const slotNames: Record<string,string> = { common:'OF1', rare:'OF1', epic:'OF1', legend:'OF1' };
  const rarityRows = [{r:'common',cost:20,trigger:'goal'},{r:'rare',cost:30,trigger:'assist'},{r:'epic',cost:40,trigger:'goal'},{r:'legend',cost:50,trigger:'goal'}] as const;
  for (const rr of rarityRows) {
    if (rr.r!=='common') {
      await sql`insert into matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status) values (${matchIds[rr.r]!}::uuid,'sstats',${'demo-'+rr.r},'UCL','UCL','A','B','2026-10-15T12:00:00Z','FT') on conflict do nothing`;
      await sql`insert into cards (id,set_id,player_name,rarity,trigger_action,points_on_trigger) values (${cardIds[rr.r]!}::uuid,'20000000-0000-0000-0000-000000000010'::uuid,${'Demo '+rr.r},${rr.r},${rr.trigger},${rr.cost}) on conflict do nothing`;
      await sql`insert into card_instances (id,card_id,owner_id,season_id,obtained_from) values (${instIds[rr.r]!}::uuid,${cardIds[rr.r]!}::uuid,${profileId}::uuid,${seasonId}::uuid,'admin') on conflict do nothing`;
      await sql`insert into lineup_slots (id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot) values (${slotIds[rr.r]!}::uuid,${seasonId}::uuid,${matchdayId}::uuid,${matchIds[rr.r]!}::uuid,${profileId}::uuid,${instIds[rr.r]!}::uuid,${slotNames[rr.r]!}) on conflict do nothing`;
    }
  }

  // Case A: 40x2x1.25=100 => base perf 80, comp delta 20
  await sql`insert into score_events (season_id,profile_id,kind,points,ref_table,ref_id) values (${seasonId}::uuid,${profileId}::uuid,'card_bonus',80,'lineup_slots',${slotIds['epic']!}::uuid) on conflict do nothing`;
  const pkgA: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId: matchIds['epic']!, matchdayId, lineupSlotId: slotIds['epic']!, profileId, cardInstanceId: instIds['epic']!,
      cardRarity:'epic', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-epic', providerMatchId:'m-epic',
      ruleVersion: rules.version, status:'resolved', participated:true, baseEligibleProven:true,
      maxProvenLevel:'x2', provisionalLevel:'x2', finalizableNow:true, possibleHigherBlockedByUnknown:false,
      blockedLevels:[], unknownReasons:[], matchedCriteria:[], levelEvals:[], sourceStats:{goals:2,rating:8.6,minutes:90},
      basePoints:40, provenMultiplier:2, provisionalMultiplier:2, provenPoints:80, provisionalPoints:80, awardedPoints:80, topupPoints:0,
      engineMode:'enabled', evaluationHash:'hash-epic-x2', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:epic:x2'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:epic:x2:comp', basePoints:80, multiplier:1.25, snapshotId:null, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const rA = await applyBonus2Package(sql, pkgA, { mode:'enabled', databaseUrl, actor:'verify_b7_4' });
  console.log('CASE_A_40x2x1.25=' + JSON.stringify({balanceBefore:rA.balanceBefore,balanceAfter:rA.balanceAfter,scoreEventsInserted:rA.scoreEventsInserted,evalInserted:rA.evaluationsInserted,awardsInserted:rA.pointsAwardsInserted}));

  // Case B: 50x1.5x1.5=113 => base 75, delta 38
  await sql`insert into score_events (season_id,profile_id,kind,points,ref_table,ref_id) values (${seasonId}::uuid,${profileId}::uuid,'card_bonus',75,'lineup_slots',${slotIds['legend']!}::uuid) on conflict do nothing`;
  const pkgB: ApplyPackage = {
    performanceEvaluations: [{
      seasonId, matchId: matchIds['legend']!, matchdayId, lineupSlotId: slotIds['legend']!, profileId, cardInstanceId: instIds['legend']!,
      cardRarity:'legend', positionGroup:'FWD', provider:'sstats', providerPlayerId:'p-legend', providerMatchId:'m-legend',
      ruleVersion: rules.version, status:'resolved', participated:true, baseEligibleProven:true,
      maxProvenLevel:'x1_5', provisionalLevel:'x1_5', finalizableNow:true, possibleHigherBlockedByUnknown:false,
      blockedLevels:[], unknownReasons:[], matchedCriteria:[], levelEvals:[], sourceStats:{goals:1,rating:7.0,minutes:90},
      basePoints:50, provenMultiplier:1.5, provisionalMultiplier:1.5, provenPoints:75, provisionalPoints:75, awardedPoints:75, topupPoints:0,
      engineMode:'enabled', evaluationHash:'hash-legend-x15', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:legend:x15'
    }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:legend:x15:comp', basePoints:75, multiplier:1.5, snapshotId:null, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const rB = await applyBonus2Package(sql, pkgB, { mode:'enabled', databaseUrl, actor:'verify_b7_4' });
  console.log('CASE_B_50x1.5x1.5=' + JSON.stringify({balanceBefore:rB.balanceBefore,balanceAfter:rB.balanceAfter,scoreEventsInserted:rB.scoreEventsInserted,delta:rB.balanceAfter-rB.balanceBefore}));

  // Case C: 50x2x2=200 => base 100, delta 100
  const slotLegend2='20000000-0000-0000-0000-000000000028';
  const instLegend2='20000000-0000-0000-0000-000000000029';
  const cardLegend2='20000000-0000-0000-0000-000000000030';
  const matchLegend2='20000000-0000-0000-0000-000000000034';
  await sql`insert into matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status) values (${matchLegend2}::uuid,'sstats','demo-legend2','UCL','UCL','A','B','2026-10-15T12:00:00Z','FT') on conflict do nothing`;
  await sql`insert into cards (id,set_id,player_name,rarity,trigger_action,points_on_trigger) values (${cardLegend2}::uuid,'20000000-0000-0000-0000-000000000010'::uuid,'Demo legend2','legend','goal',50) on conflict do nothing`;
  await sql`insert into card_instances (id,card_id,owner_id,season_id,obtained_from) values (${instLegend2}::uuid,${cardLegend2}::uuid,${profileId}::uuid,${seasonId}::uuid,'admin') on conflict do nothing`;
  await sql`insert into lineup_slots (id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot) values (${slotLegend2}::uuid,${seasonId}::uuid,${matchdayId}::uuid,${matchLegend2}::uuid,${profileId}::uuid,${instLegend2}::uuid,'OF1') on conflict do nothing`;
  await sql`insert into score_events (season_id,profile_id,kind,points,ref_table,ref_id) values (${seasonId}::uuid,${profileId}::uuid,'card_bonus',100,'lineup_slots',${slotLegend2}::uuid) on conflict do nothing`;
  const pkgC: ApplyPackage = {
    performanceEvaluations: [{ seasonId, matchId: matchLegend2, matchdayId, lineupSlotId: slotLegend2, profileId, cardInstanceId: instLegend2, cardRarity:'legend', positionGroup:'FWD', provider:'sstats', ruleVersion: rules.version, status:'resolved', participated:true, baseEligibleProven:true, maxProvenLevel:'x2', provisionalLevel:'x2', finalizableNow:true, possibleHigherBlockedByUnknown:false, blockedLevels:[], unknownReasons:[], matchedCriteria:[], levelEvals:[], sourceStats:{goals:2,rating:8.8}, basePoints:50, provenMultiplier:2, provisionalMultiplier:2, provenPoints:100, provisionalPoints:100, awardedPoints:100, topupPoints:0, engineMode:'enabled', evaluationHash:'hash-legend-x2', finalizedAt:'2026-10-15T09:00:00Z', sourceEventKey:'perf:legend:x2' }],
    pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-15', sourceKind:'card_bonus', sourceEventKey:'card_bonus:legend:x2:comp', basePoints:100, multiplier:2.0, snapshotId:null, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }],
    distanceCompensations: []
  };
  const rC = await applyBonus2Package(sql, pkgC, { mode:'enabled', databaseUrl, actor:'verify_b7_4' });
  console.log('CASE_C_50x2x2=' + JSON.stringify({balanceBefore:rC.balanceBefore,balanceAfter:rC.balanceAfter,delta:rC.balanceAfter-rC.balanceBefore}));

  const rC2 = await applyBonus2Package(sql, pkgC, { mode:'enabled', databaseUrl, actor:'verify_b7_4' });
  console.log('CASE_C_REPEAT=' + JSON.stringify({balanceBefore:rC2.balanceBefore,balanceAfter:rC2.balanceAfter,scoreEventsInserted:rC2.scoreEventsInserted,pointsSkipped:rC2.pointsAwardsSkipped,evalUpdated:rC2.evaluationsUpdated}));

  // Negative correction (manual approval, no auto-debit)
  const pkgNeg: ApplyPackage = {
    performanceEvaluations: [{ ...pkgC.performanceEvaluations[0], awardedPoints:75, topupPoints:0, evaluationHash:'hash-legend-x2-corrected-down', sourceStats:{goals:1,rating:7.0} }],
    pointsCompensations: [], distanceCompensations: []
  };
  const rNeg = await applyBonus2Package(sql, pkgNeg, { mode:'enabled', databaseUrl, actor:'verify_b7_4' });
  console.log('NEGATIVE_CORRECTION=' + JSON.stringify({balanceBefore:rNeg.balanceBefore,balanceAfter:rNeg.balanceAfter,correctionsInserted:rNeg.correctionsInserted,warnings:rNeg.warnings}));

  // Positive topup
  const pkgTop: ApplyPackage = {
    performanceEvaluations: [{ ...pkgC.performanceEvaluations[0], awardedPoints:100, topupPoints:25, evaluationHash:'hash-legend-x2-topup', sourceStats:{goals:2,rating:8.8} }],
    pointsCompensations: [], distanceCompensations: []
  };
  const rTop = await applyBonus2Package(sql, pkgTop, { mode:'enabled', databaseUrl, actor:'verify_b7_4' });
  console.log('POSITIVE_TOPUP=' + JSON.stringify({balanceBefore:rTop.balanceBefore,balanceAfter:rTop.balanceAfter,correctionsInserted:rTop.correctionsInserted,warnings:rTop.warnings}));

  const corrs = await sql<any[]>`select action, points_delta, before_awarded_points, after_awarded_points, status, reason from public.performance_award_corrections where profile_id=${profileId}::uuid order by created_at`;
  console.log('CORRECTIONS=' + JSON.stringify(corrs));

  const { computeDistanceCatchupAward } = await import('../../lib/bonus2/catchup/distance');
  const dLow = computeDistanceCatchupAward({ gameDate:'2026-10-20', playerPosition:100, anchor:{top3AveragePosition:10,activeCount:3,topProfileIds:['a','b','c']}, availablePredictions:10, answeredPredictions:7, unusedCompensationCubesBefore:0, hasAnyAvailablePredictions:true });
  const dOk = computeDistanceCatchupAward({ gameDate:'2026-10-20', playerPosition:100, anchor:{top3AveragePosition:10,activeCount:3,topProfileIds:['a','b','c']}, availablePredictions:10, answeredPredictions:8, unusedCompensationCubesBefore:0, hasAnyAvailablePredictions:true });
  const dBank = computeDistanceCatchupAward({ gameDate:'2026-10-20', playerPosition:100, anchor:{top3AveragePosition:10,activeCount:3,topProfileIds:['a','b','c']}, availablePredictions:10, answeredPredictions:10, unusedCompensationCubesBefore:5, hasAnyAvailablePredictions:true });
  console.log('DIST_LIMITS=' + JSON.stringify({lowCoverage:{qualified:dLow.qualified,reason:dLow.qualificationReason}, ok:{qualified:dOk.qualified,total:dOk.reward.total,tier:dOk.reward.tier,bankAfter:dOk.bankUnusedAfter}, bankCap:{qualified:dBank.qualified,bankBefore:dBank.bankUnusedBefore,bankAfter:dBank.bankUnusedAfter,bankCapApplied:dBank.bankCapApplied,total:dBank.reward.total}}));

  const concPkg: ApplyPackage = { performanceEvaluations: [], pointsCompensations: [{ seasonId, profileId, matchdayId, gameDate:'2026-10-21', sourceKind:'card_bonus', sourceEventKey:'concurrent:1', basePoints:20, multiplier:1.25, snapshotId:null, rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled' }], distanceCompensations: [] };
  const [balBeforeConc] = await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  const settled = await Promise.allSettled([applyBonus2Package(sql, concPkg, { mode:'enabled', databaseUrl, actor:'c1' }), applyBonus2Package(sql, concPkg, { mode:'enabled', databaseUrl, actor:'c2' })]);
  const [balAfterConc] = await sql<any[]>`select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid`;
  console.log('CONCURRENT=' + JSON.stringify({before:balBeforeConc.balance, after:balAfterConc.balance, delta:balAfterConc.balance-balBeforeConc.balance, statuses:settled.map(s=>s.status)}));

  await closeDb();
}
main().catch(e=>{ console.error(e); process.exit(1); });
