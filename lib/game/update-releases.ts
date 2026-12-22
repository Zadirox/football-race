import type { GameUpdate, UpdateSection } from '@/lib/game/update-release-state';

export type GameUpdateRegistryItem = GameUpdate;

const lineOfFieldSections: readonly UpdateSection[] = [
  { id: 'line-intro', eyebrow: 'Линия поля / ART-7.7', title: 'Обновление «Линия поля»', layout: 'vista',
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
  { id: 'line-go', eyebrow: 'Переход к разделам', title: 'Где смотреть', layout: 'end',
    paragraphs: [
      'Аналитика: /analytics. Матчи и архив: /matches. Рейтинги и команда недели: /ratings. Коллекция: /collection.',
      'Демонстрационные сценарии начислений и эффектов доступны только на локальном стенде.',
    ],
    media: [{ src: '/assets/art7/whats-new/a-home.webp', alt: 'Линия поля — переход к разделам' }],
  },
];

const winterSections: readonly UpdateSection[] = [
    { id: 'welcome', eyebrow: '01 / Добро пожаловать', title: 'Вас приветствует Зимняя столица!', layout: 'vista',
      paragraphs: [
        'Может быть, вы уже видели зимнюю карту или заметили несколько приятных сюрпризов, но с этого момента путешествие становится настоящим.',
        'Новогодняя столица уже открыта. Впереди подарки, открытия и зимние истории, которые хочется прожить до самого конца.',
      ],
      media: [{ src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Red_Square_in_cold_winter%2C_Moscow%2C_Russia.jpg', alt: 'Красная площадь и Спасская башня зимним вечером', credit: 'Фото: A.Savin, Wikimedia Commons, CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/', fallback: { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/GUM-flickr04.jpg', alt: 'ГУМ и Красная площадь зимой', credit: 'Фото: Pavel Kazachkov, Wikimedia Commons, CC BY 2.0, https://creativecommons.org/licenses/by/2.0/' } }] },
    { id: 'city', eyebrow: '02 / Город открытий', title: 'Добро пожаловать в Зимнюю Столицу.', layout: 'detail',
      paragraphs: [
        'Команда FootballRace рада приветствовать вас в зимней столице. Надеемся, что и вы тоже этому рады.',
        'Здесь футбольный путь превращается в новогоднее путешествие по красивым, знакомым и неожиданным местам.',
      ],
      media: [
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/The_Bolshoi_Theatre.jpg', alt: 'Большой театр в Москве', credit: 'Фото: Ludvig14, Wikimedia Commons, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/' },
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Moscow_Gorky_Park_main_portal_08-2016_img1.jpg', alt: 'Главный вход в Парк Горького', credit: 'Фото: A.Savin, Wikimedia Commons, FAL, https://artlibre.org/licence/lal/en/' },
      ] },
    { id: 'travel', eyebrow: '03 / Способ передвижения', title: 'Как же нам передвигаться по городу?', layout: 'route',
      paragraphs: [
        'В Зимней Столице даже путь к следующей остановке ощущается как часть приключения.',
        'Взгляните на эту красоту, она поможет вам исследовать столицу в новогоднем путешествии.',
      ],
      media: [
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Blue_Tram_in_Moscow.jpg', alt: 'Синий трамвай в Москве', credit: 'Фото: Vyacheslav Argenberg, Wikimedia Commons, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/' },
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/%D0%9B%D0%B8-2.jpg', alt: 'Исторический трамвай Ли-2', credit: 'Фото: Nikolay Ponomarenko, Wikimedia Commons, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/' },
      ] },
    { id: 'rewards', eyebrow: '04 / Награды за приключение', title: 'Куда же без приятных бонусов? Забирай их скорее!', layout: 'display',
      paragraphs: [
        'За вашими успехами мы, как и Дед Мороз, наблюдали весь год.',
        'Теперь настал момент получить заслуженные награды: откройте их и посмотрите, что приготовила для вас Зимняя столица.',
      ],
      media: [
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Custom_Football_Jersey.jpg', alt: 'Футбольная майка', credit: 'Фото: Signaturejerseys, Wikimedia Commons, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/' },
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Gift_for_You_-_gift-box%2C_blue_4.jpg', alt: 'Подарочная коробка', credit: 'Фото: Igormattos, Wikimedia Commons, public domain, https://creativecommons.org/publicdomain/zero/1.0/' },
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Choco_chip_cookie.png', alt: 'Печенье', credit: 'Фото: Kim3jeong, Wikimedia Commons, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/' },
      ] },
    { id: 'identity', eyebrow: '05 / Персонализация', title: 'Теперь мы знаем, как вы выглядите.', layout: 'locker',
      paragraphs: [
        'Мы наконец-то можем узнать вас поближе. Загляните в раздел персонализации, чтобы выбрать имя и образ, который будет сопровождать вас в путешествии.',
        'Отныне вас будут узнавать не только по результатам, но и по собственному стилю.',
      ],
      media: [{ src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Soccer_shoes.JPG', alt: 'Футбольные бутсы', credit: 'Фото: Kbh3rd, Wikimedia Commons, CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/' }] },
    { id: 'secrets', eyebrow: '06 / Секреты столицы', title: 'А что же внутри?', layout: 'letter',
      paragraphs: [
        'В Зимней столице есть вещи, которые не спешат раскрываться с первого взгляда.',
        'Некоторые секреты стоит открыть самому. Нажмите на конверт и узнайте, какое послание ждёт вас внутри.',
      ],
      media: [{ src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Moscow_GUM_Middle_Line_view_from_2nd_floor.jpg', alt: 'ГУМ внутри', credit: 'Фото: A.Savin, Wikimedia Commons, FAL, https://artlibre.org/licence/lal/en/' }] },
    { id: 'goals', eyebrow: '07 / Тайные операции', title: 'Отличный способ провести праздничные каникулы!', layout: 'score',
      paragraphs: [
        'Перед вами открылось множество целей, но как выбрать, за что взяться в первую очередь? Не переживайте, мы уже всё придумали.',
        'Для этого и нужны достижения. Они подскажут, куда отправиться дальше и какие испытания стоит принять первыми.',
      ],
      media: [
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Moscow_05-2017_img48_Olimpiysky_Arena.jpg', alt: 'Олимпийский комплекс в Москве', credit: 'Фото: A.Savin, Wikimedia Commons, FAL, https://artlibre.org/licence/lal/en/' },
        { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/VEB_Arena.jpg', alt: 'Стадион ВЭБ Арена', credit: 'Фото: Saisondel, Wikimedia Commons, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/' },
      ] },
    { id: 'play', eyebrow: '08 / Приключение', title: 'С наступающим, боец!', layout: 'end',
      paragraphs: [
        'Вот и всё, пора начинать приключение. Вперёд — к новым местам, наградам и историям, которые вы ещё обязательно вспомните.',
        'Команда FootballRace желает вам отличных каникул и незабываемого путешествия. Счастливого пути!',
      ],
      media: [{ src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Christmas_tree_on_Red_Square_Moscow_2022-2023_IMG_4883.jpg', alt: 'Новогодняя ёлка на Красной площади', credit: 'Фото: 4ex4, Wikimedia Commons, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/' }] },
];

export const lineOfFieldUpdate: GameUpdate = {
  id: 'line-of-field-2026-b8',
  title: 'Линия поля',
  label: 'Обновление B8 / демо стенда',
  intro: 'Аналитика, матч-центр, рейтинги, команда недели и визуальные эффекты начислений.',
  publication: 'draft',
  publishedAt: null,
  cover: { src: '/assets/art7/whats-new/a-desktop.webp', alt: 'Линия поля — обновление FootballRace' },
  theme: 'matchday',
  sections: lineOfFieldSections,
};

export const winterCapitalUpdate: GameUpdate = {
  id: 'winter-capital-2026',
  title: 'Зимняя Столица',
  label: 'Праздничное обновление',
  intro: 'Праздничное путешествие FootballRace: новые места, награды, коллекция и настроение большого зимнего события.',
  publication: 'published',
  publishedAt: null, // release row in DB is the source of truth for visibility
  cover: {
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Red_Square_in_cold_winter,_Moscow,_Russia.jpg',
    alt: 'Красная площадь и Спасская башня зимним вечером',
    credit: 'Фото: A.Savin, Wikimedia Commons, CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/',
    fallback: { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/GUM-flickr04.jpg', alt: 'ГУМ и Красная площадь зимой', credit: 'Фото: Pavel Kazachkov, Wikimedia Commons, CC BY 2.0, https://creativecommons.org/licenses/by/2.0/' },
  },
  theme: 'winter',
  sections: winterSections,
};

export const stage03TestUpdate: GameUpdate = {
  id: 'stage03-test-release-2',
  title: 'Тестовый релиз',
  label: 'Служебная проверка',
  intro: 'Служебный релиз для проверки механики «Что нового».',
  publication: 'draft',
  publishedAt: null,
  cover: { src: 'https://commons.wikimedia.org/wiki/Special:FilePath/GUM-flickr04.jpg', alt: 'Служебное изображение для тестового релиза' },
  theme: 'winter',
  sections: [
    { id: 'test', eyebrow: 'Тест', title: 'Служебная запись', layout: 'end',
      paragraphs: ['Эта запись нужна только для проверки показа и журнала обновлений.'],
      media: [{ src: 'https://commons.wikimedia.org/wiki/Special:FilePath/GUM-flickr04.jpg', alt: 'Служебное изображение для тестового релиза' }] },
  ],
};

export const gameUpdates: readonly GameUpdate[] = [
  lineOfFieldUpdate,
  winterCapitalUpdate,
  stage03TestUpdate,
];
