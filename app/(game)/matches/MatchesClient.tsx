'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Panel, EmptyState, Notice } from '@/components/ui/Panel';
import stadium from './stadium-board.module.css';
import { formatRuDayMonth, formatRuKickoffMsk } from '@/lib/format';
import { teamDisplay } from '@/lib/data/team-names';
import type { MatchView } from '@/lib/types';

const STATUS_LABEL: Record<MatchView['status'], string> = {
  NS: 'не начался',
  LIVE: 'идёт',
  HT: 'перерыв',
  FT: 'завершён',
  PST: 'перенесён',
  CANC: 'отменён',
  ABD: 'прерван',
};

function kickoffMsk(iso: string): string {
  return formatRuKickoffMsk(iso);
}

function Crest({ name, url }: { name: string; url: string | null }) {
  const [failed,setFailed]=useState(false);
  return url&&!failed ? <img className={stadium.crest} src={url} alt="" loading="lazy" onError={()=>setFailed(true)}/>
   : <span className={stadium.monogram} aria-hidden="true">{name.split(/\s+/).slice(0,2).map(x=>x[0]??'').join('').toUpperCase()||'ФК'}</span>;
}

export function MatchesClient({ matches, gameDate }: { matches: MatchView[]; gameDate?: string }) {
  const router = useRouter();
  const leagues = useMemo(() => {
    const map = new Map<string, { code: string; title: string; count: number }>();
    for (const match of matches) {
      const entry = map.get(match.leagueCode);
      if (entry) entry.count += 1;
      else map.set(match.leagueCode, { code: match.leagueCode, title: match.leagueTitle, count: 1 });
    }
    return [...map.values()];
  }, [matches]);

  const [league, setLeague] = useState<string | null>(null);
  const visible = league ? matches.filter((m) => m.leagueCode === league) : matches;

  useEffect(() => {
    const now = Date.now();
    const shouldPoll = matches.some((m) => {
      if (m.status === 'LIVE' || m.status === 'HT') return true;
      if (m.status === 'FT' || m.status === 'PST' || m.status === 'CANC' || m.status === 'ABD') return false;
      const kickoff = Date.parse(m.kickoffUtc);
      if (Number.isNaN(kickoff)) return false;
      return kickoff <= now + 15 * 60_000 && kickoff >= now - 6 * 60 * 60_000;
    });
    if (!shouldPoll) return;
    const id = setInterval(() => {
      router.refresh();
    }, 30000);
    return () => clearInterval(id);
  }, [matches, router]);

  return <Panel title="Матчи дня"
    subtitle="Расписание допущенных турниров. Начало матчей указано по московскому времени."
    size="wide" winterRoom="matches" actions={<Link href="/predictions" className="btn btn--primary btn--sm">К прогнозам</Link>}>
    <section className={stadium.board} aria-label="Табло матчей">
      <div className={stadium.ribbon}>
        <div className={stadium.filters} role="group" aria-label="Фильтр по турниру">
          <button type="button" aria-pressed={league===null} onClick={()=>setLeague(null)}>Все <b>{matches.length}</b></button>
          {leagues.map(item=><button type="button" key={item.code} aria-pressed={league===item.code} onClick={()=>setLeague(item.code)}>
            {item.title} <b>{item.count}</b>
          </button>)}
        </div>
        {gameDate&&<time dateTime={gameDate} className={stadium.date}>{formatRuDayMonth(gameDate)}</time>}
      </div>
      {visible.length===0
       ? <EmptyState title="Матчей нет" text="Расписание появится здесь, когда будет собран игровой день."/>
       : <ul className={stadium.matches}>{visible.map(match=>{
         const live=match.status==='LIVE'||match.status==='HT';
         const home=teamDisplay(match.homeName),away=teamDisplay(match.awayName);
         const haveResult=match.homeScore!==null&&match.awayScore!==null;
         const done=match.questionCount>0&&match.myAnswered===match.questionCount;
         return <li key={match.id} className={stadium.row} data-live={live}>
          <div className={stadium.league}>{match.leagueTitle}</div>
          <div className={stadium.home}><Crest key={match.homeLogo??home.name} name={home.name} url={match.homeLogo}/><span>{home.name}</span></div>
          <div className={stadium.score}>
           <strong>{haveResult?`${match.homeScore} : ${match.awayScore}`:'— : —'}</strong>
           <span>{match.minute!==null?`${match.minute}′`:<time dateTime={match.kickoffUtc}>{kickoffMsk(match.kickoffUtc)}</time>}</span>
          </div>
          <div className={stadium.away}><Crest key={match.awayLogo??away.name} name={away.name} url={match.awayLogo}/><span>{away.name}</span></div>
          <div className={stadium.status}><b>{STATUS_LABEL[match.status]}</b><span>{match.status==='NS'?'Приём открыт':'Приём закрыт'}</span></div>
          <div className={stadium.answers} aria-label={`Ответов: ${match.myAnswered} из ${match.questionCount}`} data-complete={done}>
           {done&&<span aria-hidden="true">✓ </span>}{match.myAnswered}/{match.questionCount}
          </div>
         </li>
       })}</ul>}
      <div className={stadium.touchline}>
        <Notice tone="info">Ночные матчи после 00:00 МСК относятся к предыдущему игровому дню. Он закрывается в 08:59:59 МСК.</Notice>
      </div>
    </section>
  </Panel>;
}
