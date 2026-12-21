/* السوبرفايزر: لازم يطلّع process ابن لوحده، يبقى شغال فعلًا، ويبلّغ حالته.
   التست بيشغّل الابن الحقيقي (من غير كريدنشالز) وبيتأكد إنه رد على /health
   بنفسه — يعني العزل حقيقي مش مجرد كود. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

process.env.NUMBERS_PORT = String(18000 + Math.floor(Math.random() * 1000));
process.env.NUMBERS_LOST_TOKEN = 'test-token';
const S = await import('../lib/numbers_svc.js');

await check('child starts and answers on its own port', async () => {
  const started = S.start();
  assert.equal(started, true, 'start() refused');
  let up = false;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (S.info().up) {
      const r = await fetch(`http://127.0.0.1:${process.env.NUMBERS_PORT}/health`, { signal: AbortSignal.timeout(3000) }).catch(() => null);
      if (r && r.status === 200) {
        const j = await r.json();
        assert.equal(j.ok, true, 'child /health not ok');
        assert.equal(j.panel, 'smslybot', 'unexpected panel');
        up = true;
        break;
      }
    }
  }
  assert.ok(up, 'child never answered /health');
});

await check('info() reports a live pid and no restarts yet', async () => {
  const i = S.info();
  assert.ok(i.pid > 0, 'no pid');
  assert.equal(i.up, true, 'not up');
  assert.equal(i.restarts, 0, 'unexpected restarts');
});

await check('second start() is a no-op while running', async () => {
  assert.equal(S.start(), false, 'started twice');
});

await check('child requires the token on data routes', async () => {
  const r = await fetch(`http://127.0.0.1:${process.env.NUMBERS_PORT}/services`, { signal: AbortSignal.timeout(3000) });
  assert.equal(r.status, 401, 'expected 401 without token');
});

await check('working-countries answers with the honest shape', async () => {
  const r = await fetch(`http://127.0.0.1:${process.env.NUMBERS_PORT}/working-countries`, { headers: { 'x-lost-token': 'test-token' }, signal: AbortSignal.timeout(5000) });
  assert.equal(r.status, 200, 'expected 200');
  const j = await r.json();
  assert.equal(j.ok, true, 'not ok');
  assert.equal(j.source, 'service-traffic', 'wrong source');
  assert.ok(j.windowSec >= 300, 'window too small');
  assert.ok(Array.isArray(j.countries), 'countries not an array');
  assert.equal(typeof j.events, 'number', 'events not a number');
  for (const c of j.countries) {
    assert.ok(typeof c.id === 'string' && typeof c.share === 'number', 'bad country row');
  }
});

S.stop();
await new Promise((r) => setTimeout(r, 1500));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
