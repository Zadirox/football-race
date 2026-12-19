# Stage 04.6.1-01 — точка разделения (S1)

## База (фактический снимок)

- Репозиторий/копия: `C:\Users\shahm\.codex\worktrees\winter-final\football`
- Ветка: `codex/winter-final`
- HEAD (полный): `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5`
- Tree (полный): `2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7`
- Сообщение HEAD: `stage 04.6.1: restore stand styling and remove WINTER_* UI labels`
- Локальный checkpoint tag: `stage04.6.1-01-base` -> `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5`
- Состояние рабочего дерева на старте: чистое (`git status --short` пустой, diff/staged пустые). Более новых правок не обнаружено.
- Действующий стенд владельца (не трогать): 32396 (pid 21260 слушает; launcher powershell pid 10524), auth 32390/32391, PG 55459.

## Версии среды (зафиксировано на машине сборки)

- Node.js: `v24.16.0`
- npm: `11.13.0` (lockfile: `package-lock.json`)
- pnpm/yarn: не установлены / не используются (`packageManager` в package.json не задан)
- Next.js (package.json): `^15.5.0`
- Three.js (package.json): `^0.187.0`
- ОС фиксации: Windows (PowerShell), локальная машина разработчика.

## Контрольные суммы исходных файлов

| Файл | SHA-256 |
|---|---|
| `package-lock.json` | `CEF4D3E0E02182B61800D2C370CEE543D792ADA559B06AA5152D999CCA62F335` |
| `docs/winter-capital/FOOTBALLRACE_04_6_1_01_OPENCODE_WORKSPACE.md` (копия ТЗ) | `90D1EEB36E5D93B4E4C0062009D11104C5B0964F6B0ED671EAD46049183FCEEB` |
| `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_04_6_1_01_OPENCODE_WORKSPACE.md` (исходный ТЗ) | `90D1EEB36E5D93B4E4C0062009D11104C5B0964F6B0ED671EAD46049183FCEEB` (совпадает) |
| `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_STAGE04_TRIUMPH_CHESTS_PHASE_C2.zip` (исходный C2 архив) | `8362022B...3434F5` (полное значение зафиксировано в WORKING_STATE/HANDOFF; архив не менялся) |

Примечание: полная SHA-256 C2-архива — `8362022bcd9341441c4e63675c524d5bf8d1d5f28ecf656bc07a4f2d513434f5` (из предыдущей фиксации Stage 04.6).

## Что отсутствует / существует только в QA (S1)

| Объект | Статус | Примечание |
|---|---|---|
| `app/winter-master-qa/*` | существует в исходниках, QA-only | Маршруты QA-аудита (arrival/atlas/cinematics/equipment/mechanics/rewards/stage03/tactics/updates). Не штатный игроковой поток. В пакете помечены как QA. |
| `public/triumph-cinema/cinema/index.js` (оригинал) | есть в public/runtime | Оригинал сохранён; браузерный вход — `index.app.js` (патч импортов только в public-копии). |
| Документация/QA/demo/tests исходного C2 zip | отсутствуют в public (намеренно) | Удалены при приведении public к runtime-минимуму; оригинальный архив C2 сохранён во внешней папке handoff. |
| `.env*`, секреты, приватные конфиги | отсутствуют/не переносятся | По ограничению безопасности. |
| `node_modules/`, `.next/`, `.git/` | отсутствуют в пакете (намеренно) | Воспроизводятся установкой/сборкой. |
| Реальные PG/GoTrue/auth владельца | не переносится | Экспортная копия использует изолированный адаптер (только в export copy). |
| `public/cards` данные в acceptance DB | каталог пуст (`cards=0`) | Ограничение данных стенда; ассеты/структура в репозитории присутствуют. |
| Git LFS объекты | не обнаружены | `git lfs ls-files` пуст. |
| Неотслеживаемые ассеты | не обнаружены на старте | `git status` был чистым. |

## Границы S1

- Изменения для изоляции/запуска держать только в экспортной копии и перечислить отдельно (OWNERSHIP/README_RU/manifest).
- Тестовый запуск не переносить в штатную игру.
- Основная игра (auth/действия/RNG) не изменяется.
