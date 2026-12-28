# TECH‑12 • Выпуск после GO

Текущий статус TECH‑12.1 — NO‑GO. Девять участников и поздняя жеребьёвка утверждены. Условное разрешение на выпуск зафиксировано; штатный Render Live `c13680a3764dffb39adcb46904270827eaccdf9b`. Права на музыкальные записи не подтверждены. До закрытия условий не начинать production-публикацию. Ссылки: [контракты](REWARD_CONTRACTS.md), [проверки](QA_REPORT.md), [откат](ROLLBACK_RUNBOOK.md).

1. Подтвердить права на звук и финальную приёмку. Закрыть явно отмеченные непроверенные сценарии. Подтвердить точные production HEAD и Render Live SHA. Повторно сверить идентичность утверждённого roster, не запрашивая повторного утверждения того же списка. Если 31.12.2026 18:00 МСК прошло, остановить запуск жеребьёвки; новые даты требуют решения владельца.
2. Снять read-only состояние таблиц и кампании. Стандартной таблицы `supabase_migrations.schema_migrations` проверка не нашла. Сверить фактическую схему, метаданные и применённые миграции по релизным записям. Сохранить зашифрованную резервную копию схемы и данных, проверить `pg_restore --list` и восстановление в изолированном контуре. Сохранить исходные SHA, флаги и агрегаты прогресса.
3. После выполнения условий TECH‑12.1 применить по порядку `20270103_art12_secret_wish.sql`, `20270104_art12_late_draw.sql`, `20270105_art12_collection_ownership.sql`, `20270106_art12_icon_ownership.sql`, `20270107_art12_supply_grants.sql`, `20270108_art12_collection_equipment.sql`. Сверить `RLS`, ACL, FK, пустую начальную кампанию и `enabled=false`. При существующем roster остановить подготовку поздней жеребьёвки и сверить записи.
4. Опубликовать утверждённый SHA в `frontend-finish` обычным fast-forward. Дождаться Live на существующем Render. Сверить точный SHA по уже запланированному GitHub Actions. Все `ART12_SECRET_WISH_*` выключены, другие флаги не менять.
5. В согласованное окно разрешить `ART12_SECRET_WISH_ENABLED=true` и на время операции `ART12_SECRET_WISH_LATE_DRAW_ENABLED=true`. Под авторизованным администратором открыть `/admin/secret-wish`, выбрать подтверждённые профили и зафиксировать список. Сверить количество и один аудит, не читать распределение. Сразу выключить флаг поздней жеребьёвки. Кампания остаётся выключенной до проверки возраста окна и факта фиксации.
6. После проверки совместимости и авторизации включить `campaign.enabled` и открывать выдачу только полностью готовым адаптером. Флаг `ART12_SECRET_WISH_DELIVERY_ENABLED` отделён от доступа к письмам и архиву. Production smoke не расходует подарки, не пишет письма и не начисляет тестовые награды. Проверить чтение маршрута, статус почты, недоступность для spectator, существующие зимние испытания, журнал и фоновые задачи.

### Проверка утверждённой девятки перед открытием почты

Запрос показывает только агрегаты. Ожидается `9 / 9 / 9 / 0` и `enabled=false`. Любое расхождение останавливает открытие. Сверить один аудит позднего запуска отдельно.

```sql
select count(*) as participants, count(recipient_id) as assignments,
       count(distinct recipient_id) as unique_recipients,
       count(*) filter (where profile_id=recipient_id) as self_assignments
  from public.secret_wish_participants
 where campaign_id='secret-wish-2027';
select enabled, roster_locked_at is not null as roster_locked
  from public.secret_wish_campaigns where campaign_id='secret-wish-2027';
select count(*) as audited_late_draws, max(participants) as audited_participants
  from public.secret_wish_late_draw_audit where campaign_id='secret-wish-2027';
```
