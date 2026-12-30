import Image from 'next/image';
import Link from 'next/link';
import styles from './holiday-notice.module.css';

export const HOLIDAY_TASK_LABELS: Record<string, { title: string; hint: string }> = {
  predictions_10: { title: 'Сделать 10 прогнозов', hint: '10 разных принятых прогнозов в окне каникул' },
  exact_2: { title: 'Угадать 2 точных счёта', hint: '2 подтверждённых точных счёта по разным результатам' },
  steps_20: { title: 'Пройти 20 клеток', hint: '20 фактически пройденных вперёд клеток своими ходами' },
  visits_5: { title: 'Зайти в игру 5 дней', hint: '5 разных календарных дат по Москве' },
  packs_3: { title: 'Открыть 3 пака', hint: '3 разных реальных открытия (включая сохранённые)' },
  tactics_2: { title: 'Использовать 2 тактики', hint: '2 успешных расхода тактик (включая автощит)' },
};

export function HolidayNotice({ onClose }: { onClose?: () => void }) {
  return (
    <aside className={`${styles.notice} ${onClose ? styles.floating : ''}`} aria-label="Новогодние каникулы">
      <Image src="/art/reward/chest-shelves/f43/santa.webp" alt="Подарок Санты" width={82} height={82} className={styles.gift} />
      <div>
        <h2>Новогодние каникулы</h2>
        <p>С 1 по 10 января включительно (МСК). Выполни любые 5 из 6 заданий, чтобы получить Подарок Санты.</p>
        {onClose && <details className={styles.requirements}>
          <summary>Шесть заданий</summary>
          <ul>{Object.values(HOLIDAY_TASK_LABELS).map(({ title }) => <li key={title}>{title}</li>)}</ul>
        </details>}
        {onClose && <div className={styles.actions}>
          <Link href="/profile/me?holiday=1#holiday-progress" prefetch={false} className="btn btn--sm" onClick={onClose}>К заданиям</Link>
          <button type="button" className="btn btn--sm" onClick={onClose}>Закрыть</button>
        </div>}
      </div>
    </aside>
  );
}
