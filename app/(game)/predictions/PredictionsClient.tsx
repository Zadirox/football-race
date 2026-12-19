'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import booth from './broadcast-booth.module.css';
import { useRouter } from 'next/navigation';
import { Panel, EmptyState, Notice } from '@/components/ui/Panel';
import { canAnswer, dayState, type MatchdayView } from '@/lib/game/day-state';
import { distributionPercent, distributionTotal } from '@/lib/game/distribution';
import { dayResultDieLabel, formatDayAccuracy } from '@/lib/game/day-results';
import { formatRuDayMonth, formatRuDayMonthYear, formatRuKickoffMsk } from '@/lib/format';
import { loadMatchdayPredictionsAction, submitAnswerAction } from '@/lib/actions/game';
import { teamDisplay } from '@/lib/data/team-names';
import { answerFor, type QuestionRule } from '@/lib/data/questions';
import type { MatchView, QuestionView, SeasonSnapshot } from '@/lib/types';

const STATUS_LABEL: Record<MatchView['status'], string> = {
  NS: 'не начался',
  LIVE: 'идёт',
  HT: 'перерыв',
  FT: 'завершён',
  PST: 'перенесён',
  CANC: 'отменён',
  ABD: 'прерван',
};

function BroadcastCrest({name,url}:{name:string;url:string|null}){
  const [failed,setFailed]=useState(false);
  return url&&!failed?<img className={booth.crest} src={url} alt="" loading="lazy" onError={()=>setFailed(true)}/>
   :<span aria-hidden="true" className={booth.monogram}>{name.split(/\s+/).slice(0,2).map(x=>x[0]??'').join('').toUpperCase()||'ФК'}</span>;
}
function kickoffMsk(iso: string): string {
  return formatRuKickoffMsk(iso);
}

export function PredictionsClient({ snapshot }: { snapshot: SeasonSnapshot }) {
  const router = useRouter();
  const nowMs = Date.parse(snapshot.serverNow);

  const pastRequest=useRef(0);
  const [view, setView] = useState<'current' | string>('current');
  const [pastLoading, setPastLoading] = useState(false);
  const [pastError, setPastError] = useState<string | null>(null);
  const [pastData, setPastData] = useState<{
    id: string;
    matchday: MatchdayView;
    matches: MatchView[];
    questions: QuestionView[];
  } | null>(null);

  const viewingPast = view !== 'current';
  const shownPast=pastData?.id===view?pastData:null;
  const activeMatchday = viewingPast ? shownPast?.matchday ?? null : snapshot.matchday;
  const matches = viewingPast ? (shownPast?.matches ?? []) : snapshot.matches;
  const questions = viewingPast ? (shownPast?.questions ?? []) : snapshot.questions;
  const demo = snapshot.demo;
  const phase = viewingPast ? 'closed' : dayState(snapshot.matchday, nowMs);
  const dayClosed = phase === 'closed' || viewingPast;
  /** Отвечать может только участник сезона и только в текущем дне. */
  const canPlay = !viewingPast && snapshot.me?.isPlayer === true;
  const lastClosed = !viewingPast && snapshot.me?.isPlayer ? snapshot.myLastClosedDayResult : null;

  const [choices, setChoices] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const question of snapshot.questions) {
      if (question.myChoice) initial[question.id] = question.myChoice;
    }
    return initial;
  });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [league, setLeague] = useState<string | null>(null);
  const [openMatches, setOpenMatches] = useState<Record<string, boolean>>({});

  // При обновлении текущего дня (polling/router.refresh) подхватываем новые выборы/данные.
  useEffect(() => {
    if (viewingPast) return;
    setChoices((state) => {
      const next = { ...state };
      for (const question of snapshot.questions) {
        if (question.myChoice) next[question.id] = question.myChoice;
      }
      return next;
    });
  }, [snapshot.questions, viewingPast]);

  const shouldPollLive = !viewingPast && snapshot.matches.some((m) => {
    if (m.status === 'LIVE' || m.status === 'HT') return true;
    if (m.status === 'FT' || m.status === 'PST' || m.status === 'CANC' || m.status === 'ABD') return false;
    const kickoff = Date.parse(m.kickoffUtc);
    if (Number.isNaN(kickoff)) return false;
    const now = Date.now();
    return kickoff <= now + 15 * 60_000 && kickoff >= now - 6 * 60 * 60_000;
  });

  useEffect(() => {
    if (!shouldPollLive || demo) return;
    const id = setInterval(() => {
      router.refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [shouldPollLive, demo, router]);

  useEffect(() => {
    setLeague(null);
    setOpenMatches({});
  }, [view, pastData?.id, snapshot.matchday?.id]);

  const pastOptions = useMemo(() => {
    const opts = snapshot.closedMatchdays.filter((d) => d.id !== snapshot.matchday?.id);
    // если текущий день закрыт, всё равно дадим выбрать его явно как архив из списка
    if (snapshot.matchday?.status === 'closed' && !opts.find((d) => d.id === snapshot.matchday?.id)) {
      const cur = snapshot.matchday;
      opts.unshift({ id: cur.id, gameDate: cur.gameDate, status: cur.status, qTotal: cur.qTotal, closesAt: cur.closesAt });
    }
    return opts;
  }, [snapshot.closedMatchdays, snapshot.matchday]);

  const openPastDay = async (id: string) => {
    const request=++pastRequest.current;
    setPastLoading(false);setPastError(null);
    if (id === 'current') {
      setView('current');
      setPastError(null);
      return;
    }
    setView(id);
    if (pastData?.id === id) return;
    setPastLoading(true);
    setPastError(null);
    try {
      const res = await loadMatchdayPredictionsAction(id);
      if(request!==pastRequest.current)return;
      if (!res.ok) {
        setPastError(res.message);
        setPastData(null);
      } else {
        setPastData({ id, matchday: res.data.matchday, matches: res.data.matches, questions: res.data.questions });
      }
    } catch {
      if(request!==pastRequest.current)return;
      setPastError('Не удалось загрузить данные дня.');
      setPastData(null);
    } finally {
      if(request===pastRequest.current)setPastLoading(false);
    }
  };

  const leagues = useMemo(() => {
    const map = new Map<string, string>();
    for (const match of matches) map.set(match.leagueCode, match.leagueTitle);
    return [...map.entries()];
  }, [matches]);

  const visibleMatches = league ? matches.filter((m) => m.leagueCode === league) : matches;

  // Стартуем с одного доступного матча; ручное раскрытие/сворачивание сохраняется.
  const defaultMatchId=visibleMatches.find(m=>questions.some(q=>q.matchId===m.id))?.id??visibleMatches[0]?.id;
  const regular = questions.filter((q) => !q.isBonus);
  const answered = viewingPast
    ? regular.filter((q) => q.myChoice).length
    : regular.filter((q) => choices[q.id]).length;
  const hasDayResult = viewingPast || (dayClosed && regular.some((q) => q.status === 'resolved'));
  const correctCount = regular.filter((q) => q.status === 'resolved' && q.myChoice && q.myChoice === q.correctOption).length;
  const participation = regular.length ? answered / regular.length : 0;

  const pick = (questionId: string, key: string) => {
    if (!canPlay) return;
    const prev = choices[questionId];
    setChoices((state) => ({ ...state, [questionId]: key }));
    setSaveError(null);

    // В демо без базы ответ остаётся только в этой сессии браузера.
    if (demo) return;

    setSavingId(questionId);
    startTransition(async () => {
      const result = await submitAnswerAction({ questionId, choice: key });
      setSavingId(null);
      if (!result.ok) {
        // Если сохранить не удалось (например вопрос уже закрыт), возвращаем прежний выбор.
        setChoices((state) => {
          const next = { ...state };
          if (prev) next[questionId] = prev;
          else delete next[questionId];
          return next;
        });
        setSaveError(result.message || 'Не удалось сохранить ответ. Попробуй ещё раз.');
      }
    });
  };

  const effectiveChoices = viewingPast
    ? Object.fromEntries(questions.flatMap((q) => (q.myChoice ? [[q.id, q.myChoice] as const] : [])))
    : choices;

  const answersChip = viewingPast ? (
    <span className="chip chip--muted">архив дня</span>
  ) : !snapshot.me?.isPlayer ? (
    <span className="chip chip--muted">только просмотр</span>
  ) : dayClosed ? (
    <span className="chip chip--trap">приём закрыт</span>
  ) : savingId ? (
    <span className="chip chip--info">сохраняем…</span>
  ) : phase === 'upcoming' ? (
    <span className="chip chip--info">до старта матчей</span>
  ) : (
    <span className="chip chip--positive">
      отвечено {answered} из {regular.length}
    </span>
  );

  const currentLabel = snapshot.matchday
    ? `Текущий день (${formatRuDayMonth(snapshot.matchday.gameDate)})`
    : 'Текущий день';
  const selectedPast = viewingPast
    ? pastOptions.find((d) => d.id === view) ?? snapshot.closedMatchdays.find((d) => d.id === view)
    : null;

  const toggleMatch = (id: string) => {
    setOpenMatches((prev) => ({ ...prev, [id]: !(prev[id]??id===defaultMatchId) }));
  };

  return (
    <Panel
      title="Прогнозы"
      subtitle={viewingPast
        ? 'Архив: матчи, проценты ответов и твои результаты за выбранный игровой день.'
        : 'Отвечай на вопросы по матчам дня. Ответы проверяются автоматически по итогам игр. Кубик за день получат все: даже без угаданных ответов — деревянный, а за точные прогнозы — лучше.'}
      size="wide" winterRoom="predictions"
      actions={answersChip}
    >
      {(pastOptions.length > 0 || viewingPast) && (
        <div className={`predictions-daybar ${booth.daybar}`}>
          <button
            type="button"
            className="filter"
            data-active={!viewingPast}
            onClick={() => void openPastDay('current')}
          >
            {currentLabel}
          </button>
          <label className="predictions-daybar__select">
            <span className="card__meta">Прошлый день:</span>
            <select
              className="predictions-select"
              value={viewingPast ? view : ''}
              onChange={(e) => { const id = e.target.value; if (id) void openPastDay(id); }}
              disabled={pastLoading}
              aria-label="Выбор прошедшего дня"
            >
              <option value="">{viewingPast ? (selectedPast ? formatRuDayMonthYear(selectedPast.gameDate) : 'выбран') : 'выбрать…'}</option>
              {pastOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {formatRuDayMonthYear(d.gameDate)}{d.qTotal != null ? ` · ${d.qTotal} вопр.` : ''}
                </option>
              ))}
            </select>
          </label>
          {pastLoading && <span className="chip chip--info">загружаем…</span>}
        </div>
      )}

      {viewingPast && pastError && (
        <div style={{ marginBottom: 16 }}>
          <Notice>{pastError}</Notice>
        </div>
      )}

      {viewingPast && !pastError && shownPast && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info">
            Просмотр прошедшего дня ({formatRuDayMonthYear(shownPast.matchday.gameDate)}): приём ответов закрыт. Показаны проценты ответов и итог (верно/мимо) по твоим прогнозам.
            {regular.length > 0 ? ` Угадано ${correctCount} из ${regular.length} (${formatDayAccuracy(correctCount, regular.length)}).` : ''}
          </Notice>
        </div>
      )}

      {!viewingPast && !snapshot.me?.isPlayer && (
        <div style={{ marginBottom: 16 }}>
          <Notice>
            {snapshot.me
              ? 'Зрительский режим: вопросы видны, но ответы принимает только участник сезона.'
              : 'Ты не вошёл в сезон: вопросы видны всем, ответы — только участникам. Вход — кнопкой «Войти» в шапке.'}
          </Notice>
        </div>
      )}

      {!viewingPast && saveError && (
        <div style={{ marginBottom: 16 }}>
          <Notice>{saveError}</Notice>
        </div>
      )}

      {!viewingPast && dayClosed && snapshot.matchday?.status === 'closed' && (
        <div style={{ marginBottom: 16 }}>
          <Notice>
            Приём ответов закрыт: игровой день завершён. Ответы зафиксированы и уходят на подсчёт — менять их уже нельзя.
          </Notice>
        </div>
      )}

      {!viewingPast && lastClosed && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info">
            Итоги прошедшего дня ({formatRuDayMonth(lastClosed.gameDate)}): угадано {lastClosed.correct} из {lastClosed.total} ({formatDayAccuracy(lastClosed.correct, lastClosed.total)}), кубик за день — {dayResultDieLabel(lastClosed.dieTier) ?? 'не выдан'}{lastClosed.bonusHit ? ', бонус за точный счёт получен.' : '.'}
            {pastOptions.length > 0 ? ' Ниже можно открыть прошлый день и посмотреть проценты и свои ответы.' : ''}
          </Notice>
        </div>
      )}

      {!viewingPast && !dayClosed && phase === 'upcoming' && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info">
            Игровой день ещё не открыт: ответы принимаются до старта каждого матча — вопрос закрывается в момент начала игры.
          </Notice>
        </div>
      )}

      {demo && !viewingPast && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info">
            Демо-режим: ответы сохраняются на время сессии в браузере. После подключения базы они уйдут на сервер и закроются со стартом матча.
          </Notice>
        </div>
      )}

      {shouldPollLive && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info">Идут матчи: счёт и статистика обновляются автоматически (примерно каждые 30 секунд при живых матчах) по мере поступления данных. В вопросах показывается текущее состояние условий (например, «сейчас: Да»), когда его можно определить по данным матча.</Notice>
        </div>
      )}

      {viewingPast && pastLoading ? (
        <EmptyState title="Загрузка…" text="Подтягиваем матчи, статистику и проценты ответов за выбранный день." />
      ) : viewingPast && (!shownPast || pastError) ? (
        !pastError ? <EmptyState title="Выберите день" text="Выберите прошлый игровой день, чтобы посмотреть статистику и результаты." /> : null
      ) : (
        <>
          <div className={booth.desk} aria-label="Сводка эфира">
            <section><span>Игровой день</span><strong>{activeMatchday?.gameDate?formatRuDayMonth(activeMatchday.gameDate):'Дата не назначена'}</strong>
             <small>{dayClosed?'Приём закрыт':!canPlay?'Только просмотр':'До старта каждого матча'}</small></section>
            <section><span>{hasDayResult?'Твой результат':'Твой прогресс'}</span>
             <strong>{hasDayResult?`${correctCount} из ${regular.length}`:`${answered} из ${regular.length}`}</strong>
             <small>{regular.length?(hasDayResult?`Верно · ${formatDayAccuracy(correctCount,regular.length)}`:`Отвечено · ${Math.round(participation*100)}%`):'Основные вопросы'}</small></section>
            <section><span>{viewingPast?'Ответы':'Кубик за день'}</span>
             <strong>{viewingPast?answered:!canPlay?'Недоступен':dayClosed?'День завершён':'Деревянный или лучше'}</strong>
             <small>{questions.filter(q=>q.isBonus).length} бонусных вопросов</small></section>
          </div>

          <div className={`filters ${booth.filters}`} role="group" aria-label="Фильтр по турниру">
            <button type="button" className="filter" aria-pressed={league === null} data-active={league === null} onClick={() => setLeague(null)}>
              Все матчи
            </button>
            {leagues.map(([code, title]) => (
              <button
                key={code}
                type="button"
                className="filter"
                aria-pressed={league === code}
                data-active={league === code}
                onClick={() => setLeague(code)}
              >
                {title}
              </button>
            ))}
          </div>

          {visibleMatches.length === 0 ? (
            <EmptyState title="Вопросов нет" text={viewingPast ? 'В этом дне нет матчей для отображения.' : 'Как только день будет собран, здесь появятся матчи и вопросы к ним.'} />
          ) : (
            <div className="predictions-matches">
              {visibleMatches.map((match) => {
                const mq = questions.filter((q) => q.matchId === match.id);
                const regularQ = mq.filter((q) => !q.isBonus);
                const answeredCount = regularQ.filter((q) => effectiveChoices[q.id]).length;
                const complete = regularQ.length > 0 && answeredCount === regularQ.length;
                const isOpen = openMatches[match.id] ?? (match.id===defaultMatchId);
                return (
                  <MatchQuestions
                    key={match.id}
                    match={match}
                    questions={mq}
                    choices={effectiveChoices}
                    onPick={pick}
                    matchday={activeMatchday}
                    nowMs={nowMs}
                    canPlay={canPlay}
                    open={isOpen}
                    complete={complete}
                    answered={answeredCount}
                    onToggle={() => toggleMatch(match.id)}
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

function MatchQuestions({
  match,
  questions,
  choices,
  onPick,
  matchday,
  nowMs,
  canPlay,
  open = true,
  complete = false,
  answered: answeredProp,
  onToggle,
}: {
  match: MatchView;
  questions: QuestionView[];
  choices: Record<string, string>;
  onPick: (questionId: string, key: string) => void;
  matchday: MatchdayView | null;
  nowMs: number;
  canPlay: boolean;
  open?: boolean;
  complete?: boolean;
  answered?: number;
  onToggle?: () => void;
}) {
  const regular = questions.filter((q) => !q.isBonus);
  const answered = answeredProp ?? regular.filter((q) => choices[q.id]).length;
  const allLocked = questions.length > 0 && questions.every((q) => !canAnswer(q, matchday, nowMs));
  const hasScore = match.homeScore !== null && match.awayScore !== null;

  const home = teamDisplay(match.homeName);
  const away = teamDisplay(match.awayName);

  const localizeText = (text: string): string =>
    text
      .replaceAll(match.homeName, home.name)
      .replaceAll(match.awayName, away.name);

  const stats = match.stats;
  const statParts: string[] = [];
  if (stats.cornersHome != null && stats.cornersAway != null) {
    statParts.push(`угловые ${stats.cornersHome}:${stats.cornersAway} (${stats.cornersHome + stats.cornersAway})`);
  }
  const ycKnown = stats.yellowCardsHome != null && stats.yellowCardsAway != null;
  const rcKnown = stats.redCardsHome != null && stats.redCardsAway != null;
  if (ycKnown || rcKnown) {
    const yc = ycKnown ? `${stats.yellowCardsHome}:${stats.yellowCardsAway}` : '—';
    const rc = rcKnown ? `${stats.redCardsHome}:${stats.redCardsAway}` : '—';
    statParts.push(`ЖК ${yc}${rcKnown ? `, КК ${rc}` : ''}`);
  }
  if (stats.shotsOnTargetHome != null && stats.shotsOnTargetAway != null) {
    statParts.push(`УВ ${stats.shotsOnTargetHome}:${stats.shotsOnTargetAway} (${stats.shotsOnTargetHome + stats.shotsOnTargetAway})`);
  }
  if (stats.possessionHome != null && stats.possessionAway != null) {
    statParts.push(`владение ${stats.possessionHome}%:${stats.possessionAway}%`);
  }
  const showStats = statParts.length > 0 && (match.status === 'LIVE' || match.status === 'HT' || match.status === 'FT');

  return (
    <section
      className={`predictions-match${complete ? ' predictions-match--complete' : ''}${open ? ' predictions-match--open' : ''} ${booth.program}`}
      data-complete={complete ? 'true' : undefined}
    >
      <div className="predictions-match__head">
        <button
          type="button"
          className="predictions-match__toggle"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={open?`match-${match.id}-questions`:undefined}
        >
          <span className="predictions-match__chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
          <div className={booth.programTitle}>
            <span className={booth.home}><BroadcastCrest key={match.homeLogo??home.name} name={home.name} url={match.homeLogo}/><b>{home.name}</b></span>
            <span className={booth.score}><small>{STATUS_LABEL[match.status]}</small><strong>{hasScore?`${match.homeScore} : ${match.awayScore}`:'— : —'}</strong>
              <small>{match.minute!==null?`${match.minute}′`:kickoffMsk(match.kickoffUtc)}</small></span>
            <span className={booth.away}><BroadcastCrest key={match.awayLogo??away.name} name={away.name} url={match.awayLogo}/><b>{away.name}</b></span>
            <span className={booth.bulletin}>{match.leagueTitle} · {allLocked?'Приём закрыт':`Начало ${kickoffMsk(match.kickoffUtc)}`}
             {showStats&&<span className={booth.gameStats}>{statParts.join(' · ')}</span>}</span>
          </div>
          <div className="predictions-match__progress" aria-label={`Отвечено ${answered} из ${regular.length}`}>
            {complete ? (
              <span className="chip chip--positive predictions-match__complete-badge">✓ все ответы</span>
            ) : (
              <span className="chip chip--muted">{answered}/{regular.length}</span>
            )}
          </div>
        </button>
      </div>

      {open && (
      <div id={`match-${match.id}-questions`} className={booth.questions} data-bonus-present={questions.some(q=>q.kind==='exact_score')}>
       {(['primary','bonus'] as const).map(track=>{
        const trackQuestions=questions.filter(q=>track==='bonus'?q.kind==='exact_score':q.kind!=='exact_score');
        return trackQuestions.length>0?<div key={track} className={booth.questionTrack} data-track={track}>
        {trackQuestions.map((question) => {
          const selected = choices[question.id];
          const closed = !canAnswer(question, matchday, nowMs);
          const open = !closed && canPlay;
          const resolved = question.status === 'resolved' && question.correctOption !== null;
          const hit = resolved && selected !== undefined && selected === question.correctOption;
          const miss = resolved && selected !== undefined && selected !== question.correctOption;

          const liveNow =
            !resolved && question.rule
              ? answerFor(
                  question.rule as QuestionRule,
                  {
                    home: match.homeScore,
                    away: match.awayScore,
                    htHome: match.stats.htHomeScore,
                    htAway: match.stats.htAwayScore,
                  },
                  {
                    cornersHome: match.stats.cornersHome,
                    cornersAway: match.stats.cornersAway,
                    yellowCardsHome: match.stats.yellowCardsHome,
                    yellowCardsAway: match.stats.yellowCardsAway,
                    redCardsHome: match.stats.redCardsHome,
                    redCardsAway: match.stats.redCardsAway,
                    possessionHome: match.stats.possessionHome,
                    possessionAway: match.stats.possessionAway,
                    shotsOnTargetHome: match.stats.shotsOnTargetHome,
                    shotsOnTargetAway: match.stats.shotsOnTargetAway,
                  },
                )
              : null;
          const liveNowOption = liveNow != null ? question.options.find((o) => o.key === liveNow) : null;
          const liveNowLabel =
            liveNow == null
              ? null
              : liveNowOption
                ? localizeText(
                    liveNow === 'home' ? home.name : liveNow === 'away' ? away.name : liveNowOption.label,
                  )
                : liveNow === 'yes'
                  ? 'Да'
                  : liveNow === 'no'
                    ? 'Нет'
                    : String(liveNow);

          const distTotal = distributionTotal(question.distribution);
          const options = question.options.map((option) => {
            let label = localizeText(option.label);
            if (option.key === 'home') label = home.name;
            if (option.key === 'away') label = away.name;
            const pct = distTotal > 0 ? distributionPercent(question.distribution, option.key) : null;
            return (
              <button
                key={option.key}
                type="button"
                className="option"
                aria-pressed={selected === option.key}
                data-selected={selected === option.key}
                data-correct={resolved && question.correctOption === option.key ? 'true' : undefined}
                data-wrong={miss && selected === option.key ? 'true' : undefined}
                data-live-now={!resolved && liveNow === option.key ? 'true' : undefined}
                disabled={!open}
                onClick={() => {
                  if (open) onPick(question.id, option.key);
                }}
              >
                <span>{label}</span>
                {pct !== null && <span className="option__dist"> · {pct}%</span>}
              </button>
            );
          });

          return (
            <div key={question.id} className={`question question--compact ${booth.question}`} data-score={question.kind==='exact_score'} data-bonus={question.isBonus}>
              <div className="question__prompt">
                <span className={booth.prompt}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>
                  {localizeText(question.prompt)}</span>
                <span className="question__tags">
                  {question.isBonus && <span className="chip chip--gold">бонус</span>}
                  {hit && <span className="chip chip--positive">верно</span>}
                  {miss && <span className="chip chip--negative">мимо</span>}
                  {closed && !resolved && <span className="chip chip--muted">закрыт</span>}
                  {liveNowLabel && !resolved && (match.status === 'LIVE' || match.status === 'HT' || match.status === 'FT') && (
                    <span className="chip chip--info" title="Текущее состояние по последним данным матча">
                      сейчас: {liveNowLabel}
                    </span>
                  )}
                </span>
              </div>

              {question.kind === 'exact_score' ? (
                <div className="exact-grid">{options}</div>
              ) : (
                <div className="question__options">{options}</div>
              )}
            </div>
          );
        })}
       </div>:null;})}
      </div>
      )}
    </section>
  );
}
