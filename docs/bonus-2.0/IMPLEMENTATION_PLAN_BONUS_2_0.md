# IMPLEMENTATION PLAN — Bonus 2.0 (Competitive Balance 2.0)

> **Актуальная корректировка (B3 входной контроль):** см. [B2_2_ERRATA.md](./B2_2_ERRATA.md). Таблица распределений в разделе 3.1/захардкоженные распределения симуляции и формулировка процента отставания уточнены; использовать числа из errata/артефакта `performance_eval_recommendation.json`.


Дата: 2026-12-20  
Статус: план реализации (без изменений production).  
Основание: `FINAL_GAME_DESIGN_BONUS_2_0.md`, `FINAL_BALANCE_REPORT_BONUS_2_0.md`, подтверждённые решения D-B2-011..D-B2-014.

## 0. Ограничения

- Только изолированная ветка/worktree. Production/БД игроков/cron/реальные начисления не трогать.
- Не применять prod-миграции без отдельного подтверждения.
- Не обходить лимиты/ToS SSTATS. O-B2-004 должен быть закрыт до production-автоматизации.
- Исторические начисления не пересчитывать.

## 1. Последовательность (зависимости)

### Фаза A — Подготовка данных и идентификация (блокирующая)

1. **Закрыть O-B2-004**: подтвердить ToS/SLA/лимиты/право использования SSTATS/LS. Без этого — только ручной/ограниченный режим.
2. **Закрыть O-B2-003**: регламент аномальных матчей/составов (id39/id78 и т.п.) — ручная проверка/denylist/feature flag.
3. **Ручная проверка 150 карточек** через `docs/bonus-2.0/bonus2_manual_review.html`.
   - Вход: `data/bonus2/out/manual_review_pack_v2.json`.
   - Выход: JSON/CSV решений владельца.
   - Импорт только подтверждённых соответствий в `player_provider_identities`.
4. **Миграция/схема identity** (draft уже есть): проверить `supabase/migrations/20261220_draft_player_provider_identities.sql`, добавить уникальные ограничения, audit-поля, статусный workflow (`candidate/confirmed/rejected`), source/confidence.
5. **Backfill** подтверждённых 540+N записей отдельным идемпотентным скриптом.

**Gate A**: >=95% подтверждённых идентичностей для активного пула; 0 конфликтов; ручная очередь для остатка.

### Фаза B — Performance engine (без компенсации)

1. **Нормализация статистики провайдера** (адаптер):
   - вход: raw `/Ls/GameLineups`;
   - выход: нормализованный объект (`minutesPlayed`, `rating`, `goals`, `assists`, `saves`, `tacklesWon`, `goalsConceded`, `penaltiesSaved`, `interceptions`, `clearances`, `keyPasses`, `dribblesWon`, `shotsOnTarget`, `passesTotal`, `accuratePassesPercent`).
   - missing = unknown (не 0).
2. **Калькулятор performance** (чистая функция):
   - вход: нормализованная статистика + роль/слот;
   - выход: `baseEligible`, `maxProvenLevel`, `unknownBlocksHigher`, `eligibleForRecheck`, `reasonCodes`, `evidence`.
   - использовать только подтверждённые правила x1 и калиброванные x1.5/x2 после подтверждения владельцем.
3. **Хранилище результатов**:
   - таблица `lineup_performance_results` (или расширение `lineup_card_results`) с полями: `match_id`, `lineup_slot_id`, `profile_id`, `card_instance_id`, `provider`, `provider_player_id`, `status` (`not_played|pending_unknown|resolved`), `proven_level`, `provisional_level`, `base_points`, `awarded_points`, `compensation_points`, `multiplier_performance`, `multiplier_catchup`, `evidence_json`, `resolved_at`, `recheck_at`.
   - уникальность по slot+match.
4. **Dry-run** на 20+ матчах (уже есть кэш) + расширенная выборка.
   - отчёт: распределение x1/x1.5/x2 по позициям, unknown %, GK vs others.
5. **Safe accrual**:
   - если x1 доказан, x2/x1.5 unknown -> начислить x1, пометить `eligible_for_recheck`.
   - идемпотентный recheck доначисляет разницу (`awarded_delta`) без дублей.

**Gate B**: dry-run отчёт подтверждён; распределение близко к 70–80/15–25/3–7; GK не доминирует; unknown обработан безопасно.

### Фаза C — Компенсация очков (feature flag)

1. **Снимок множителя на игровой день**:
   - таблица `daily_catchup_snapshots` (`season_id, profile_id, game_day, avg_top3_points, player_points, gap_pct, multiplier, created_at`).
   - считать только активных (определение подтвердить).
2. **Применение множителя** только к `prediction_hit`, `exact_score`, `card_bonus`.
3. **Аудит начислений**: `base_points`, `compensation_points`, `awarded_points`, `multiplier`, `snapshot_id`.
4. **Feature flag** `bonus2_points_catchup_enabled`.
5. **Dry-run** на исторических/модельных данных; проверка округления half-up.

**Gate C**: нет изменений достижений; нет задних пересчётов; идемпотентность повторного прогона.

### Фаза D — Компенсация дистанции (feature flag)

1. **Снимок дистанции** (`avg_top3_cells`, `gap_pct_cells`).
2. **Выдача компенсационных кубиков**:
   - source `catchup` (уже есть в схеме).
   - уникальный ключ идемпотентности за день.
   - лимиты: 3/день, банк 6 неиспользованных компенсационных.
   - условие: >=80% доступных прогнозов за игровой день; при 0 доступных прогнозов не выдавать.
3. **Учет банка**: отдельный счётчик/запрос по source=`catchup` и `consumed_at is null`.
4. **Интеграция с Кубычом**: использовать обычный roll-путь; ограничения winter pass не менять.
5. **Feature flag** `bonus2_distance_catchup_enabled`.

**Gate D**: повторный запуск не создаёт дубликаты; банк не превышает 6; обычные кубики не ограничены.

### Фаза E — Рейтинги

1. **Точность**: материализованный/запросный расчёт adjustedAccuracy; порог 50; статус «Калибровка».
2. **Менеджер**: агрегат по финализированным слотам; минимум 20.
3. **Коллекционер**: уникальные canonical players.
4. UI: показывать обычную/скорректированную точность, число ответов/слотов.

**Gate E**: сортировка и пороги соответствуют спецификации.

### Фаза F — Исправления начислений (C)

1. Админ-действие «доначислить» (авто/ручной запуск) — идемпотентно.
2. Админ-действие «списание» — только ручное подтверждение, причина, аудит, уведомление.
3. Журнал `award_corrections`.
4. Запрет автоматического отката позиций/кубиков/достижений/наград.

## 2. Миграции (план)

- `player_provider_identities` (уже draft) — довести до production-ready.
- `lineup_performance_results` / расширение `lineup_card_results`.
- `daily_catchup_snapshots`.
- `award_corrections` (audit).
- Индексы уникальности/идемпотентности:
  - identity: `(provider, provider_player_id)` unique; `(canonical_player_id, provider, entity_type)` unique.
  - performance: `(lineup_slot_id, match_id)` unique.
  - catchup dice: `(season_id, profile_id, game_day, source)` unique for catchup grants.
  - snapshots: `(season_id, profile_id, game_day, kind)` unique.

Все миграции — сначала в изолированной копии/стейдж, затем отдельное согласование на prod.

## 3. Feature flags

- `bonus2_identity_enabled`
- `bonus2_performance_enabled`
- `bonus2_safe_provisional_accrual_enabled`
- `bonus2_points_catchup_enabled`
- `bonus2_distance_catchup_enabled`
- `bonus2_ratings_v2_enabled`

Рекомендуемый порядок включения: identity → performance dry-run → performance → provisional accrual → points catchup → distance catchup → ratings.

## 4. Тестирование

- **Unit**: калькулятор performance (x1/x1.5/x2, unknown/missing, not_played), point multiplier bands (exclusive upper bounds), rounding half-up, distance bands, dice bank cap, idempotency keys.
- **Integration**: resolve pipeline с моками LS payloads; повторный прогон не создаёт дублей; provisional x1 -> recheck top-up.
- **Simulation/regression**: прогон `simulate_b2_2_final.mjs` + dry-run на кэше lineups.
- **Manual**: HTML review 150 карточек; admin correction flow; UI отчёты.
- **Observability**: метрики unknown rate, recheck queue, compensation volume, duplicate-prevented count.

## 5. Dry-run и безопасный запуск

1. Dry-run identity import (no writes).
2. Dry-run performance на кэше (no writes).
3. Staging write run с feature flags off for users.
4. Включить `bonus2_performance_enabled` только для админ-просмотра.
5. Включить safe accrual.
6. Включить points catchup.
7. Включить distance catchup.
8. Включить ratings.
9. Мониторинг 24-72ч после каждого шага.

Rollback: выключение feature flag; данные аудита сохраняются; автоматические списания не используются.

## 6. Зависимости и блокеры

- O-B2-004 (SSTATS ToS/лимиты/права) — blocker для автоматизации.
- O-B2-003 (аномальные матчи/составы) — blocker для полной автоматизации финализации.
- Подтверждение владельцем калиброванных порогов x1.5/x2.
- Подтверждение определения «активный участник сезона» для топ-3.
- Ручная проверка 150 карточек.

## 7. Что не делаем в этом этапе

- Не меняем production.
- Не пересчитываем исторические начисления.
- Не включаем live-статистику как источник финального бонуса.
- Не реализуем все доп. механики из раздела 7 B2.2 (они в backlog/spec only).
