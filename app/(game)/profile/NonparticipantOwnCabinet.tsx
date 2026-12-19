import Link from 'next/link';
import { Panel } from '@/components/ui/Panel';
import { PlayerMedallion, PlayerRole } from '../participants/PlayerDisplay';
import styles from './[id]/cabinet.module.css';

export function NonparticipantOwnCabinet({
  nickname, role, degraded,
}: {
  nickname: string;
  role: 'admin' | 'spectator';
  degraded?: boolean;
}) {
  const admin = role === 'admin';
  return (
    <Panel title="Мой профиль" subtitle={admin ? 'Личный кабинет администратора.' : 'Личный кабинет зрителя.'} size="wide">
      <div className={styles.cabinet}>
        <section className={styles.hero} aria-label="Учётная запись" data-own-nonparticipant={role}>
          <PlayerMedallion player={{ nickname, avatarUrl: null }} large />
          <div className={styles.identity}>
            <div className={styles.nameLine}><h2>{nickname}</h2><PlayerRole role={role} /></div>
            <p className={styles.track}>
              {degraded ? 'Данные сезона временно недоступны.' :
                admin ? 'Этот аккаунт не участвует в сезоне. Управление доступно в админке.' :
                  'Ты смотришь сезон как зритель. Игровая статистика не начисляется.'}
            </p>
            <div className="actions-row">
              <Link href="/" className="btn btn--ghost">На карту</Link>
              <Link href={admin ? '/admin' : '/participants'} className="btn btn--sm">
                {admin ? 'Админка' : 'Все участники'}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </Panel>
  );
}
