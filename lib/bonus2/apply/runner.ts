import { randomUUID } from 'node:crypto';
import type { Db } from '../../db';
import { runDailyBonus } from './daily';
import { runFinishedCardBonuses } from './automation';
import { runnerContext } from './release';

// Аренда живёт дольше одного HTTP-вызова. Внешний запрос не удерживает транзакцию.
export async function withRunner(sql:Db, task:()=>Promise<number>) {
  const owner=randomUUID();
  const [lease]=await sql`update public.bonus2_runner set owner=${owner},
    expires_at=clock_timestamp()+interval '4 minutes',last_status='running'
    where singleton and expires_at<=clock_timestamp() returning singleton`;
  if (!lease) return null;
  let status='failed';
  try {
    const count=await runnerContext.run({owner,deadline:Date.now()+65000},task);
    status=count?'pending':'ok';
    return count;
  } finally {
    await sql`update public.bonus2_runner set owner=null,expires_at='-infinity',
      last_status=${status},last_finished=now() where singleton and owner=${owner}`;
  }
}

export function runBonusQueue(sql:Db) {
  return withRunner(sql,async()=>{
    await runDailyBonus('open');
    await runDailyBonus('settle');
    const errors=await runFinishedCardBonuses();
    if (errors.some(e=>e.startsWith('apply:'))) throw new Error('Обработка не завершена');
    return errors.length;
  });
}
