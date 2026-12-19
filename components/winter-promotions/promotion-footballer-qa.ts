import type { OwnedCardView } from '@/lib/types';
import type { RewardDivision } from './reward-assets';

/** Guarded rehearsal only. These values model a resolved DTO, not pack odds or rewards. */
const examples = {
  professional: ['Букаё Сака', 'Англия', 'Арсенал', 'arsenal/bukayo-saka', 'FWD', 'RW', 85, 'rare'],
  master: ['Харри Кейн', 'Англия', 'Бавария', 'bayern-munich/harry-kane', 'FWD', 'ST', 89, 'epic'],
  elite: ['Эрлинг Холанд', 'Норвегия', 'Манчестер Сити', 'manchester-city/erling-haaland', 'FWD', 'ST', 91, 'epic'],
  legend: ['Килиан Мбаппе', 'Франция', 'Реал Мадрид', 'real-madrid/kylian-mbappe', 'FWD', 'ST', 93, 'legend'],
} as const satisfies Record<RewardDivision, readonly [string,string,string,string,OwnedCardView['roleGroup'],string,number,OwnedCardView['rarity']]>;

export function promotionQaFootballer(division: RewardDivision) {
  const [playerName, nationalTeam, clubName, photo, roleGroup, position, rating, rarity] = examples[division];
  const id = 'lab-footballer-' + division;
  const card: OwnedCardView = {
    id, instanceId:id, obtainedAt:'2026-01-01T00:00:00.000Z', setId:'winter-qa', setKind:'club',
    playerName, nationalTeam, clubName, roleGroup, position, rating, rarity, photoUrl:'/cards/clubs/' + photo + '.webp',
  };
  return { source:'local-preview' as const, card };
}
