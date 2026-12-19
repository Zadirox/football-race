# Reward details table (6x4) — server truth

Generated from `lib/game/triumph-chest-details.ts` (04.6.1-03). No weights/percentages/hidden IDs.

## promotion_pack / level 1

- publicContents: Пак повышения: 1 карта. Доступные коллекции: Клубы или Сборные. Внутри только карты, которых у вас ещё нет в этой коллекции.
- guaranteed:
  - Закрытый пак повышения: 1 карта [imageKey=pack/promotion] [qty=1]
  - Коллекция на выбор: Клубы или Сборные [imageKey=collection/choice]
- possible:
  - Обычная [imageKey=rarity/common] [rarity=common]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legend] [rarity=legend]
- conditions:
  - В пак попадают только карты, которых у вас ещё нет в выбранной коллекции. [imageKey=rule/no-duplicates]
  - Доступность коллекции зависит от наличия подходящих карт для вашего профиля. [imageKey=rule/availability]
- steps:
  - Выберите коллекцию и подтвердите получение. [imageKey=step/choose]
  - Пак появится в разделе «Коллекция». Открывается отдельно. [imageKey=step/open-later]

## promotion_pack / level 2

- publicContents: Пак повышения: 1 карта. Доступные коллекции: Клубы или Сборные. Внутри только карты, которых у вас ещё нет в этой коллекции.
- guaranteed:
  - Закрытый пак повышения: 1 карта [imageKey=pack/promotion] [qty=1]
  - Коллекция на выбор: Клубы или Сборные [imageKey=collection/choice]
- possible:
  - Обычная [imageKey=rarity/common] [rarity=common]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legend] [rarity=legend]
- conditions:
  - В пак попадают только карты, которых у вас ещё нет в выбранной коллекции. [imageKey=rule/no-duplicates]
  - Доступность коллекции зависит от наличия подходящих карт для вашего профиля. [imageKey=rule/availability]
- steps:
  - Выберите коллекцию и подтвердите получение. [imageKey=step/choose]
  - Пак появится в разделе «Коллекция». Открывается отдельно. [imageKey=step/open-later]

## promotion_pack / level 3

- publicContents: Пак повышения: 2 карты. Доступные коллекции: Клубы или Сборные. Внутри только карты, которых у вас ещё нет в этой коллекции.
- guaranteed:
  - Закрытый пак повышения: 2 карты [imageKey=pack/promotion] [qty=2]
  - Коллекция на выбор: Клубы или Сборные [imageKey=collection/choice]
- possible:
  - Обычная [imageKey=rarity/common] [rarity=common]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legend] [rarity=legend]
- conditions:
  - В пак попадают только карты, которых у вас ещё нет в выбранной коллекции. [imageKey=rule/no-duplicates]
  - Доступность коллекции зависит от наличия подходящих карт для вашего профиля. [imageKey=rule/availability]
- steps:
  - Выберите коллекцию и подтвердите получение. [imageKey=step/choose]
  - Пак появится в разделе «Коллекция». Открывается отдельно. [imageKey=step/open-later]

## promotion_pack / level 4

- publicContents: Пак повышения: 2 карты. Доступные коллекции: Клубы или Сборные. Внутри только карты, которых у вас ещё нет в этой коллекции.
- guaranteed:
  - Закрытый пак повышения: 2 карты [imageKey=pack/promotion] [qty=2]
  - Коллекция на выбор: Клубы или Сборные [imageKey=collection/choice]
- possible:
  - Обычная [imageKey=rarity/common] [rarity=common]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legend] [rarity=legend]
- conditions:
  - В пак попадают только карты, которых у вас ещё нет в выбранной коллекции. [imageKey=rule/no-duplicates]
  - Доступность коллекции зависит от наличия подходящих карт для вашего профиля. [imageKey=rule/availability]
- steps:
  - Выберите коллекцию и подтвердите получение. [imageKey=step/choose]
  - Пак появится в разделе «Коллекция». Открывается отдельно. [imageKey=step/open-later]

## tactical_set / level 1

- publicContents: Тактический набор: 1 предмет. Какие именно предметы выпадут — станет ясно после получения.
- guaranteed:
  - Вы получите 1 тактический предмет. [imageKey=tactical/set] [qty=1]
- possible:
  - Щит — Защищает от принудительного отката. [imageKey=tactical/shield]
  - Второй шанс — Даёт один переброс до начала движения. Новый результат обязателен. [imageKey=tactical/second-chance]
  - Очищение — Снимает выбранный отрицательный эффект. [imageKey=tactical/cleanse]
  - Подножка — Уменьшает следующий бросок соперника на один, до минимума в один шаг. [imageKey=tactical/trip]
- conditions:
  - В инвентаре хранится до 5 тактических предметов. [imageKey=rule/inventory-limit]
  - Если свободных слотов меньше, чем предметов в наборе, лишние предметы не будут добавлены. [imageKey=rule/overflow]
- steps:
  - Подтвердите получение набора. [imageKey=step/confirm]
  - Предметы сразу попадут в тактический инвентарь при наличии свободных слотов. [imageKey=step/inventory]

## tactical_set / level 2

- publicContents: Тактический набор: 2 предмета. Какие именно предметы выпадут — станет ясно после получения.
- guaranteed:
  - Вы получите 2 тактических предмета. [imageKey=tactical/set] [qty=2]
- possible:
  - Щит — Защищает от принудительного отката. [imageKey=tactical/shield]
  - Второй шанс — Даёт один переброс до начала движения. Новый результат обязателен. [imageKey=tactical/second-chance]
  - Очищение — Снимает выбранный отрицательный эффект. [imageKey=tactical/cleanse]
  - Подножка — Уменьшает следующий бросок соперника на один, до минимума в один шаг. [imageKey=tactical/trip]
- conditions:
  - В инвентаре хранится до 5 тактических предметов. [imageKey=rule/inventory-limit]
  - Если свободных слотов меньше, чем предметов в наборе, лишние предметы не будут добавлены. [imageKey=rule/overflow]
- steps:
  - Подтвердите получение набора. [imageKey=step/confirm]
  - Предметы сразу попадут в тактический инвентарь при наличии свободных слотов. [imageKey=step/inventory]

## tactical_set / level 3

- publicContents: Тактический набор: 2 предмета. Какие именно предметы выпадут — станет ясно после получения.
- guaranteed:
  - Вы получите 2 тактических предмета. [imageKey=tactical/set] [qty=2]
- possible:
  - Щит — Защищает от принудительного отката. [imageKey=tactical/shield]
  - Второй шанс — Даёт один переброс до начала движения. Новый результат обязателен. [imageKey=tactical/second-chance]
  - Очищение — Снимает выбранный отрицательный эффект. [imageKey=tactical/cleanse]
  - Подножка — Уменьшает следующий бросок соперника на один, до минимума в один шаг. [imageKey=tactical/trip]
- conditions:
  - В инвентаре хранится до 5 тактических предметов. [imageKey=rule/inventory-limit]
  - Если свободных слотов меньше, чем предметов в наборе, лишние предметы не будут добавлены. [imageKey=rule/overflow]
- steps:
  - Подтвердите получение набора. [imageKey=step/confirm]
  - Предметы сразу попадут в тактический инвентарь при наличии свободных слотов. [imageKey=step/inventory]

## tactical_set / level 4

- publicContents: Тактический набор: 3 предмета. Какие именно предметы выпадут — станет ясно после получения.
- guaranteed:
  - Вы получите 3 тактических предмета. [imageKey=tactical/set] [qty=3]
- possible:
  - Щит — Защищает от принудительного отката. [imageKey=tactical/shield]
  - Второй шанс — Даёт один переброс до начала движения. Новый результат обязателен. [imageKey=tactical/second-chance]
  - Очищение — Снимает выбранный отрицательный эффект. [imageKey=tactical/cleanse]
  - Подножка — Уменьшает следующий бросок соперника на один, до минимума в один шаг. [imageKey=tactical/trip]
- conditions:
  - В инвентаре хранится до 5 тактических предметов. [imageKey=rule/inventory-limit]
  - Если свободных слотов меньше, чем предметов в наборе, лишние предметы не будут добавлены. [imageKey=rule/overflow]
- steps:
  - Подтвердите получение набора. [imageKey=step/confirm]
  - Предметы сразу попадут в тактический инвентарь при наличии свободных слотов. [imageKey=step/inventory]

## scout_draft / level 1

- publicContents: Скаутский драфт: выберите 1 карту из 3 досье. Коллекция: Клубы или Сборные. Без дублей по правилам.
- guaranteed:
  - Вы выберете 1 карту и получите только выбранное. [imageKey=scout/pick] [qty=1]
  - Вариантов на выбор: до 3 досье. [imageKey=scout/options] [max=3]
- possible:
  - Клубы: доступный пул зависит от вашей коллекции [imageKey=scout/club]
  - Сборные: доступный пул зависит от вашей коллекции [imageKey=scout/national]
- conditions:
  - До подтверждения показываются только допустимые подсказки без имени, рейтинга, редкости и портрета. [imageKey=rule/hidden-identity]
  - В драфт не попадают карты, которые уже есть в вашей коллекции этого сезона. [imageKey=rule/no-duplicates]
  - Если доступных карт меньше обычного, пул может быть сокращён, но выбор сохраняется при достаточном числе карт. [imageKey=rule/short-pool]
- steps:
  - Выберите коллекцию (клубы или сборные). [imageKey=step/choose-collection]
  - Изучите досье и подтвердите выбор. [imageKey=step/confirm-pick]

## scout_draft / level 2

- publicContents: Скаутский драфт: выберите 1 карту из 4 досье. Коллекция: Клубы или Сборные. Без дублей по правилам.
- guaranteed:
  - Вы выберете 1 карту и получите только выбранное. [imageKey=scout/pick] [qty=1]
  - Вариантов на выбор: до 4 досье. [imageKey=scout/options] [max=4]
- possible:
  - Клубы: доступный пул зависит от вашей коллекции [imageKey=scout/club]
  - Сборные: доступный пул зависит от вашей коллекции [imageKey=scout/national]
- conditions:
  - До подтверждения показываются только допустимые подсказки без имени, рейтинга, редкости и портрета. [imageKey=rule/hidden-identity]
  - В драфт не попадают карты, которые уже есть в вашей коллекции этого сезона. [imageKey=rule/no-duplicates]
  - Если доступных карт меньше обычного, пул может быть сокращён, но выбор сохраняется при достаточном числе карт. [imageKey=rule/short-pool]
- steps:
  - Выберите коллекцию (клубы или сборные). [imageKey=step/choose-collection]
  - Изучите досье и подтвердите выбор. [imageKey=step/confirm-pick]

## scout_draft / level 3

- publicContents: Скаутский драфт: выберите 1 карту из 5 досье. Коллекция: Клубы или Сборные. Без дублей по правилам.
- guaranteed:
  - Вы выберете 1 карту и получите только выбранное. [imageKey=scout/pick] [qty=1]
  - Вариантов на выбор: до 5 досье. [imageKey=scout/options] [max=5]
- possible:
  - Клубы: доступный пул зависит от вашей коллекции [imageKey=scout/club]
  - Сборные: доступный пул зависит от вашей коллекции [imageKey=scout/national]
- conditions:
  - До подтверждения показываются только допустимые подсказки без имени, рейтинга, редкости и портрета. [imageKey=rule/hidden-identity]
  - В драфт не попадают карты, которые уже есть в вашей коллекции этого сезона. [imageKey=rule/no-duplicates]
  - Если доступных карт меньше обычного, пул может быть сокращён, но выбор сохраняется при достаточном числе карт. [imageKey=rule/short-pool]
- steps:
  - Выберите коллекцию (клубы или сборные). [imageKey=step/choose-collection]
  - Изучите досье и подтвердите выбор. [imageKey=step/confirm-pick]

## scout_draft / level 4

- publicContents: Скаутский драфт: выберите 2 карты из 5 досье. Коллекция: Клубы или Сборные. Без дублей по правилам.
- guaranteed:
  - Вы выберете 2 карты и получите только выбранное. [imageKey=scout/pick] [qty=2]
  - Вариантов на выбор: до 5 досье. [imageKey=scout/options] [max=5]
- possible:
  - Клубы: доступный пул зависит от вашей коллекции [imageKey=scout/club]
  - Сборные: доступный пул зависит от вашей коллекции [imageKey=scout/national]
- conditions:
  - До подтверждения показываются только допустимые подсказки без имени, рейтинга, редкости и портрета. [imageKey=rule/hidden-identity]
  - В драфт не попадают карты, которые уже есть в вашей коллекции этого сезона. [imageKey=rule/no-duplicates]
  - Если доступных карт меньше обычного, пул может быть сокращён, но выбор сохраняется при достаточном числе карт. [imageKey=rule/short-pool]
- steps:
  - Выберите коллекцию (клубы или сборные). [imageKey=step/choose-collection]
  - Изучите досье и подтвердите выбор. [imageKey=step/confirm-pick]

## mystery_case / level 1

- publicContents: Таинственный чемодан: один случайный исход. Возможны кубики, обычные паки, тактические предметы и пак повышения по правилам уровня.
- guaranteed:
  - Вы получите один случайный исход из возможных для этого уровня. [imageKey=case/random]
- possible:
  - Неудачный исход: без игрового содержимого. [imageKey=case/unlucky]
  - Удачный исход: серебряный кубик (1–4), Обычный пак повышения. [imageKey=case/lucky]
  - Крупный выигрыш: золотой кубик (1–6), Обычный пак повышения ×2. [imageKey=case/big_win]
  - Джекпот: золотой кубик (1–6) ×2, Пак повышения уровня I Профессионал. [imageKey=case/jackpot]
- conditions:
  - Показанные группы — это альтернативные исходы, а не совместная выдача. [imageKey=rule/alternatives]
  - Состав внутри исхода выдаётся вместе только в рамках выпавшего исхода. [imageKey=rule/outcome-bundle]
- steps:
  - Подтвердите открытие чемодана. [imageKey=step/confirm]
  - После раскрытия увидите фактический итог и получите его содержимое. [imageKey=step/reveal]

## mystery_case / level 2

- publicContents: Таинственный чемодан: один случайный исход. Возможны кубики, обычные паки, тактические предметы и пак повышения по правилам уровня.
- guaranteed:
  - Вы получите один случайный исход из возможных для этого уровня. [imageKey=case/random]
- possible:
  - Неудачный исход: бронзовый кубик (1–3). [imageKey=case/unlucky]
  - Удачный исход: золотой кубик (1–6), Обычный пак повышения. [imageKey=case/lucky]
  - Крупный выигрыш: золотой кубик (1–6), серебряный кубик (1–4), Обычный пак повышения ×2. [imageKey=case/big_win]
  - Джекпот: золотой кубик (1–6) ×2, Пак повышения уровня II Мастер, Тактический предмет. [imageKey=case/jackpot]
- conditions:
  - Показанные группы — это альтернативные исходы, а не совместная выдача. [imageKey=rule/alternatives]
  - Состав внутри исхода выдаётся вместе только в рамках выпавшего исхода. [imageKey=rule/outcome-bundle]
- steps:
  - Подтвердите открытие чемодана. [imageKey=step/confirm]
  - После раскрытия увидите фактический итог и получите его содержимое. [imageKey=step/reveal]

## mystery_case / level 3

- publicContents: Таинственный чемодан: один случайный исход. Возможны кубики, обычные паки, тактические предметы и пак повышения по правилам уровня.
- guaranteed:
  - Вы получите один случайный исход из возможных для этого уровня. [imageKey=case/random]
- possible:
  - Неудачный исход: бронзовый кубик (1–3). [imageKey=case/unlucky]
  - Удачный исход: золотой кубик (1–6), Обычный пак повышения. [imageKey=case/lucky]
  - Крупный выигрыш: золотой кубик (1–6) ×2, Обычный пак повышения ×2. [imageKey=case/big_win]
  - Джекпот: золотой кубик (1–6) ×3, Пак повышения уровня III Элита, Тактический предмет. [imageKey=case/jackpot]
- conditions:
  - Показанные группы — это альтернативные исходы, а не совместная выдача. [imageKey=rule/alternatives]
  - Состав внутри исхода выдаётся вместе только в рамках выпавшего исхода. [imageKey=rule/outcome-bundle]
- steps:
  - Подтвердите открытие чемодана. [imageKey=step/confirm]
  - После раскрытия увидите фактический итог и получите его содержимое. [imageKey=step/reveal]

## mystery_case / level 4

- publicContents: Таинственный чемодан: один случайный исход. Возможны кубики, обычные паки, тактические предметы и пак повышения по правилам уровня.
- guaranteed:
  - Вы получите один случайный исход из возможных для этого уровня. [imageKey=case/random]
- possible:
  - Неудачный исход: серебряный кубик (1–4). [imageKey=case/unlucky]
  - Удачный исход: золотой кубик (1–6), бронзовый кубик (1–3), Обычный пак повышения. [imageKey=case/lucky]
  - Крупный выигрыш: золотой кубик (1–6) ×2, Обычный пак повышения ×3. [imageKey=case/big_win]
  - Джекпот: золотой кубик (1–6) ×3, Пак повышения уровня IV Легенда, Тактический предмет ×2. [imageKey=case/jackpot]
- conditions:
  - Показанные группы — это альтернативные исходы, а не совместная выдача. [imageKey=rule/alternatives]
  - Состав внутри исхода выдаётся вместе только в рамках выпавшего исхода. [imageKey=rule/outcome-bundle]
- steps:
  - Подтвердите открытие чемодана. [imageKey=step/confirm]
  - После раскрытия увидите фактический итог и получите его содержимое. [imageKey=step/reveal]

## individuality_set / level 1

- publicContents: Набор индивидуальности: один новый предмет оформления при наличии доступного. Без дублей. При полной коллекции добровольный выбор недоступен.
- guaranteed:
  - Один новый предмет индивидуальности, которого у вас ещё нет. [imageKey=cosmetic/new-item] [qty=1]
- possible:
  - Фишка [imageKey=cosmetic/token]
  - Кубик [imageKey=cosmetic/dice_skin]
  - След [imageKey=cosmetic/frame]
  - Аура [imageKey=cosmetic/aura]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legendary] [rarity=legendary]
  - Мифическая [imageKey=rarity/mythic] [rarity=mythic]
- conditions:
  - Предмет выбирается только из тех, которых ещё нет в вашей коллекции. [imageKey=rule/no-duplicates]
  - Если собраны все 24 обычных предмета, добровольный выбор этого набора недоступен. [imageKey=rule/complete-collection]
  - Компенсация применяется только к обязательному бонусу, а не к добровольному выбору. [imageKey=rule/compensation-scope]
- steps:
  - Получите предмет и при желании экипируйте его отдельным действием. [imageKey=step/equip]

## individuality_set / level 2

- publicContents: Набор индивидуальности: один новый предмет оформления при наличии доступного. Без дублей. При полной коллекции добровольный выбор недоступен.
- guaranteed:
  - Один новый предмет индивидуальности, которого у вас ещё нет. [imageKey=cosmetic/new-item] [qty=1]
- possible:
  - Фишка [imageKey=cosmetic/token]
  - Кубик [imageKey=cosmetic/dice_skin]
  - След [imageKey=cosmetic/frame]
  - Аура [imageKey=cosmetic/aura]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legendary] [rarity=legendary]
  - Мифическая [imageKey=rarity/mythic] [rarity=mythic]
- conditions:
  - Предмет выбирается только из тех, которых ещё нет в вашей коллекции. [imageKey=rule/no-duplicates]
  - Если собраны все 24 обычных предмета, добровольный выбор этого набора недоступен. [imageKey=rule/complete-collection]
  - Компенсация применяется только к обязательному бонусу, а не к добровольному выбору. [imageKey=rule/compensation-scope]
- steps:
  - Получите предмет и при желании экипируйте его отдельным действием. [imageKey=step/equip]

## individuality_set / level 3

- publicContents: Набор индивидуальности: один новый предмет оформления при наличии доступного. Без дублей. При полной коллекции добровольный выбор недоступен.
- guaranteed:
  - Один новый предмет индивидуальности, которого у вас ещё нет. [imageKey=cosmetic/new-item] [qty=1]
- possible:
  - Фишка [imageKey=cosmetic/token]
  - Кубик [imageKey=cosmetic/dice_skin]
  - След [imageKey=cosmetic/frame]
  - Аура [imageKey=cosmetic/aura]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legendary] [rarity=legendary]
  - Мифическая [imageKey=rarity/mythic] [rarity=mythic]
- conditions:
  - Предмет выбирается только из тех, которых ещё нет в вашей коллекции. [imageKey=rule/no-duplicates]
  - Если собраны все 24 обычных предмета, добровольный выбор этого набора недоступен. [imageKey=rule/complete-collection]
  - Компенсация применяется только к обязательному бонусу, а не к добровольному выбору. [imageKey=rule/compensation-scope]
- steps:
  - Получите предмет и при желании экипируйте его отдельным действием. [imageKey=step/equip]

## individuality_set / level 4

- publicContents: Набор индивидуальности: один новый предмет оформления при наличии доступного. Без дублей. При полной коллекции добровольный выбор недоступен.
- guaranteed:
  - Один новый предмет индивидуальности, которого у вас ещё нет. [imageKey=cosmetic/new-item] [qty=1]
- possible:
  - Фишка [imageKey=cosmetic/token]
  - Кубик [imageKey=cosmetic/dice_skin]
  - След [imageKey=cosmetic/frame]
  - Аура [imageKey=cosmetic/aura]
  - Редкая [imageKey=rarity/rare] [rarity=rare]
  - Эпическая [imageKey=rarity/epic] [rarity=epic]
  - Легендарная [imageKey=rarity/legendary] [rarity=legendary]
  - Мифическая [imageKey=rarity/mythic] [rarity=mythic]
- conditions:
  - Предмет выбирается только из тех, которых ещё нет в вашей коллекции. [imageKey=rule/no-duplicates]
  - Если собраны все 24 обычных предмета, добровольный выбор этого набора недоступен. [imageKey=rule/complete-collection]
  - Компенсация применяется только к обязательному бонусу, а не к добровольному выбору. [imageKey=rule/compensation-scope]
- steps:
  - Получите предмет и при желании экипируйте его отдельным действием. [imageKey=step/equip]

## racer_pack / level 1

- publicContents: Набор гонщика: 1 кубик для гонки. Точный состав и диапазоны броска — в подробностях.
- guaranteed:
  - золотой кубик: бросок 1–6 [imageKey=dice/gold] [qty=1]
- possible:
  - (нет)
- conditions:
  - Каждый кубик даёт случайный результат в своём диапазоне. Конкретный ход заранее не гарантируется. [imageKey=rule/random-roll]
- steps:
  - Подтвердите получение набора кубиков. [imageKey=step/confirm]

## racer_pack / level 2

- publicContents: Набор гонщика: 2 кубика для гонки. Точный состав и диапазоны броска — в подробностях.
- guaranteed:
  - серебряный кубик: бросок 1–4 [imageKey=dice/silver] [qty=1]
  - золотой кубик: бросок 1–6 [imageKey=dice/gold] [qty=1]
- possible:
  - (нет)
- conditions:
  - Каждый кубик даёт случайный результат в своём диапазоне. Конкретный ход заранее не гарантируется. [imageKey=rule/random-roll]
- steps:
  - Подтвердите получение набора кубиков. [imageKey=step/confirm]

## racer_pack / level 3

- publicContents: Набор гонщика: 2 кубика для гонки. Точный состав и диапазоны броска — в подробностях.
- guaranteed:
  - золотой кубик: бросок 1–6 [imageKey=dice/gold] [qty=2]
- possible:
  - (нет)
- conditions:
  - Каждый кубик даёт случайный результат в своём диапазоне. Конкретный ход заранее не гарантируется. [imageKey=rule/random-roll]
- steps:
  - Подтвердите получение набора кубиков. [imageKey=step/confirm]

## racer_pack / level 4

- publicContents: Набор гонщика: 3 кубика для гонки. Точный состав и диапазоны броска — в подробностях.
- guaranteed:
  - серебряный кубик: бросок 1–4 [imageKey=dice/silver] [qty=1]
  - золотой кубик: бросок 1–6 [imageKey=dice/gold] [qty=2]
- possible:
  - (нет)
- conditions:
  - Каждый кубик даёт случайный результат в своём диапазоне. Конкретный ход заранее не гарантируется. [imageKey=rule/random-roll]
- steps:
  - Подтвердите получение набора кубиков. [imageKey=step/confirm]
