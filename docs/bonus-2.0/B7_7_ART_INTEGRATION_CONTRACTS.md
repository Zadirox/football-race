# B7.7 — Контракты подключения художественных пакетов ART-4..ART-7

Статус: подготовлено для технической заморозки B7.7.  
Ограничения: без конкурирующих художественных ассетов; без изменения игровых формул/порогов/экономики; без production wiring.

## Общие правила
- Все новые визуальные/звуковые ассеты подключаются только через существующие контракты слоёв/каталогов, без правки расчётной логики.
- Эмблемы достижений: `public/assets/achievements/**` + маппинг в `lib/achievements/ui.ts` (`getAchievementEmblemPaths`, `getAchievementCardImagePath`).
- Не подменять утверждённые PNG/SVG/WebP ассеты; проверять SHA256 по manifest архива перед подключением.
- Для UI-состояний сохранять fallback на текст/существующий бейдж при отсутствии ассета.

## ART-4 — VFX/SFX множителей выступлений

### Цель
Визуальный/звуковой отклик для множителей выступлений (x1 / x1.5 / x2 / x0), без изменения расчёта.

### Точки подключения (код)
- `app/(game)/matches/MatchesClient.tsx` — Match Center: карточка состава, блок «Предв. множитель / Предв. бонус / Статус», легенда критериев множителя (`performance_v3`).
- `app/(game)/matches/stadium-board.module.css` — стили Match Center (слоты, бейджи, легенда).
- `app/(game)/lineups/page.tsx` — состав на матч (если потребуется зеркальный индикатор множителя/статуса; только отображение).

### Контракт данных (только чтение)
- Источник факта начисления: `LineupSlotView.bonusAwarded`, `LineupSlotView.bonusPoints`, `LineupSlotView.bonusMethod` (заполняется из `lineup_card_results` через `lib/repo/lineups.ts#getMyLineup`).
- Источник предварительной оценки (если показывается): уже существующие UI-вычисления/лейблы; не считать финальный множитель на клиенте как источник истины.
- Разрешённые состояния UI: `ожидание матча` / `live (предв.)` / `ожидает подтверждения` / `начислено (история)`.

### Контракт ассетов (предлагаемый)
- `public/assets/fx/performance/multiplier-x1.webp` (опц.)
- `public/assets/fx/performance/multiplier-x15.webp`
- `public/assets/fx/performance/multiplier-x2.webp`
- `public/assets/fx/performance/multiplier-x0.webp` (опц., нейтральный)
- `public/assets/sfx/performance/multiplier-up.mp3` (опц.)
- `public/assets/sfx/performance/multiplier-max.mp3` (опц.)
Воспроизведение SFX — только по явному пользовательскому действию/настройке (без автозвука).

### Ограничения
- Не показывать VFX «начислено» для предварительных/live данных.
- Не менять значения множителей/порогов (performance_v3).

## ART-5 — Аналитика и Match Center

### Цель
Художественное оформление аналитики и Match Center без изменения источников данных.

### Точки подключения (код)
- `app/(game)/analytics/page.tsx` — серверная загрузка: fixture, реальные отчёты `listCardBonusReportsForProfile` (подтверждённый журнал card_bonus_reports), scouting, Team of Week.
- `app/(game)/analytics/AnalyticsClient.tsx` — вкладки/блоки: Форма, Отчёты, Скаутинг, Команда недели; рендер реальных отчётов (`RealHistory`) и fixture.
- `app/(game)/matches/MatchesClient.tsx` — Match Center (состав, бонусы, статусы, легенда).
- `app/(game)/matches/stadium-board.module.css` — визуальный слой Match Center.

### Контракт данных (только чтение)
- Аналитика «реальная история начислений»: `CardBonusReportView[]` из `lib/repo/card-bonus-reports.ts` (подтверждённые отчёты). Это фактический журнал начислений для UI аналитики.
- Аналитика fixture: `lib/bonus2/football-intelligence/fixture.ts` (кэшированный dry-run) — только как демонстрационный/вспомогательный слой; не путать с подтверждённым журналом.
- Match Center фактический бонус: `lineup_card_results` через `getMyLineup`.

### Контракт ассетов (предлагаемый)
- `public/assets/art5/analytics/*` (фоны/иллюстрации/иконки)
- `public/assets/art5/match-center/*`
- Иконки состояний подтверждения/предварительности — переиспользовать существующий дизайн-язык, без новых смыслов статусов.

## ART-6 — Рейтинги и Команда недели

### Цель
Оформление рейтингов и блока «Команда недели» без изменения формулы/весов.

### Точки подключения (код)
- `app/(game)/analytics/AnalyticsClient.tsx` — блок `TeamOfWeekPanel` (использует `fixture.teamOfWeek`).
- `lib/bonus2/team-of-week/fixture.ts` + `data/bonus2/out/team_of_week_snapshot.json` — снимок ToW (read-only).
- `lib/bonus2/team-of-week/types.ts` / `compute.ts` — контракт данных/причины (только чтение; не менять веса).
- `app/(game)/standings/*` — рейтинги (если ART-6 включает визуал рейтингов).

### Контракт данных
- ToW: `TeamOfWeekPayload` (`formation`, `slots[]`, `coverage`, `published`, `publishedAt`). Показывать бейдж «черновик/не опубликовано», если `published=false`.
- Не утверждать и не менять формулу 55/30/15 (ожидает подтверждения владельца).

### Контракт ассетов (предлагаемый)
- `public/assets/art6/team-of-week/*` (фон поля/рамки/бейджи)
- `public/assets/art6/ratings/*`

## ART-7 — Оформление обновления

### Цель
Упаковка обновления (баннеры/экраны «что нового») без влияния на механику.

### Точки подключения (код)
- `app/(game)/dashboard/page.tsx` или существующий news/notice слот (если используется) — только визуальный блок.
- `components/ui/*` — существующие Panel/Notice/Modal.

### Контракт
- Текст/креатив согласуются отдельно; технически подключать как статический контент/ассеты.
- Не создавать дублирующие страницы, если достаточно существующего блока уведомлений.

## Контрольный список при интеграции
- Проверить SHA256 всех подключаемых файлов по manifest.
- Проверить отсутствие битых путей/дублей/конфликтов имён.
- Не добавлять GLB/Blender/WebGL.
- Не менять расчётные модули: `lib/bonus2/apply/*`, `lib/bonus2/performance/*`, `lib/achievements/*` (кроме безопасного маппинга ассетов).
- После интеграции: `tsc --noEmit`, целевые тесты, визуальная проверка только затронутых экранов.
