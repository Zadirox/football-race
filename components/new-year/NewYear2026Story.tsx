'use client';

import { useMemo, useState } from 'react';

type StoryData = {
  profileId: string;
  year: 2026;
  timezone: 'Europe/Moscow';
  generatedAt: string;
  metrics: {
    predictionsTotal: number | null;
    exactScores: number | null;
    stepsForward: number | null;
    bestPlace: { place: number; gameDate: string } | null;
    packsOpened: number | null;
    cardsCollected: number | null;
    rarestCard: { name: string; rarity: string } | null;
    achievement: { title: string } | null;
  };
  available: Record<string, boolean>;
};

export function NewYear2026Story({ data }: { data: StoryData }) {
  const slides = useMemo(() => {
    const m = data.metrics;
    const hasAny = (m.predictionsTotal ?? 0) > 0 || (m.exactScores ?? 0) > 0 || (m.stepsForward ?? 0) > 0 || (m.packsOpened ?? 0) > 0 || (m.cardsCollected ?? 0) > 0 || !!m.bestPlace || !!m.achievement || !!m.rarestCard;
    const list: Array<{ title: string; body: string; meta?: string }> = [];
    if (!hasAny) {
      list.push({
        title: 'С Новым 2027 годом!',
        body: 'В 2026 году у вас пока нет подтверждённых игровых данных для итогов. Это нормально: история начнётся с первых прогнозов, ходов и паков. Главное — вы уже здесь.',
        meta: 'Итоги пустого профиля · без наград',
      });
      return list;
    }

    list.push({
      title: 'Итоги 2026',
      body: 'Короткая история вашего сезона по подтверждённым данным. Только факты, без наград и без догадок.',
      meta: `Часовой пояс: ${data.timezone}`,
    });

    if (data.available.predictions) {
      list.push({ title: 'Прогнозы', body: `Всего принятых прогнозов в 2026 году: ${m.predictionsTotal ?? 0}.`, meta: 'Источник: принятые прогнозы (МСК, 2026).' });
    }
    if (data.available.exactScores) {
      list.push({ title: 'Точные счета', body: `Точных счётов подтверждено: ${m.exactScores ?? 0}.`, meta: 'Источник: подтверждённые результаты матчей.' });
    }
    if (data.available.stepsForward) {
      list.push({ title: 'Движение по трассе', body: `Фактически пройдено вперёд: ${m.stepsForward ?? 0} клеток.`, meta: 'Источник: подтверждённые изменения позиции.' });
    }
    if (data.available.bestPlace && m.bestPlace) {
      list.push({ title: 'Лучшее место', body: `Лучшее место: ${m.bestPlace.place}.`, meta: `Дата: ${m.bestPlace.gameDate} (МСК).` });
    }
    if (data.available.packsOpened) {
      list.push({ title: 'Паки', body: `Открыто паков: ${m.packsOpened ?? 0}.`, meta: 'Источник: реальные открытия паков.' });
    }
    if (data.available.cardsCollected) {
      list.push({ title: 'Футболисты', body: `Получено карточек: ${m.cardsCollected ?? 0}.`, meta: m.rarestCard ? `Редчайшая найденная карточка: ${m.rarestCard.name} (${m.rarestCard.rarity}).` : 'Редчайшая карточка: нет подтверждённых данных.' });
    }
    if (data.available.achievement && m.achievement) {
      list.push({ title: 'Достижение года', body: m.achievement.title, meta: 'Последнее подтверждённое достижение в 2026 году.' });
    }
    list.push({ title: 'С Новым 2027 годом!', body: 'Спасибо за игру в FootballRace. Продолжайте в своём темпе — новые подарки и история уже ждут.', meta: 'Промежуточные итоги не замораживаются до конца 2026 года.' });
    return list;
  }, [data]);

  const [i, setI] = useState(0);
  const slide = slides[Math.min(i, slides.length - 1)]!;

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ padding: 20, borderRadius: 18, border: '1px solid rgba(255,215,140,0.22)', background: 'linear-gradient(180deg, rgba(24,46,72,.92), rgba(16,30,48,.96))' }}>
        <div style={{ fontSize: 12, opacity: 0.75, color: '#ffd98a' }}>Слайд {i + 1} / {slides.length}</div>
        <h2 style={{ margin: '10px 0 8px' }}>{slide.title}</h2>
        <p style={{ fontSize: 18, lineHeight: 1.65, margin: 0 }}>{slide.body}</p>
        {slide.meta && <p style={{ marginTop: 12, fontSize: 13, opacity: 0.75 }}>{slide.meta}</p>}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn btn--sm" disabled={i === 0} onClick={() => setI((v) => Math.max(0, v - 1))}>Назад</button>
        <button className="btn btn--sm btn--primary" disabled={i >= slides.length - 1} onClick={() => setI((v) => Math.min(slides.length - 1, v + 1))}>Дальше</button>
      </div>
      <p className="card__meta" style={{ marginTop: 10 }}>Показываются только метрики с подтверждённым источником данных. Недоступные метрики скрыты.</p>
    </div>
  );
}
