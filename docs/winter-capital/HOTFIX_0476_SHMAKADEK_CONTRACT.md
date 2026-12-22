# HOTFIX 047.6.1 — Технический контракт для Шмакадека (прогресс 8 зимних испытаний)

## Назначение

Серверный контракт для отображения **фактического прогресса текущего игрока по 8 зимним испытаниям** в существующем разделе зимних достижений.

Источник истины: **только подтверждённые серверные записи** (`winter_trial_wins` + серверные записи достижения/награды). Клиентские/локальные отметки не используются.

## Точное место подключения

1. **Серверное действие (готово):** `getMyWinterTrialProgressAction()`  
   Файл: `lib/actions/winter-trials.ts`  
   Экспорт: `export async function getMyWinterTrialProgressAction(): Promise<{ ok: true; data: WinterTrialProgressContract } | { ok: false; code: string }>`

2. **Чтение на сервере (готово, для server-side использования):** `readWinterTrialProgress(tx, profileId)`  
   Файл: `lib/repo/winter-trial-progress-read.ts`

3. **Где подключать в UI (существующий раздел, без редизайна):**  
   - Основной раздел зимних достижений/коллекции: `components/winter-scenes/WinterSecretCollection.tsx` (монтируется из `components/winter-eggs/WinterEggsLayer.tsx`).  
   - Сейчас компонент получает только `discovered` (список открытых сцен) и отдельно подтягивает агрегат через `getMyAchievementsStateAction()` (`SECRET_HUNTER_ID`).  
   - Для списка 8 испытаний заменить/дополнить источник агрегата вызовом `getMyWinterTrialProgressAction()` и отрисовать `data.trials` (имя, статус, дата подтверждённого прохождения).  
   - Карточка ачивки на странице достижений (только агрегат, опционально): `components/achievements/SecretHunterCard.tsx` (`app/(game)/achievements/TrophyRoom.tsx`).

Не менять механику испытаний, награды, баланс, визуальный стиль.

## Типы данных

```ts
import type { WinterTrialId } from '@/lib/game/winter-trials';

export type WinterTrialProgressItem = {
  trialId: WinterTrialId;      // 'grinch' | 'snowman' | 'gift' | 'fan' | 'passenger' | 'magic' | 'chimneySanta' | 'manholeUltra'
  name: string;                // название испытания (серверное)
  completed: boolean;          // подтверждённое прохождение
  completedAt: string | null;  // ISO-дата первого подтверждённого прохождения (won_at) или null
};

export type WinterTrialProgressContract = {
  trials: WinterTrialProgressItem[]; // ровно 8 элементов, в каноническом порядке
  completedCount: number;            // число уникальных подтверждённо пройденных испытаний
  totalCount: number;                // 8
  allCompleted: boolean;             // completedCount >= 8
  finalReward: {
    aura: {
      name: string;        // "Похититель Рождества"
      earned: boolean;     // есть подтверждённый diamond/cosmetic grant
      grantedAt: string | null;
    };
    santaGift: {
      earned: boolean;     // есть foundation/chest право или 8/8 подтверждено
      grantedAt: string | null;
      status: 'not_earned' | 'pending' | 'available' | 'opened' | 'unknown';
    };
  };
};
```

## Пример ответа (успех)

```json
{
  "ok": true,
  "data": {
    "trials": [
      { "trialId": "grinch", "name": "Подарок, который нужно отпустить", "completed": true, "completedAt": "2026-12-20T10:00:00.000Z" },
      { "trialId": "snowman", "name": "Снежный бой снеговика и снежных колобков", "completed": true, "completedAt": "2026-12-21T09:15:00.000Z" },
      { "trialId": "gift", "name": "Подарочная неожиданность", "completed": false, "completedAt": null },
      { "trialId": "fan", "name": "Внезапный клубный гул болельщиков", "completed": false, "completedAt": null },
      { "trialId": "passenger", "name": "Рейс 31/12", "completed": false, "completedAt": null },
      { "trialId": "magic", "name": "Новогодняя магия столицы", "completed": false, "completedAt": null },
      { "trialId": "chimneySanta", "name": "Грубый санта", "completed": false, "completedAt": null },
      { "trialId": "manholeUltra", "name": "Канализационный Гринч-ультрас", "completed": false, "completedAt": null }
    ],
    "completedCount": 2,
    "totalCount": 8,
    "allCompleted": false,
    "finalReward": {
      "aura": { "name": "Похититель Рождества", "earned": false, "grantedAt": null },
      "santaGift": { "earned": false, "grantedAt": null, "status": "not_earned" }
    }
  }
}
```

## Пример ответа (8/8)

```json
{
  "ok": true,
  "data": {
    "completedCount": 8,
    "totalCount": 8,
    "allCompleted": true,
    "finalReward": {
      "aura": { "name": "Похититель Рождества", "earned": true, "grantedAt": "2026-12-25T10:00:00.000Z" },
      "santaGift": { "earned": true, "grantedAt": "2026-12-25T10:00:00.000Z", "status": "available" }
    },
    "trials": ["...8 items, all completed=true..."]
  }
}
```

## Ошибка

```json
{ "ok": false, "code": "AUTH_REQUIRED" }
```

Коды: `AUTH_REQUIRED`, `FORBIDDEN`, `CONFIG_MISSING`, `CONFLICT_RETRY`.

## Важные правила

- Показ «пройдено» только при `completed === true` (подтверждённая серверная запись в `winter_trial_wins`).
- `completedCount` считать по уникальным `trialId` (сервер уже возвращает уникальные).
- Не показывать локальные неподтверждённые отметки как пройденное.
- Не выдавать награды с клиента; награда выдаётся только сервером.
