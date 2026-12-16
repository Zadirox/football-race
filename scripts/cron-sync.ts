import { closeDb } from '../lib/db';
import { advanceMatchdays, syncFixtures } from '../lib/repo/sync';
import { expirePending } from '../lib/repo/pending';

const task = process.argv[2];

async function main() {
  if (task === 'fixtures') {
    const r = await syncFixtures({ budgetMs: 55_000 });
    console.log(JSON.stringify(r));
    if (!r.ok && r.reason !== 'SYNC_QUOTA_EXCEEDED') process.exitCode = 1;
    return;
  }
  if (task === 'live') {
    const r = await syncFixtures({ budgetMs: 55_000, mode: 'live' });
    console.log(JSON.stringify(r));
    if (!r.ok && r.reason !== 'SYNC_QUOTA_EXCEEDED') process.exitCode = 1;
    return;
  }
  if (task === 'close') {
    const r = await advanceMatchdays();
    console.log(JSON.stringify(r));
    if (!r.ok) process.exitCode = 1;
    return;
  }
  if (task === 'expire') {
    const r = await expirePending();
    console.log(JSON.stringify(r));
    if (!r.ok) process.exitCode = 1;
    return;
  }
  throw new Error(`Unknown task: ${task}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb().catch(() => {});
  });
