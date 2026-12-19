export const TACTICAL_ITEMS = {
  shield: { label: 'Щит', description: 'Защищает от принудительного отката.' },
  'second-chance': { label: 'Второй шанс', description: 'Даёт один переброс до начала движения. Новый результат обязателен.' },
  cleanse: { label: 'Очищение', description: 'Снимает выбранный отрицательный эффект.' },
  trip: { label: 'Подножка', description: 'Уменьшает следующий бросок соперника на один, до минимума в один шаг.' },
} as const;

export type TacticalItem = keyof typeof TACTICAL_ITEMS;
export const TACTICAL_ITEM_IDS = Object.keys(TACTICAL_ITEMS) as TacticalItem[];
export const TACTICAL_INVENTORY_CAPACITY = 5;
