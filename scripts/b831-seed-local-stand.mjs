#!/usr/bin/env node
/**
 * B8.3.1 idempotent seed for isolated local stand DB.
 * SAFETY: refuses to run unless DB is localhost:55464/b7_5_stand.
 * Does NOT touch production/SSTATS.
 */
import pg from 'pg';

const CONN = process.env.B831_DB_URL || 'postgresql://postgres@127.0.0.1:55464/b7_5_stand';
const u = new URL(CONN.replace('postgresql://', 'http://'));
const dbName = u.pathname.replace(/^\//, '');
const host = u.hostname;
const port = u.port;
if (host !== '127.0.0.1' || port !== '55464' || dbName !== 'b7_5_stand') {
  console.error('REFUSED: not isolated stand contour', { host, port, dbName });
  process.exit(2);
}

const c = new pg.Client({ connectionString: CONN });
await c.connect();
try {
  const info = await c.query('select current_database() db, inet_server_addr()::text addr, inet_server_port() port');
  const row = info.rows[0];
  if (row.db !== 'b7_5_stand') throw new Error('DB mismatch: ' + row.db);
  console.log('Contour OK:', row.db, row.port);

  await c.query('begin');

  // Ensure test profile exists (already created by stand) - mark as participant-like active user for UI
  const prof = await c.query("select id, nickname, role from profiles limit 1");
  if (prof.rowCount === 0) throw new Error('No profile found in stand DB');
  const profileId = prof.rows[0].id;
  console.log('profile:', prof.rows[0].nickname, profileId);

  // Ensure season exists
  const season = await c.query("select id from seasons order by created_at desc nulls last limit 1").catch(()=>({rows:[]}));
  let seasonId = season.rows[0]?.id;
  if (!seasonId) {
    const ins = await c.query("insert into seasons (name, status) values ('B8.3.1 Demo Season','active') returning id").catch(async (e)=>{
      // fallback: try minimal insert
      const r = await c.query("insert into seasons default values returning id");
      return r;
    });
    seasonId = ins.rows[0].id;
  }
  console.log('season:', seasonId);

  // Seed players (idempotent by name_normalized)
  const playerNames = [
    ['Erling Haaland','erling haaland'],
    ['Kylian Mbappe','kylian mbappe'],
    ['Bukayo Saka','bukayo saka'],
    ['Jude Bellingham','jude bellingham'],
    ['Vinicius Junior','vinicius junior'],
    ['Lamine Yamal','lamine yamal'],
  ];
  const playerIds = [];
  for (const [name, norm] of playerNames) {
    const ex = await c.query("select id from players where name_normalized=$1 limit 1", [norm]);
    if (ex.rowCount) { playerIds.push(ex.rows[0].id); continue; }
    const ins = await c.query("insert into players (name, name_normalized) values ($1,$2) returning id", [name, norm]);
    playerIds.push(ins.rows[0].id);
  }
  console.log('players:', playerIds.length);

  // Cards/card_instances seeding is schema-dependent; skip safely if not matching.
  const cardsCols = (await c.query("select column_name from information_schema.columns where table_schema='public' and table_name='cards'")).rows.map(r=>r.column_name);
  console.log('cards table cols:', cardsCols.length, '(skipped auto-insert; schema requires project-specific fields)');

  await c.query('commit');
  console.log('SEED OK (idempotent).');
} catch (e) {
  await c.query('rollback');
  console.error('SEED FAILED:', e.message);
  process.exit(1);
} finally {
  await c.end();
}
