/* محوّل المصدر الجديد: .رقم لازم يشتغل كله من خدمة الأرقام، ومفيش أي fallback
   لعميل تيليجرام تاني. التست بيشغّل خدمة وهمية بنفس العقد ويتأكد من:
   القراءة، السحب، الكود، توزيع الأكواد، والسلوك لما الخدمة تقع. */
import assert from 'node:assert';
import http from 'node:http';
import { createHash } from 'node:crypto';

/* المحوّل بيبعت توكن البوت المشتق من توكن الخدمة، مش التوكن نفسه */
const SECRET = 'tok';
const BOT_TOKEN = createHash('sha256').update(SECRET + '|caller|bot').digest('hex').slice(0, 32);

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const PORT = 19000 + Math.floor(Math.random() * 800);
let down = false;
const jobs = new Map();
const codes = [{ number: '201000000001', code: '4242', serviceId: 'whatsapp', at: Date.now() }];

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const send = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (down) { res.destroy(); return; }
  if (req.headers['x-lost-token'] !== BOT_TOKEN) return send({ ok: false, error: 'unauthorized' }, 401);
  if (u.pathname === '/health') return send({ ok: true, configured: true, connected: true, hasSession: true });
  if (u.pathname === '/callers') return send({ ok: true, you: 'bot', owners: {} });
  if (u.pathname === '/services') return send({ ok: true, services: [{ id: 'whatsapp', label: 'واتساب' }], countries: [] });
  if (u.pathname === '/countries') return send({ ok: true, countries: [{ id: 'egypt', label: 'مصر · متاح 12', count: 12 }] });
  if (u.pathname === '/number' && req.method === 'POST') { const id = 'job1'; jobs.set(id, 0); return send({ ok: true, id, pending: true, retryAfterSec: 3 }); }
  if (u.pathname === '/number/result') {
    const id = u.searchParams.get('id');
    const n = (jobs.get(id) || 0) + 1; jobs.set(id, n);
    if (n < 2) return send({ ok: true, pending: true });
    return send({ ok: true, numbers: [{ number: '+201111111111', label: '' }] });
  }
  if (u.pathname === '/code') return send({ ok: true, code: '9999' });
  if (u.pathname === '/codes') return send({ ok: true, codes });
  return send({ ok: false, error: 'not-found' }, 404);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));

process.env.NUMBERS_BASE = `http://127.0.0.1:${PORT}`;
process.env.NUMBERS_LOST_TOKEN = 'tok';
process.env.NUMBERS_PROBE_MS = '200';
process.env.NUMBERS_CODE_POLL_MS = '200';
process.env.NUMBERS_PULL_MS = '30000';
const src = await import('../lib/numbers/http_adapter.js');
const A = src.httpAdapter;
src.start();

const waitUp = async (want) => {
  for (let i = 0; i < 40; i++) { if (A.isReady() === want) return true; await new Promise((r) => setTimeout(r, 150)); }
  return false;
};

await check('adapter reports ready when the service is healthy', async () => {
  assert.ok(await waitUp(true), 'never became ready');
});

await check('services come from the service', async () => {
  const list = await A.listServices();
  assert.deepEqual(list.map((x) => x.id), ['whatsapp']);
});

await check('countries come from the service, per service', async () => {
  const list = await A.listCountries('whatsapp');
  assert.equal(list[0].id, 'egypt');
  assert.equal(list[0].count, 12);
});

await check('pull polls the result route until numbers arrive', async () => {
  const r = await A.fetchNumbers({ serviceId: 'whatsapp', countryId: 'egypt' });
  assert.equal(r.numbers[0].number, '+201111111111');
});

await check('confirmCode returns the code the service holds', async () => {
  const r = await A.confirmCode({ number: '201000000001' });
  assert.equal(r.code, '9999');
});

const ad = await import('../lib/numbers/adapter.js');
ad.setAdapter(A);

await check('new codes are pushed to handlers through the bot adapter', async () => {
  let got = null;
  const off = ad.onCode((c) => { got = c; });
  codes.push({ number: '201000000002', code: '7777', serviceId: 'whatsapp', at: Date.now() });
  for (let i = 0; i < 40 && !got; i++) await new Promise((r) => setTimeout(r, 200));
  off();
  assert.ok(got, 'no code delivered');
  assert.equal(got.number, '201000000002');
  assert.equal(got.code, '7777');
});

await check('service down: not ready, and no silent fallback', async () => {
  down = true;
  assert.ok(await waitUp(false), 'still reported ready after the service died');
  let threw = null;
  try { await A.fetchNumbers({ serviceId: 'whatsapp', countryId: 'egypt' }); } catch (e) { threw = e; }
  assert.ok(threw, 'fetch did not throw while down');
  assert.equal(threw.code, 'NUMBERS_SERVICE_DOWN');
});

await check('a handler registered while the service was down still gets codes after recovery', async () => {
  let got = null;
  const off = ad.onCode((c) => { got = c; });
  down = false;
  assert.ok(await waitUp(true), 'service did not come back up');
  await new Promise((r) => setTimeout(r, 600));
  codes.push({ number: '201000000003', code: '5555', serviceId: 'whatsapp', at: Date.now() });
  for (let i = 0; i < 40 && !got; i++) await new Promise((r) => setTimeout(r, 200));
  off();
  assert.ok(got, 'no code delivered after recovery');
  assert.equal(got.code, '5555');
});

src.stop();
await new Promise((r) => srv.close(r));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
