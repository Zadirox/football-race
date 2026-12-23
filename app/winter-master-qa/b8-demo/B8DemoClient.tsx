'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { EliteEnergyOverlay, type EliteEnergyEvent } from '@/components/effects/EliteEnergyOverlay';
import { BonusCinematic } from '@/components/effects/BonusCinematic';
import { UpdatePresentation } from '@/components/game-updates/UpdatePresentation';
import { gameUpdates } from '@/lib/game/update-releases';

export function B8DemoClient() {
  const [events, setEvents] = useState<EliteEnergyEvent[]>([]);
  const [policyMode, setPolicyMode] = useState(false);
  const [cinematicOpen, setCinematicOpen] = useState(false);
  const [showUpdate, setShowUpdate] = useState(false);
  const line = useMemo(() => gameUpdates.find((u) => u.id === 'line-of-field-2026-b8') ?? gameUpdates[0], []);

  function push(level: 'x1' | 'x1_5' | 'x2') {
    const key = `demo:${level}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    setEvents((prev) => [...prev, { key, level, label: 'демо', awardedAt: new Date().toISOString() }]);
  }

  const card: React.CSSProperties = { padding: 16, borderRadius: 14, border: '1px solid rgba(255,255,255,.14)', background: 'rgba(255,255,255,.04)' };
  const btn: React.CSSProperties = { padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,.2)', background: 'rgba(255,255,255,.08)', color: '#fff', cursor: 'pointer', fontWeight: 700 };

  return (
    <main style={{ minHeight: '100vh', padding: '24px 16px 60px', color: '#f5f7ff', background: 'linear-gradient(180deg,#0b1020,#141a2f)' }}>
      <EliteEnergyOverlay key={String(policyMode)} events={events} demoMode={!policyMode} demoControls={false} />
      <BonusCinematic open={cinematicOpen} onClose={() => setCinematicOpen(false)} />
      {showUpdate && line && <UpdatePresentation update={line} onClose={() => setShowUpdate(false)} />}

      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'grid', gap: 16 }}>
        <div>
          <p style={{ opacity: .75, margin: 0 }}>B8.1 / локальный стенд (не production)</p>
          <h1 style={{ margin: '6px 0 8px', fontSize: 34 }}>Демо-панель FootballRace — «Линия поля»</h1>
          <p style={{ margin: 0, opacity: .85, maxWidth: 860 }}>
            Безопасные демонстрационные сценарии. Никаких production-операций, внешних API и реальных начислений. Данные/эффекты — контролируемые.
          </p>
        </div>

        <section style={card}>
          <h2 style={{ marginTop: 0 }}>ELITE ENERGY (P0)</h2>
          <p style={{ opacity: .85 }}>Подтверждённое событие начисления (демо-триггер). Проверка: ×1/×1,5/×2, одно раскрытие старшего уровня в пачке, дедупликация, отсутствие повтора истории после F5, статический режим Reduced Motion.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button style={btn} onClick={() => push('x1')}>Запустить ×1</button>
            <button style={btn} onClick={() => push('x1_5')}>Запустить ×1.5</button>
            <button style={btn} onClick={() => push('x2')}>Запустить ×2</button>
            <button style={btn} onClick={() => { push('x1'); push('x1_5'); push('x2'); }}>Пачка ×1 / ×1,5 / ×2</button>
            <button type="button" style={btn} aria-pressed={policyMode} onClick={() => setPolicyMode((value) => !value)}>Режим контракта: {policyMode ? 'вкл.' : 'выкл.'}</button>
            <button type="button" style={btn} onClick={() => setEvents((prev) => prev.length ? [...prev, prev[prev.length - 1]!] : prev)}>Повтор последнего ID</button>
            <button type="button" style={btn} onClick={() => setEvents((prev) => [...prev, { key: 'qa-art9-cross-tab', level: 'x2', label: 'Тест двух вкладок', awardedAt: new Date().toISOString() }])}>Единый ID ×2 (две вкладки)</button>

          </div>
        </section>

        <section style={card}>
          <h2 style={{ marginTop: 0 }}>Кинематографическая сцена ART-5.1 (P0)</h2>
          <p style={{ opacity: .85 }}>Локальный демо-запуск. Закрывается по окончании клипа, Esc или кнопке. Утверждённое видео без добавления неутверждённого звука.</p>
          <button style={btn} onClick={() => setCinematicOpen(true)}>Открыть кинематографическую сцену</button>
        </section>

        <section style={card}>
          <h2 style={{ marginTop: 0 }}>Что нового / баннер «Линия поля» / трейлер (P1)</h2>
          <p style={{ opacity: .85 }}>Интерактивная презентация из существующей системы обновлений. Видео — preload=none, постер, открывается только в этом разделе.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button style={btn} onClick={() => setShowUpdate(true)}>Открыть презентацию «Линия поля» (с трейлером)</button>
            <Link style={{ ...btn, textDecoration: 'none', display: 'inline-block' }} href="/winter-master-qa/updates">QA обновлений (существующий контур)</Link>
          </div>
        </section>

        <section style={card}>
          <h2 style={{ marginTop: 0 }}>Интерфейсы ART-7.5 (P0) — реальные страницы</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link style={{ ...btn, textDecoration: 'none' }} href="/analytics">Аналитика / форма / история / скаутинг / команда недели</Link>
            <Link style={{ ...btn, textDecoration: 'none' }} href="/matches">Матч-центр / архив матчей</Link>
            <Link style={{ ...btn, textDecoration: 'none' }} href="/ratings">Рейтинги (дистанция/очки/точность/менеджер/коллекционер)</Link>
            <Link style={{ ...btn, textDecoration: 'none' }} href="/collection">Коллекционер / коллекция</Link>
            <Link style={{ ...btn, textDecoration: 'none' }} href="/achievements">Достижения (в т.ч. Коллекционер 4 тира + Куранты)</Link>
          </div>
          <p style={{ opacity: .75, marginBottom: 0, marginTop: 12, fontSize: 13 }}>
            Команда недели: инфраструктура read-only, формула не утверждена, автопубликация выключена. Контролируемый демонстрационный состав — в fixture.
          </p>
        </section>

        <section style={card}>
          <h2 style={{ marginTop: 0 }}>Проверка компенсаций / истории (P0)</h2>
          <p style={{ opacity: .85, marginBottom: 0 }}>
            Откройте «Аналитика» → раздел истории начислений/компенсаций и «Рейтинги» → блок предварительного компенсационного множителя. Данные берутся из реального серверного чтения (read-only) по изолированной БД стенда.
          </p>
        </section>
      </div>
    </main>
  );
}
