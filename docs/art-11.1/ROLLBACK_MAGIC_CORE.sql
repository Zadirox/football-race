-- Только при согласованном откате приложения ART-11 на старую версию.
-- Не применять как часть обычной миграции. Сначала остановить запись попыток
-- на новой версии, затем выполнить этот SQL и сразу вернуть старое приложение.
-- Сохраняет историю, уже подтверждённые победы и все награды.
begin;
update public.winter_trial_attempts a
   set status = 'voided', finished_at = greatest(a.play_at, clock_timestamp())
 where a.trial_id = 'magic'
   and a.rules_version = 'magic-core/1.0.0'
   and a.status = 'active'
   and not exists (select 1 from public.winter_trial_wins w where w.attempt_id = a.id);
commit;
-- Расширенное ограничение status оставляем: старый код не читает voided
-- как активную/проигранную попытку, удалять историю для отката не требуется.
