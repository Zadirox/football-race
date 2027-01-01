import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import postgres from 'postgres';
import { activatePaidSquadDay } from '@/lib/squad-expansion/cutover';

const [mode, envPath, date, expected] = process.argv.slice(2);
if (!['--dry-run','--apply'].includes(mode??'') || !envPath || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)
  || !expected || !/^\d{1,2}$/.test(expected) || Number(expected)<1) {
  throw new Error('Требуются режим, файл окружения, дата и утверждённое число матчей');
}
const url = new URL(parseEnv(readFileSync(envPath,'utf8')).PROD_DATABASE_URL!);
if (!url.hostname.endsWith('.pooler.supabase.com') || url.username!=='postgres.aotjinjlhetutqfvznow'
  || url.pathname!=='/postgres') throw new Error('Неверная целевая база');
const sql=postgres(url.href,{ssl:'require',prepare:false,max:1,connect_timeout:8});
try {
  const result=await activatePaidSquadDay(sql,date,Number(expected),mode==='--dry-run');
  console.log(JSON.stringify({ date,mode,...result }));
} catch(error) {
  console.error(JSON.stringify({error:error instanceof Error ? error.message : 'unknown'}));
  process.exitCode=1;
} finally { await sql.end(); }
