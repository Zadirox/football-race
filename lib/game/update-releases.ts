import type { GameUpdate, UpdateSection } from '@/lib/game/update-release-state';

export type GameUpdateRegistryItem = GameUpdate;

const art = '/art/winter-journal';
const city = '/art/map/environment/chapter-02/chapter-02-city-night.jpg';
const cityFallback = {src: city, alt: 'Ночная панорама улиц Зимней столицы', credit: 'Панорама из игры'};
const lineOfFieldSections: readonly UpdateSection[] = [  { id: 'line-intro', eyebrow: 'Линия поля / ART-7.7', title: 'Обновление «Линия поля»', layout: 'vista',
    paragraphs: [
      'В FootballRace появилась обновлённая аналитика, новая логика просмотра матчей и рейтингов, а также визуальные эффекты подтверждённых бонусов.',
      'Все новые разделы открываются из привычного интерфейса игры. Этот экран — демонстрационная презентация обновления для локального стенда.',
    ],
    media: [{ src: '/assets/art7/whats-new/a-desktop.webp', alt: 'Баннер обновления Линия поля', fallback: { src: '/assets/art7/whats-new/a-mobile.webp', alt: 'Баннер обновления Линия поля (мобильная версия)', credit: 'ART-7.7' } }],
  },
  { id: 'line-analytics', eyebrow: 'Аналитика и форма', title: 'Форма футболистов и история начислений', layout: 'detail',
    paragraphs: [
      'В аналитике можно смотреть обзор формы, историю выступлений и начислений, а также разбор по карточкам.',
      'Показываются только подтверждённые данные. Если данных ещё нет, экран честно показывает состояние ожидания или предварительный результат.',
    ],
    media: [{ src: '/assets/art7/whats-new/shots/analytics.webp', alt: 'Экран аналитики FootballRace' }],
  },
  { id: 'line-match-center', eyebrow: 'Матч-центр', title: 'Матч-центр и архив матчей', layout: 'detail',
    paragraphs: [
      'Карточка матча показывает счёт, статус, состав и начисления по слотам. Для завершённых матчей доступен архивный просмотр.',
      'Множители ×1 / ×1.5 / ×2 отображаются только по подтверждённому событию начисления.',
    ],
    media: [{ src: '/assets/art7/whats-new/shots/match.webp', alt: 'Экран матч-центра FootballRace' }],
  },
  { id: 'line-ratings', eyebrow: 'Рейтинги и коллекция', title: 'Рейтинги, коллекционер и команда недели', layout: 'display',
    paragraphs: [
      'Рейтинги собраны в одном разделе: дистанция, очки, точность, менеджер и коллекционер. Команда недели показывается отдельным блоком с понятным статусом публикации.',
      'Формула команды недели не утверждается автоматически — экран поддерживает состояния «опубликована», «подготовка результатов», «недостаточно данных» и «архив».',
    ],
    media: [
      { src: '/assets/art7/whats-new/shots/ratings.webp', alt: 'Экран рейтингов FootballRace' },
      { src: '/assets/art7/whats-new/shots/team.webp', alt: 'Экран команды недели FootballRace' },
    ],
  },
  { id: 'line-trailer', eyebrow: 'Трейлер', title: 'Трейлер обновления', layout: 'vista',
    paragraphs: [
      'Видео загружается только при открытии этого раздела (preload=none). Управление громкостью и паузой — стандартными элементами плеера.',
      'Публикация ролика вне локального стенда не выполняется.',
    ],
    media: [{ src: '/assets/art7/trailer/footballrace-art77-trailer-web.mp4', alt: 'Трейлер обновления Линия поля', type: 'video', poster: '/assets/art7/trailer/footballrace-art77-poster.webp', preload: 'none' }],
  },
  { id: 'line-go', eyebrow: 'Старт в разделе', title: 'Куда смотреть', layout: 'end',
    paragraphs: [
      'Аналитика: /analytics. Матчи и Live: /matches. Рейтинги и Команда недели: /ratings. Коллекция: /collection.',
      'Демонстрационный экран награды и эффекты доступны прямо на главном экране.',
    ],
    media: [{ src: '/assets/art7/whats-new/a-home.webp', alt: 'Линия поля — переход к разделам' }],
  },
];

export const lineOfFieldUpdate: GameUpdateRegistryItem = {
  id: 'line-of-field-2026-b8',
  title: 'Линия поля',
  label: 'Обновление B8 / Новая эра',
  intro: 'Аналитика, матч-центр, рейтинги, команда недели и наглядные эффекты начислений.',
  publication: 'published',
  publishedAt: null,
  cover: { src: '/assets/art7/whats-new/a-desktop.webp', alt: 'Линия поля — обновление FootballRace' },
  theme: 'matchday',
  sections: lineOfFieldSections,
};

export const winterCapitalUpdate: GameUpdateRegistryItem = {
  id: 'winter-capital-2026',
  title: 'Зимняя столица',
  label: 'Большое новогоднее обновление FootballRace',
  intro: 'Ночная футбольная столица, сундуки за повышение и Кубыч на зимних дорогах. Листайте журнал, чтобы увидеть, что изменилось в гонке и что стоит оставить сюрпризом.',
  // Registry content only. Publication/visibility is authoritative in DB (game_update_releases).
  publication: 'draft',
  publishedAt: null,
  theme: 'winter',
  soundtrack: '/audio/soundscape/music/winter-tree.ogg',
  cover: { src: art + '/f43-cover.webp', alt: 'Зимний футбольный город под ночным небом', credit: 'Зимний выпуск FootballRace', fallback: {src: art + '/cover.webp', alt: 'Зимний футбольный город под ночным небом', credit: 'Иллюстрация к обновлению'} },
  sections: [
    { id: 'welcome', eyebrow: '01 / Новая карта', title: 'Добро пожаловать в Зимнюю столицу!', layout: 'vista',
      media: [{src: city, alt: 'Ночная панорама улиц Зимней столицы', credit: 'Панорама из игры'}],
      paragraphs: [
        'Проехали первые 80 клеток? Поздравляем с повышением! Теперь ваша гонка продолжится на совершенно новой карте.',
        'Как только первый участник доберётся до Зимней столицы, остальные смогут заглянуть туда через переключатель карт в верхней части экрана.',
        'А вот чтобы продолжить гонку по заснеженным улицам, придётся добраться туда самостоятельно.',
      ] },
    { id: 'city', eyebrow: '02 / Жизнь города', title: 'Пока вы ждёте результаты матчей', layout: 'detail',
      media: [{src: art + '/street.webp', alt: 'Уютный свет и фонари заснеженной улицы', credit: 'Иллюстрация к обновлению', fallback: cityFallback}],
      paragraphs: [
        'По улицам ходят жители, мимо проезжают машины, в окнах горит свет, а на площади вовсю готовятся к празднику.',
        'Мы постарались сделать так, чтобы город оставался живым даже тогда, когда никто не бросает кубики.',
        'При запуске зимнего события вас встретит Кубыч, хранитель зимних дорог. Первые семь игровых дней действует общий зимний пропуск: суточный лимит бросков только в зимней главе. Он обновляется в 09:00 по Москве; накопленные кубики остаются у вас.',
        'На восьмой день лимит снимается. Рядом с кубиками видно, сколько бросков осталось сегодня.',
      ] },
    { id: 'travel', eyebrow: '03 / Игровое поле', title: 'Что там на следующей клетке?', layout: 'route',
      media: [{src: art + '/journey.webp', alt: 'Заснеженная дорога к футбольному стадиону', credit: 'Иллюстрация к обновлению', fallback: cityFallback}],
      paragraphs: [
        'В Зимней столице вас ждут новые игровые события. Где-то получится заработать дополнительные кубики, где-то придётся рискнуть, а где-то удача откровенно посмеётся над вами.',
        'Перед броском советуем посмотреть, что находится впереди. Хотя кого мы обманываем — вы ведь уже нажали на кубик?',
      ] },
    { id: 'rewards', eyebrow: '04 / Награды за повышение', title: 'Вышли в новый дивизион? Выбирайте подарок!', layout: 'display',
      media: [{src:'/assets/packs/professional-pack.png', alt:'Пак повышения дивизиона', model:'/assets/packs/3d/professional.glb', credit:'Модель из игры'}, {src:'/assets/cases/professional-case.png', alt:'Закрытый чемодан профессионального дивизиона', model:'/assets/cases/3d/professional-case.glb', credit:'Иллюстрация к обновлению'}, {src: art + '/rewards.webp', alt: 'Закрытый праздничный спортивный футляр', credit: 'Иллюстрация к обновлению', fallback: cityFallback}],
      paragraphs: [
        'За повышение полагается Сундук триумфа. После открытия выберите одну из шести наград.',
        'Хотите усилить состав? Присмотритесь к Паку повышения или Скаутскому драфту. Нужны кубики? Берите Набор гонщика.',
        'Ещё есть Тактический набор, Набор индивидуальности и Таинственный чемодан. В драфте сначала изучите подсказки, затем подтвердите выбор. Тактические предметы пригодятся в подходящий момент на карте.',
        'Если пока не определились, окно можно закрыть и вернуться к выбору позже.',
      ] },
    { id: 'identity', eyebrow: '05 / Персонализация', title: 'Теперь все узнают, кто их обогнал', layout: 'locker',
      paragraphs: [
        'Мы добавили новые фишки, кубики, трейлы и ауры. Получайте предметы из Набора индивидуальности, примеряйте их и собирайте собственное оформление.',
        'В коллекции и составах футболистов теперь обрамляет зимняя окантовка: от лёгкого инея до золотого праздничного узора. Открытие обычных паков не изменилось.',
        'И да, даже самый дорогой на вид кубик всё ещё может выбросить единицу.',
      ] },
    { id: 'secrets', eyebrow: '06 / Секреты города', title: 'А это здесь зачем?', layout: 'letter',
      paragraphs: [
        'Если во время прогулки по городу вы зададите себе этот вопрос, значит, мы всё сделали правильно.',
        'В Зимней столице спрятаны восемь пасхалок. С каждой связано отдельное испытание.',
        'У каждого испытания свои правила. Подсказки спрятаны в самом городе, а награды заранее не показываем.',
      ] },
    { id: 'goals', eyebrow: '07 / Зимние праздники', title: 'Отдельный повод открыть подарок', layout: 'score',
      media: [{src: art + '/f43-holiday.webp', alt: 'Праздничные витрины и подарки Зимней столицы', credit: 'Зимний выпуск FootballRace', fallback: {src: art + '/street.webp', alt: 'Праздничная зимняя улица', credit: 'Иллюстрация к обновлению'}}],
      paragraphs: [
        'В новогодние праздники доступны сезонные задания и Подарки Санты. Они не относятся к сундукам за повышение: ищите полученные подарки в разделе наград Коллекции.',
        'За испытания открываются достижения. Когда игра подтвердит награду, она появится в коллекции.',
      ] },
    { id: 'play', eyebrow: '08 / Завершение', title: 'С наступающим, друзья!', layout: 'end',
      media: [{src: art + '/street.webp', alt: 'Заснеженная улица с тёплым светом и фонарём', credit: 'Иллюстрация к обновлению', fallback: cityFallback}],
      paragraphs: [
        'Спасибо каждому, кто участвует в нашей футбольной гонке, спорит из-за прогнозов, собирает составы и продолжает верить в победу любимой команды вопреки здравому смыслу.',
        'Желаем вам побольше точных прогнозов, легендарных футболистов в паках и поменьше единиц на кубиках.',
        'Увидимся в Зимней столице!',
        'Команда FootballRace ❤️',
      ] },
  ],
};


// Internal Stage 03 E2E-only release. Must stay draft in owner acceptance contour.
export const stage03TestUpdate: GameUpdateRegistryItem = {
  id: 'stage03-test-release-2',
  title: 'Тестовый релиз',
  label: 'Служебный тестовый релиз Stage 03',
  publication: 'draft',
  publishedAt: null,
  theme: 'winter',
  soundtrack: '/audio/soundscape/music/winter-tree.ogg',
  cover: { src: city, alt: 'Служебная тестовая обложка', credit: 'Тест', fallback: cityFallback },
  sections: [
    { id: 'test', eyebrow: 'Тест', title: 'Служебный раздел', layout: 'end',
      media: [{src: city, alt: 'Служебный раздел', credit: 'Тест'}],
      paragraphs: ['Это служебный релиз для проверки E2E-потока Stage 03. В обычной приёмке владельца он не должен быть опубликован.'] },
  ],
};
export const gameUpdates: readonly GameUpdateRegistryItem[] = [lineOfFieldUpdate, winterCapitalUpdate, stage03TestUpdate];
