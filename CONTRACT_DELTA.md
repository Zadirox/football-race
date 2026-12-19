# CONTRACT_DELTA — Stage 04.6.1-03 (server, v2)

Дата: 2026-12-18  
База: `6a4b415d1fba71cd8ad4337ca0b2ea89370db11f` (`codex/winter-final`)  
Область: только server/data контрактные разрывы (без И1/визуальной интеграции).

## Версия / совместимость

- Изменения **аддитивные/совместимые** на уровне ответов: добавлены поля `pending` (в read/open result), `santaBonus` (в open result), `pickedCards`/`collection` в `receipt.details` для scout draft.
- Для scout draft **новый клиентский ввод**: `pickOptionKeys[]` (непрозрачные ключи вариантов). Для совместимости сервер также принимает legacy `pickCardIds[]` (если переданы старым клиентом/старой записью) и валидирует их только против реального пула offer.
- Старые pending записи scout draft (без `optionKey`, с cardId в offer) остаются читаемыми: server sanitizes pending response (не отдаёт имена/редкость/портреты/cardId) и принимает legacy cardId как ключ только при server-side привязке к offer.
- Ломающих удалений полей не было.

## 1) Scout draft: opaque option key (не утекать личность до подтверждения)

### Было (проблема)
`pending.options[]` содержал `cardId/playerName/rarity/setId` до подтверждения; confirm принимал `pickCardIds`.

### Стало
- `pending.options[]` до подтверждения содержит только `optionKey`.
- Реальная идентичность карты хранится только в server-side offer (DB).
- confirm принимает `pickOptionKeys[]` (предпочтительно) или legacy `pickCardIds[]`.
- Сервер проверяет, что ключ/ID принадлежит offer этого сундука/сессии; чужой/повторный/вне пула ключ отклоняется.

### Пример pending (ответ select/open/getResult при `state=pending_choice`, family=`scout_draft`)
```json
{
  "ok": true,
  "state": "pending_choice",
  "pending": {
    "version": "triumph-v1",
    "family": "scout_draft",
    "level": 2,
    "collection": "national",
    "picks": 1,
    "options": [
      { "optionKey": "3f3b0b0d-5d7a-4d8d-a2f3-8e1f2c0a9b11" },
      { "optionKey": "9ac0d5d0-6f9d-4e64-9f0f-0b2b7a8c1d22" },
      { "optionKey": "1d2f3a4b-5c6d-7e8f-9012-3456789abcde" }
    ],
    "createdAt": "2026-12-18T00:00:00.000Z"
  }
}
```

### Пример confirm request (новый)
```json
{
  "chestId": "11111111-1111-4111-8111-111111111111",
  "pickOptionKeys": ["9ac0d5d0-6f9d-4e64-9f0f-0b2b7a8c1d22"]
}
```

### Пример confirm request (legacy compat)
```json
{
  "chestId": "11111111-1111-4111-8111-111111111111",
  "pickCardIds": ["22222222-2222-4222-8222-222222222222"]
}
```

## 2) Scout draft result/history: реальные выбранные карты

### Стало
`receipt.details` для `scout_draft` содержит `pickedCards[]` с реальными данными выбранных карт (для показа после подтверждения/reload/history). `picks` (cardId[]) сохранён для совместимости.

### Пример receipt.details
```json
{
  "picks": ["22222222-2222-4222-8222-222222222222"],
  "options": ["22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444"],
  "pickedCards": [
    {
      "cardId": "22222222-2222-4222-8222-222222222222",
      "rarity": "rare",
      "playerName": "Player Name",
      "setId": "national-main"
    }
  ],
  "collection": "national"
}
```

## 3) Pending resume read path

### Было (проблема)
`open/getResult` возвращали `state=pending_choice`, но не возвращали `pending` offer.

### Стало (additive)
`openTriumphChest` и `getMyTriumphChestResult` возвращают `pending` (если есть) при `pending_choice`. Для scout draft pending санитизируется.

### Пример
```json
{
  "ok": true,
  "state": "pending_choice",
  "chest": { "id": "...", "status": "pending_choice" },
  "receipt": null,
  "pending": { "family": "mystery_case", "outcome": "jackpot", "pendingPromotionPack": { "level": 2, "grantIndex": 3 } }
}
```

## 4) Santa mandatory bonus visible in response (additive)

### Стало
`openTriumphChest` возвращает `santaBonus` (additive) когда применялся/проверялся обязательный бонус santa gift.

```json
{
  "ok": true,
  "state": "available",
  "santaBonus": {
    "applied": true,
    "receiptId": "santa_gift_bonus:...:first_gift_bonus",
    "skipped": false
  }
}
```

## 5) Discovery error condition (non-spoiler)

`discoverWinterTrial` теперь возвращает понятное условие доступа без спойлера:
- не активный участник сезона / нет активного сезона нужного маршрута -> `FORBIDDEN` с понятным сообщением
- маршрут ещё не достиг зимней главы -> `CHAPTER_NOT_OPEN` с сообщением «Эта находка пока недоступна на твоём маршруте.»

UI egg components показывают `error.message` сервера (если есть) вместо общего сбоя.

## Тесты / проверки

- `npx tsc --noEmit -p tsconfig.json` (main repo) — PASS.
- SQL-проверка на `footballrace_stage046_acceptance` (127.0.0.1:55459): eligible player pos=83 role=player => discovery condition PASS; chapter1 pos=10 => FORBIDDEN by position (ожидаемо). Dry-run insert+rollback PASS.
- Полные интеграционные/браузерные проверки A0/A1/P0/С1/B2 частично блокированы средой (см. WORKING_STATE): нет поднятого изолированного Next стенда в этой итерации, нет полного прогона PG-тестов на 55459 после изменений.


## 6) Reward details for 6 families x 4 levels (additive, 04.6.1-03 / reward-details TZ)

### Цель
Игроку показывать состав награды по фактическому уровню сундука (после раскрытия) с коротким описанием и структурированными подробностями «Подробнее». Без процентов/весов/технических ID/скрытых исходов.

### Изменение (совместимое)
В `options[]` (`getTriumphChestOptionsAction`) добавлены поля:
- `publicContents: string` — короткая сводка (<= 240 символов), только русский текст.
- `publicDetails` — структурированные подробности:
  - `version: "triumph-reward-details-v1"`
  - `family`, `level`
  - `guaranteed[]`, `possible[]`, `conditions[]`, `steps[]`
  - элемент: `{ text, imageKey?, quantity?, quantityMin?, quantityMax?, rarity? }`
  - `imageKey` — стабильный семантический ключ (маппинг на локальные ассеты на стороне UI). HTML/URL не передаются.

Источник данных: те же серверные правила (`TRIUMPH_CHEST_CONFIG` / `winter-cosmetic-catalog` / `tactical-inventory` / `dice`), что и фактическая выдача. Баланс/вероятности не менялись.

### Ограничения
- Просмотр options/details не выполняет open/select/equip/grant (read-only).
- Данные вычисляются из серверных правил; не содержат весов/процентов/будущих имён/ID карт.
- Для Santa обязательный бонус остаётся отдельным полем `santaBonus` в open-result (см. раздел 4), не смешивается с выбором основной награды.
- Для скаут-драфта: до подтверждения выбор по `optionKey`; личности/редкость не раскрываются в pending/options.
