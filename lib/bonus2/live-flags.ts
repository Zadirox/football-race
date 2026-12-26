import type { Db } from '../db';

// Отдельный операторский флаг. Явное false в Render имеет приоритет.
export async function liveImpactEnabled(sql:Db):Promise<boolean> {
  const override=process.env.BONUS2_LIVE_IMPACT_ENABLED;
  if(override===undefined){
    const [row]=await sql`select value->>'enabled'='true' enabled
      from public.bonus2_engine_settings where key='b23_live_impact'`;
    return row?.enabled===true;
  }
  return override==='true';
}
