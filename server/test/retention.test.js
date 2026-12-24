// On its own server and tables, so it can also run against Postgres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

test('only the last few games of a fixture are kept, and seq never restarts', async () => {
  const one = await startServer({ simulator: false, oversPerInnings: 1 });
  try {
    for (let i = 0; i < 90; i++) await one.kb.matches.bowl('demo', { runs: 1, extraType: null, isWicket: false });
    const balls = await one.kb.store.ballsSince('demo', 0);
    const cycles = [...new Set(balls.map((b) => b.cycle))];
    assert.ok(cycles.length <= 3 && cycles[0] > 1, `kept cycles ${cycles}`);
    assert.equal(balls.at(-1).seq, 90);
  } finally { await one.close(); }
});
