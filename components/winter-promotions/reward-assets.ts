/** Frozen Master metadata. These are QA presentation selections, never promotion offer IDs. */
export const REWARD_KINDS = ['promotion', 'tactical', 'draft', 'briefcase', 'identity', 'racer'] as const;
export type RewardKind = (typeof REWARD_KINDS)[number];

export const REWARD_ASSETS = {
  promotion: { label: 'Пак повышения', detail: 'Утверждённая модель пака. В переданном GLB нет клипа раскрытия.' },
  tactical: { label: 'Тактический набор', detail: 'Точные модели V2 предметов. Подтверждённой сцены раскрытия набора нет.' },
  draft: { label: 'Скаутский драфт', detail: '«Последний свет на стадионе»: постановка с локальными примерами выбора.' },
  briefcase: { label: 'Таинственный чемодан', detail: 'Утверждённая модель с оригинальными клипами. Содержимое не разыгрывается.' },
  identity: { label: 'Набор индивидуальности', detail: '«Шкафчик капитана»: интерактивная примерка оригинальной косметики.' },
  racer: { label: 'Набор гонщика', detail: '«Стартовая решётка»: кинематографическая квитанция подтверждённых кубиков.' },
} as const satisfies Record<RewardKind, { label: string; detail: string }>;

export const REWARD_DIVISIONS = {
  professional: 'Профессионал', master: 'Мастер', elite: 'Элита', legend: 'Легенда',
} as const;
export type RewardDivision = keyof typeof REWARD_DIVISIONS;

export const REWARD_TACTICAL = {
  shield: 'Щит', 'second-chance': 'Второй шанс', cleanse: 'Очищение', trip: 'Подножка',
} as const;
export type RewardTactical = keyof typeof REWARD_TACTICAL;
export const CASE_CLIPS = { unlock: 'Открыть замок', open: 'Поднять крышку', close: 'Закрыть чемодан' } as const;
export type CaseClip = keyof typeof CASE_CLIPS;

export function rewardModelPath(kind: RewardKind, division: RewardDivision, item: RewardTactical) {
  switch (kind) {
    case 'promotion': return `/assets/packs/3d/${division}.glb`;
    case 'briefcase': return `/assets/cases/3d/${division}-case.glb`;
    case 'tactical': return `/assets/items/3d/${item}.glb`;
    default: return null;
  }
}

export const masterRewardGain = .81;
export const masterRewardCue = (kind: RewardKind) => `/art/winter-promotions/audio/pack-new.${kind}.ogg`;
