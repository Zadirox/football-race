import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Panel } from '@/components/ui/Panel';
import { getViewer } from '@/lib/auth/session';
import { serverEnv } from '@/lib/env';
import { LoginForm } from './LoginForm';
import styles from './login.module.css';

export const metadata: Metadata = {
  title: 'Вход · Футбольная гонка',
};

export const dynamic = 'force-dynamic';

/**
 * Вход в сезон. Пароли хранит Supabase Auth, сайт их не видит.
 * Друзья входят по нику (служебный email под капотом), админ может по почте.
 */
export default async function LoginPage() {
  const env = serverEnv();
  const configured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
  const viewer = configured ? await getViewer() : null;

  if (viewer) redirect('/');

  return (
    <div className={styles.frame} data-season-login>
      <Panel title="Вход" subtitle="Войди с данными из приглашения." size="narrow" hug>
        <LoginForm configured={configured} />
      </Panel>
    </div>
  );
}
