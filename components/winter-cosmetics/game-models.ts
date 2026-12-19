/** Verified existing game GLBs; previews do not route to a gameplay opener. */
export const GAME_MODEL_CATALOG = {
  ordinary: [
    { url: '/assets/packs/3d/club-pack.glb', label: 'Клубный пак', ink: '#8ac8f3' },
    { url: '/assets/packs/3d/national-pack.glb', label: 'Пак сборных', ink: '#d8b8e4' },
  ],
  promotion: [
    { url: '/assets/packs/3d/professional.glb', label: 'Профессионал', ink: '#8ac8f3' },
    { url: '/assets/packs/3d/master.glb', label: 'Мастер', ink: '#9fddc2' },
    { url: '/assets/packs/3d/elite.glb', label: 'Элита', ink: '#cda8f6' },
    { url: '/assets/packs/3d/legend.glb', label: 'Легенда', ink: '#ecc58c' },
  ],
  cases: [
    { url: '/assets/cases/3d/professional-case.glb', label: 'Профессионал', ink: '#8ac8f3' },
    { url: '/assets/cases/3d/master-case.glb', label: 'Мастер', ink: '#9fddc2' },
    { url: '/assets/cases/3d/elite-case.glb', label: 'Элита', ink: '#cda8f6' },
    { url: '/assets/cases/3d/legend-case.glb', label: 'Легенда', ink: '#ecc58c' },
  ],
  tactical: [
    { url: '/assets/items/3d/shield.glb', label: 'Щит', ink: '#8ac8f3' },
    { url: '/assets/items/3d/second-chance.glb', label: 'Второй шанс', ink: '#ecc58c' },
    { url: '/assets/items/3d/cleanse.glb', label: 'Очищение', ink: '#9fddc2' },
    { url: '/assets/items/3d/trip.glb', label: 'Подножка', ink: '#cda8f6' },
  ],
} as const;
export type GameModelCategory = keyof typeof GAME_MODEL_CATALOG;
export const GAME_MODEL_GROUPS = [['ordinary', 'Обычные паки'], ['promotion', 'Паки повышения'], ['cases', 'Чемоданы'], ['tactical', 'Тактические V2']] as const;
export type ModelClip = { name: string; duration: number };
export type ModelPlayback = { name: string; seq: number };
