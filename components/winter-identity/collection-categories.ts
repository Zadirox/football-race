import type { LockerFamily } from './catalog';

export const COLLECTION_FAMILIES: ReadonlyArray<{id: LockerFamily; title: string; line: string; empty: string}> = [
  { id: 'tokens', title: 'Фишки', line: 'На карте', empty: 'Твоя витрина для фишек пока пуста. Когда получишь первую, она появится здесь.' },
  { id: 'dice', title: 'Кубики', line: 'На броске', empty: 'Здесь появятся твои скины кубиков. Пока в игре используется стандартный вид.' },
  { id: 'trails', title: 'Трейлы', line: 'В движении', empty: 'Ты пока не собрал ни одного трейла. Здесь можно будет посмотреть, как он выглядит в движении.' },
  { id: 'auras', title: 'Ауры', line: 'Вокруг фишки', empty: 'У тебя пока нет аур. Полученную ауру можно будет примерить здесь.' },
];
