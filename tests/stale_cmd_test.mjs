/* قاعدة «ماتردّش على اللي فات»: أي أمر أقدم من دقيقتين وقت الاستلام بيتسقط. */
import assert from 'node:assert';
import { isStale, tsMs, makeStaleHook } from '../lib/stale_cmd.js';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const now = 1_800_000_000_000;

check('timestamp in seconds is converted to ms', () => {
  assert.equal(tsMs(1_800_000_000), 1_800_000_000_000);
});

check('Long-like object is converted', () => {
  assert.equal(tsMs({ toNumber: () => 1_800_000_000 }), 1_800_000_000_000);
});

check('missing timestamp is not stale', () => {
  assert.equal(isStale(0, now, 120000), false);
});

check('fresh message passes', () => {
  assert.equal(isStale(now - 5000, now, 120000), false);
});

check('message older than two minutes is stale', () => {
  assert.equal(isStale(now - 130000, now, 120000), true);
});

check('exactly at the limit is still allowed', () => {
  assert.equal(isStale(now - 120000, now, 120000), false);
});

check('hook drops a stale message and keeps a fresh one', async () => {
  const lines = [];
  const hook = makeStaleHook({ now: () => now, staleMs: 120000, log: (l) => lines.push(l) });
  const dropped = await hook({ messageTimestamp: Math.floor((now - 300000) / 1000) });
  assert.equal(dropped, true, 'stale message was not dropped');
  const kept = await hook({ messageTimestamp: Math.floor((now - 1000) / 1000) });
  assert.equal(kept, false, 'fresh message was dropped');
  assert.ok(lines.some((l) => l.startsWith('[ERIN-STALE]')), 'no log line');
});

check('hook never throws on a broken message', async () => {
  const hook = makeStaleHook({ now: () => now, staleMs: 120000, log: () => {} });
  assert.equal(await hook(null), false);
  assert.equal(await hook({ messageTimestamp: { weird: true } }), false);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
