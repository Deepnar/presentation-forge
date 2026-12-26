import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

/** Returns once a connection to this database is waiting for a lock. */
export async function waitForPgLock(store) {
  const end=Date.now()+3000;
  while(Date.now()<end) {
    const rows=(await store.__testQuery("SELECT count(*) AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'")).rows;
    if(Number(rows[0].n)>0)return;
    await delay(15);
  }
  assert.fail('The owned fixture writer did not reach the parent lock.');
}
