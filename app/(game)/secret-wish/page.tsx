import { Panel, Notice } from '@/components/ui/Panel';
import { hasDatabase } from '@/lib/env';
import { getViewer } from '@/lib/auth/session';
import { SecretWishClient } from './SecretWishClient';

export const dynamic = 'force-dynamic';
export default async function SecretWishPage(){
  // Double opt-in: the server actions independently enforce campaign enabled,
  // fixed roster, authenticated role and authoritative database time.
  if(process.env.ART12_SECRET_WISH_ENABLED!=='true'||!hasDatabase())return <Panel title="Новогоднее чудо 2027"><Notice>Волшебная почта сейчас недоступна.</Notice></Panel>;
  const viewer=await getViewer();
  if(!viewer||viewer.role==='spectator')return <Panel title="Новогоднее чудо 2027"><Notice>Войдите как участник, чтобы открыть свою почту.</Notice></Panel>;
  return <main className="secret-wish-native-route"><SecretWishClient/></main>;
}
