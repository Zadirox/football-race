import { mulberry32 } from './rng';
import { openChest, rollChestUpgrade } from './sim-core';
import { PROFILES } from './profiles';
import type { ChestLevel, ChoiceStrategy, PlayerProfileId, SimResultRow, ChestRewardSummary } from './models';
import { MONTHLY_ADDITIONAL_CHEST_CAP } from './config';

function emptySummary(): ChestRewardSummary {
  return {
    racerDiceGold: 0, racerDiceSilver: 0, racerDiceBronze: 0, racerDiceWood: 0,
    promotionPacks: 0, ordinaryPacksFromCases: 0, tacticalItems: 0, identityItems: 0,
    scoutDraftPicks: 0, caseDiceGold: 0, caseDiceSilver: 0, caseDiceBronze: 0, caseDiceWood: 0,
  };
}

function addSummary(a: ChestRewardSummary, b: ChestRewardSummary) {
  a.racerDiceGold += b.racerDiceGold; a.racerDiceSilver += b.racerDiceSilver;
  a.racerDiceBronze += b.racerDiceBronze; a.racerDiceWood += b.racerDiceWood;
  a.promotionPacks += b.promotionPacks; a.ordinaryPacksFromCases += b.ordinaryPacksFromCases;
  a.tacticalItems += b.tacticalItems; a.identityItems += b.identityItems;
  a.scoutDraftPicks += b.scoutDraftPicks;
  a.caseDiceGold += b.caseDiceGold; a.caseDiceSilver += b.caseDiceSilver;
  a.caseDiceBronze += b.caseDiceBronze; a.caseDiceWood += b.caseDiceWood;
}

function chooseRewardForStrategy(strategy: ChoiceStrategy): 'promotion_pack' | 'tactical_set' | 'scout_draft' | 'mystery_case' | 'identity_set' | 'racer_pack' {
  switch (strategy) {
    case 'cases_only': return 'mystery_case';
    case 'drafts_only': return 'scout_draft';
    case 'racer_only': return 'racer_pack';
    default: return 'mystery_case'; // balanced default for extra chests in this model
  }
}

export function simulateOne(
  seed: number,
  profileId: PlayerProfileId,
  route: 'route_160' | 'route_400',
  days: number,
  choiceStrategy: ChoiceStrategy,
): { summary: ChestRewardSummary; chestsByLevel: Record<ChestLevel, number>; promotionsCount: number; additionalChestsCount: number; monthlyCapHits: number } {
  const rng = mulberry32(seed);
  const profile = PROFILES[profileId];
  const summary = emptySummary();
  const chestsByLevel: Record<ChestLevel, number> = { I: 0, II: 0, III: 0, IV: 0 };
  let promotionsCount = 0;
  let additionalChestsCount = 0;
  let monthlyCapHits = 0;

  // Track route progress
  let position = 1;
  const maxPos = route === 'route_160' ? 160 : 400;
  const promotionsEarned: ChestLevel[] = [];

  // Additional chest queue with rolling 30-day cap (simplified: track grants in last 30 day-slots)
  const additionalGrantDays: number[] = []; // day indices when granted

  function canGrantAdditional(currentDay: number): boolean {
    // remove older than 30 days
    while (additionalGrantDays.length > 0 && currentDay - additionalGrantDays[0]! >= 30) {
      additionalGrantDays.shift();
    }
    return additionalGrantDays.length < MONTHLY_ADDITIONAL_CHEST_CAP;
  }

  function grantAdditionalChest(baseLevel: ChestLevel, currentDay: number) {
    if (!canGrantAdditional(currentDay)) {
      monthlyCapHits += 1;
      // Progress preserved per brief (we don't queue in this simple model, just count cap hits) — document assumption
      return;
    }
    additionalGrantDays.push(currentDay);
    // upgrade randomness applies only to additional chests
    const finalLevel = rollChestUpgrade(rng, baseLevel);
    chestsByLevel[finalLevel] += 1;
    additionalChestsCount += 1;
    const choice = chooseRewardForStrategy(choiceStrategy);
    openChest(rng, finalLevel, choice, summary);
  }

  function grantPromotionChest(level: ChestLevel) {
    chestsByLevel[level] += 1;
    promotionsCount += 1;
    // promotion chests: no upgrade randomness; choice strategy applies
    const choice = choiceStrategy === 'cases_only' ? 'mystery_case'
      : choiceStrategy === 'drafts_only' ? 'scout_draft'
      : choiceStrategy === 'racer_only' ? 'racer_pack'
      : 'racer_pack'; // default/common choice for promotion reward in current flow is racer pack; but sim allows exploring — use racer_pack as baseline
    openChest(rng, level, choice, summary);
  }

  // Simulate day by day (simplified)
  let correctAnswersTotal = 0;
  let exactScoresTotal = 0;
  let lineupBonusesTotal = 0;
  let activityStreak = 0;
  let lastActiveDay = -999;
  let streak10SeriesCount = 0; // count of completed 10-day non-overlapping series that granted I (approx)

  for (let day = 0; day < days; day++) {
    // activity
    const isActive = rng() < (profile.activeDaysPerWeek / 7);
    if (isActive) {
      // route movement
      const move = Math.max(0, Math.round(profile.cellsPerActiveDay * (0.5 + rng()))); // some variance
      const newPos = Math.min(maxPos, position + move);
      // check promotions at chapter crossings: ch2 at 81 (prof, level I chest), ch3 at 161 (master, II), ch4 at 241 (elite, III), ch5 at 321 (legend, IV)
      if (route === 'route_160') {
        if (position < 81 && newPos >= 81 && !promotionsEarned.includes('I')) {
          promotionsEarned.push('I');
          grantPromotionChest('I'); // Professional
        }
      } else {
        // route_400
        if (position < 81 && newPos >= 81 && !promotionsEarned.includes('I')) { promotionsEarned.push('I'); grantPromotionChest('I'); }
        if (position < 161 && newPos >= 161 && !promotionsEarned.includes('II')) { promotionsEarned.push('II'); grantPromotionChest('II'); }
        if (position < 241 && newPos >= 241 && !promotionsEarned.includes('III')) { promotionsEarned.push('III'); grantPromotionChest('III'); }
        if (position < 321 && newPos >= 321 && !promotionsEarned.includes('IV')) { promotionsEarned.push('IV'); grantPromotionChest('IV'); }
      }
      position = newPos;

      // predictions
      const qCount = Math.max(1, Math.round(profile.questionsPerActiveDay * (0.7 + rng() * 0.6)));
      const correctToday = Math.round(qCount * profile.correctRate * (0.8 + rng() * 0.4));
      correctAnswersTotal += correctToday;
      // exact scores: rough approximation
      const exactToday = rng() < (profile.exactScoreHitProbPerQuestion * qCount) ? (rng() < 0.3 ? 2 : (rng() < 0.1 ? 3 : 1)) : 0;
      exactScoresTotal += exactToday;

      // grant by thresholds (simplified, checked per day accumulation)
      // every 25 correct answers -> I (base). We'll grant incrementally by tracking milestones
      // For simplicity, compute how many milestone blocks crossed today is hard; easier to do periodic checks.
      // We'll handle milestone grants outside loop by final counts? Or track counters.
      // (handled below after loop for some, but daily limits like "2 exact scores in a day -> I once/month max" need daily tracking)

      // daily exact score milestones (once per month max) - simplified: track month index
      const monthIdx = Math.floor(day / 30);
      void monthIdx;

      // lineup bonuses
      if (rng() < (profile.lineupBonusesPer30d / 30)) lineupBonusesTotal += 1;

      // streak
      if (lastActiveDay === day - 1) activityStreak += 1;
      else activityStreak = 1;
      lastActiveDay = day;

      // 10-day streak gives I for each new non-overlapping series? "10 игровые дней подряд — I за каждую новую непересекающуюся серию"
      if (activityStreak === 10) {
        grantAdditionalChest('I', day);
        // after granting, series is "used"; non-overlapping means we count this series — next series starts after break
        // so reset streak counting logic for series? Or just track count
        streak10SeriesCount += 1;
        // don't reset activityStreak to 0 here in a strict way, but the "series" was completed; usually break needed, but we track continuity
      }
      // 25-day streak gives II once per season — check once
    } else {
      activityStreak = 0;
    }
  }

  // Post-simulation milestone grants (approximate)
  // every 25 correct answers -> I
  const correctMilestones = Math.floor(correctAnswersTotal / 25);
  for (let i = 0; i < correctMilestones; i++) grantAdditionalChest('I', days - 1);
  // every 5 exact scores -> II
  const exactMilestones = Math.floor(exactScoresTotal / 5);
  for (let i = 0; i < exactMilestones; i++) grantAdditionalChest('II', days - 1);
  // lineup bonuses every 25 -> I
  const lineupMilestones = Math.floor(lineupBonusesTotal / 25);
  for (let i = 0; i < lineupMilestones; i++) grantAdditionalChest('I', days - 1);
  // collection milestones (approx by profile)
  const monthsCount = Math.max(1, days / 30);
  const totalUniques = profile.newUniquesPer30d * monthsCount;
  const uniqueMilestones = Math.floor(totalUniques / 25);
  for (let i = 0; i < uniqueMilestones; i++) grantAdditionalChest('I', days - 1);
  const totalEpics = profile.newEpicsPer30d * monthsCount;
  const epicMilestones = Math.floor(totalEpics / 10);
  for (let i = 0; i < epicMilestones; i++) grantAdditionalChest('II', days - 1);
  const totalLegs = profile.newLegendariesPer30d * monthsCount;
  const legMilestones = Math.floor(totalLegs / 5);
  for (let i = 0; i < legMilestones; i++) grantAdditionalChest('III', days - 1);
  // full teams: each gives II (once per team) — approximate
  const fullTeams = Math.floor(profile.fullTeamsPerSeason * (days / 90)); // scale to season length
  for (let i = 0; i < fullTeams; i++) grantAdditionalChest('II', days - 1);

  // 25-day streak once per season (if days >= 25, give once as approx)
  if (days >= 25 && profile.activeDaysPerWeek >= 5) {
    grantAdditionalChest('II', Math.min(25, days - 1));
  }

  return { summary, chestsByLevel, promotionsCount, additionalChestsCount, monthlyCapHits };
}
