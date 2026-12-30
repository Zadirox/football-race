import { notFound } from 'next/navigation';
import { Panel, Notice } from '@/components/ui/Panel';
import { getViewer } from '@/lib/auth/session';
import { hasDatabase } from '@/lib/env';
import { db } from '@/lib/db';
import { secretWishDiagnostics } from '@/lib/repo/secret-wish';
import { WISH_CLOSE_AT, WISH_OPEN_AT } from '@/lib/secret-wish/model';
import { SecretWishDrawForm } from './SecretWishDrawForm';
import Link from 'next/link';
import { getSecretWishAdminAuditAction } from '@/lib/actions/secret-wish-admin-audit';
import SecretWishAuditClient from './SecretWishAuditClient';

export const dynamic='force-dynamic';
export default async function SecretWishAdminPage(){
  if (process.env.ART12_SECRET_WISH_ENABLED!=='true'||!hasDatabase()||(await getViewer())?.role!=='admin') notFound();
  if (process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED==='true') {
    const initial = await getSecretWishAdminAuditAction();
    if (initial.ok && initial.data.rosterLockedAt) {
      return <Panel title="Аудит Волшебной почты" subtitle="Организатор · только чтение" size="wide" actions={<Link href="/admin" className="btn btn--sm">В админку</Link>}>
        <SecretWishAuditClient initial={initial}/>
      </Panel>;
    }
    if (!initial.ok && initial.code!=='NOT_FOUND') {
      return <Panel title="Аудит Волшебной почты" size="wide"><SecretWishAuditClient initial={initial}/></Panel>;
    }
  }
  const sql=db();
  const [diagnostics,profiles,[clock]]=await Promise.all([
    secretWishDiagnostics(sql),
    sql<{id:string;nickname:string}[]>`select id,nickname from public.profiles where role<>'spectator' order by nickname,id`,
    sql<{now:Date}[]>`select clock_timestamp() as now`,
  ]);
  const now=clock!.now.getTime();
  const late=now>=WISH_OPEN_AT;
  const available=!diagnostics.rosterLockedAt && diagnostics.participants===0 && diagnostics.letters===0 &&
    diagnostics.pending===0 && diagnostics.delivered===0 && now<WISH_CLOSE_AT &&
    (!late||process.env.ART12_SECRET_WISH_LATE_DRAW_ENABLED==='true');
  return <Panel title="Тайное желание · жеребьёвка">
    <p>Участники: {diagnostics.participants}. Письма: {diagnostics.letters}. Планы: {diagnostics.pending+diagnostics.delivered}. Выдано подарков: {diagnostics.delivered}.</p>
    {diagnostics.rosterLockedAt&&<p>Список зафиксирован {new Date(diagnostics.rosterLockedAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК.</p>}
    {available?<SecretWishDrawForm profiles={profiles} late={late}/>:<Notice>Жеребьёвка сейчас недоступна.</Notice>}
  </Panel>;
}
