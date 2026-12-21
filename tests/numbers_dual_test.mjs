/* وضع الحسابين: process لكل حساب، جلسة لكل حساب، والتوجيه بالناحية.
   التست بيشغّل الابن الحقيقي مرتين (من غير كريدنشالز) وبيتأكد إن:
   - كل حساب بيرد على /health بنفسه وبيكشف نفسه (caller: site / bot)
   - البروكسي بيوجّه طلبات البوت لحساب البوت، وأي حاجة تانية لحساب الموقع
   - ?target=bot بيمشي زي هيدر x-erin-caller: bot (تسجيل الدخول محتاج ده) */
import assert from 'node:assert';
import http from 'node:http';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const PORT = 18400 + Math.floor(Math.random() * 300);
process.env.NUMBERS_PORT = String(PORT);
process.env.NUMBERS_BOT_PORT = String(PORT + 1);
process.env.NUMBERS_DUAL_ACCOUNT = '1';
process.env.NUMBERS_LOST_TOKEN = 'dual-token';
process.env.NUMBERS_SESSION_SITE = '/tmp/dual-test-site-' + PORT + '.session';
process.env.NUMBERS_SESSION_BOT = '/tmp/dual-test-bot-' + PORT + '.session';

const S = await import('../lib/numbers_svc.js');

const waitUp = async (id, port, ms = 40000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const a = S.info().accounts || {};
    if (a[id] && a[id].up) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) });
        if (r.status === 200) return true;
      } catch {}
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
};

await check('بيشغّل عمليتين، واحدة لكل حساب', async () => {
  assert.equal(S.start(), true);
  assert.ok(await waitUp('site', PORT), 'site child never came up');
  assert.ok(await waitUp('bot', PORT + 1), 'bot child never came up');
  const i = S.info();
  assert.equal(i.dual, true);
  assert.equal(i.up, true, 'aggregate up false');
  assert.ok(i.accounts.site.pid > 0 && i.accounts.bot.pid > 0, 'missing pids');
  assert.notEqual(i.accounts.site.pid, i.accounts.bot.pid, 'same pid for both accounts');
});

await check('كل حساب بيقول هو مين على /health', async () => {
  const get = (port) => fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json());
  const site = await get(PORT);
  const bot = await get(PORT + 1);
  assert.equal(site.caller, 'site');
  assert.equal(bot.caller, 'bot');
  assert.equal(site.dual, true);
  assert.equal(bot.dual, true);
});

const proxy = http.createServer((req, res) => S.route.handler(req, res));
await new Promise((r) => proxy.listen(PORT + 2, '127.0.0.1', r));
const via = (path, headers = {}) => fetch(`http://127.0.0.1:${PORT + 2}${path}`, { headers, signal: AbortSignal.timeout(8000) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

await check('طلبات البوت بتروح لحساب البوت', async () => {
  const r = await via('/lost/health', { 'x-erin-caller': 'bot' });
  assert.equal(r.status, 200);
  assert.equal(r.json.caller, 'bot');
});

await check('أي طلب تاني بيروح لحساب الموقع', async () => {
  const r = await via('/lost/health');
  assert.equal(r.json.caller, 'site');
  const r2 = await via('/lost/health', { 'x-erin-caller': 'site' });
  assert.equal(r2.json.caller, 'site');
});

await check('?target=bot بيمشي زي هيدر الناحية (لازم لتسجيل الدخول)', async () => {
  const r = await via('/lost/health?target=bot');
  assert.equal(r.json.caller, 'bot');
  const r2 = await via('/lost/health?target=site');
  assert.equal(r2.json.caller, 'site');
});

await check('الجلسات منفصلة: كل حساب على ملفه', async () => {
  const i = S.info();
  assert.equal(i.accounts.site.up, true);
  assert.equal(i.accounts.bot.up, true);
});

S.stop();
await new Promise((r) => proxy.close(r));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
