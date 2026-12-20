/* واجهة Lost: العقد اللي Lost بيكلمه، والتوكن، والحدود. كل التستات بموديولات محقونة
   — مفيش أي نداء حقيقي لتلجرام ولا واتساب ولا كتابة على الفوليوم الحقيقي. */
import assert from 'node:assert';
import { Readable } from 'node:stream';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

process.env.ERIN_EXT_TOKEN = 'test-token';
process.env.ERIN_EXT_CAP_HOUR = '3';
process.env.ERIN_EXT_SEP_HOUR = '2';
const L = await import('../lib/lost_api.js');

/* --- أدوات --- */
const multipart = (field, buf, mime = 'audio/mpeg') => {
  const boundary = '----erintest';
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="a.mp3"\r\nContent-Type: ${mime}\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { body: Buffer.concat([head, buf, tail]), ctype: `multipart/form-data; boundary=${boundary}` };
};

const mkReq = (method, url, { body = Buffer.alloc(0), headers = {} } = {}) => {
  const r = Readable.from(body.length ? [body] : []);
  r.method = method; r.url = url; r.headers = { host: 'erin.example', ...headers };
  return r;
};

const mkRes = () => {
  const out = { status: 0, body: null, headers: {} };
  return {
    out,
    writeHead(code, h) { out.status = code; out.headers = h || {}; },
    end(b) { out.body = b; },
  };
};

const call = async (method, url, opts = {}) => {
  const route = global.webRoutes.find((r) => r.prefix === '/api/lost');
  assert.ok(route, 'route not registered');
  const req = mkReq(method, url, opts);
  const res = mkRes();
  await route.handler(req, res);
  let parsed = null;
  try { parsed = JSON.parse(res.out.body.toString('utf8')); } catch {}
  return { status: res.out.status, body: parsed, raw: res.out.body, headers: res.out.headers };
};

/* --- بدائل --- */
const sepCalls = [];
const fakeSep = async ({ buffer }) => {
  sepCalls.push(buffer.length);
  /* نفس شكل اللي بيرجع من تلجرام: الاسم هو اللي بيفرّق الغنا عن الموسيقى */
  return { files: [
    { name: 'Vocals only.mp3', type: 'audio/mpeg', buffer: Buffer.from('VOCALS-DATA'), bytes: 11 },
    { name: 'Music only.mp3', type: 'audio/mpeg', buffer: Buffer.from('MUSIC-DATA'), bytes: 10 },
  ], tookMs: 1200 };
};
let codeHandler = null;
const fakeNumbers = {
  isReady: () => true,
  listServices: async () => [{ id: 'whatsapp', label: 'واتساب' }],
  countries: () => [{ id: 'eg', label: 'مصر' }],
  liveCountries: async () => [{ id: 'eg', label: 'مصر · متاح 12', count: 12 }],
  fetchNumbers: async () => ({ numbers: [{ number: '201000000001', label: 'مصر' }] }),
  confirmCode: async () => ({ code: null }),
  onCode: (h) => { codeHandler = h; return () => { codeHandler = null; }; },
};

const dir = mkdtempSync(join(tmpdir(), 'lost-out-'));
L.installLostApi({ sep: fakeSep, numbers: fakeNumbers, storeDir: dir });

/* ١) من غير توكن: 403 ومفيش أي تفاصيل */
await check('no token means 403 on every path', async () => {
  for (const [m, u] of [['GET', '/api/lost/services'], ['POST', '/api/lost/number'], ['POST', '/api/lost/separate'], ['GET', '/api/lost/number/code?id=x']]) {
    const r = await call(m, u);
    assert.equal(r.status, 403, m + ' ' + u + ' returned ' + r.status);
    assert.deepEqual(r.body, { ok: false, error: 'forbidden' });
  }
});

const H = { 'x-lost-token': 'test-token' };

/* ٢) العزل: multipart → رابطين، والملفات بتتخدم بالتوقيع */
await check('separate returns two signed urls and the files serve', async () => {
  const { body, ctype } = multipart('file', Buffer.alloc(4096, 7));
  const r = await call('POST', '/api/lost/separate', { body, headers: { ...H, 'content-type': ctype } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.ok, true);
  assert.ok(/\/api\/lost\/file\/[a-z0-9]+\/vocals\?k=/.test(r.body.vocals), 'vocals url: ' + r.body.vocals);
  assert.ok(/instrumental\?k=/.test(r.body.instrumental));
  assert.equal(sepCalls.length, 1);
  /* الملف نفسه من غير هيدر، بالتوقيع بس */
  const path = r.body.vocals.replace('https://erin.example', '');
  const f = await call('GET', path);
  assert.equal(f.status, 200, 'file status ' + f.status);
  assert.equal(f.raw.toString(), 'VOCALS-DATA');
  /* توقيع غلط = 403 */
  const bad = await call('GET', path.replace(/k=.*/, 'k=deadbeef'));
  assert.equal(bad.status, 403);
});

/* ٣) نوع غلط = 415 */
await check('a non-audio part is refused with 415', async () => {
  const { body, ctype } = multipart('file', Buffer.alloc(2048, 1), 'application/pdf');
  const r = await call('POST', '/api/lost/separate', { body, headers: { ...H, 'content-type': ctype } });
  assert.equal(r.status, 415, JSON.stringify(r.body));
});

/* ٤) رقم + id + poll للكود */
await check('number returns an id and the code is polled', async () => {
  const r = await call('POST', '/api/lost/number', { body: Buffer.from(JSON.stringify({ service: 'whatsapp', country: 'eg' })), headers: { ...H, 'content-type': 'application/json' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.id, 'no id');
  assert.equal(r.body.numbers[0].number, '+201000000001');
  const p1 = await call('GET', `/api/lost/number/code?id=${r.body.id}`, { headers: H });
  assert.equal(p1.status, 200);
  assert.equal(p1.body.pending, true);
  /* الكود يوصل من المصدر */
  assert.ok(codeHandler, 'onCode was not wired');
  codeHandler({ number: '201000000001', code: '654321' });
  const p2 = await call('GET', `/api/lost/number/code?id=${r.body.id}`, { headers: H });
  assert.equal(p2.body.code, '654321');
});

/* ٥) id مش معروف */
await check('an unknown id is a 404', async () => {
  const r = await call('GET', '/api/lost/number/code?id=nope', { headers: H });
  assert.equal(r.status, 404);
});

/* ٦) الخدمات */
await check('services returns live stock with counts, and caches it', async () => {
  const r = await call('GET', '/api/lost/services', { headers: H });
  assert.equal(r.status, 200);
  assert.equal(r.body.services[0].id, 'whatsapp');
  assert.equal(r.body.countries[0].id, 'eg');
  assert.equal(r.body.countries[0].count, 12, 'stock count missing');
  assert.equal(r.body.cached, false);
  const again = await call('GET', '/api/lost/services', { headers: H });
  assert.equal(again.body.cached, true, 'second call must come from the 2-minute cache');
});

await check('services never falls back to the static country list', async () => {
  process.env.LOST_STOCK_TTL_MS = '1';
  const orig = fakeNumbers.liveCountries;
  fakeNumbers.liveCountries = async () => [];
  await new Promise((r) => setTimeout(r, 5));
  const r = await call('GET', '/api/lost/services', { headers: H });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.countries, [], 'empty stock must not be replaced by the static list');
  fakeNumbers.liveCountries = orig;
  delete process.env.LOST_STOCK_TTL_MS;
});

/* ٧) الحد لكل متصل */
await check('the hourly cap answers 429', async () => {
  const body = Buffer.from(JSON.stringify({ service: 'whatsapp', country: 'eg' }));
  let last = null;
  for (let i = 0; i < 6; i++) last = await call('POST', '/api/lost/number', { body, headers: { ...H, 'x-ext-caller': 'cap-test', 'content-type': 'application/json' } });
  assert.equal(last.status, 429, 'cap not enforced: ' + last.status);
  assert.ok(last.body.resetSec > 0);
});


/* --- مسار الأرقام غير المتزامن: الطلب ميتعلّقش، وبيرجع pending + استعلام --- */
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

await check('slow number fetch returns pending + id, then the result endpoint delivers', async () => {
  process.env.LOST_FAST_MS = '60';
  const orig = fakeNumbers.fetchNumbers;
  fakeNumbers.fetchNumbers = async () => { await sleepMs(300); return { numbers: [{ number: '201000000009', label: 'مصر' }] }; };
  const r = await call('POST', '/api/lost/number', { body: Buffer.from(JSON.stringify({ service: 'whatsapp', country: 'eg' })), headers: { 'x-lost-token': 'test-token', 'content-type': 'application/json', 'x-ext-caller': 'slow' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.ok && r.body.id, 'no id returned');
  assert.equal(r.body.pending, true, 'should be pending, not blocking');
  const early = await call('GET', `/api/lost/number/result?id=${r.body.id}`, { headers: { 'x-lost-token': 'test-token' } });
  assert.ok(early.body.pending, 'expected pending right after');
  await sleepMs(400);
  const done = await call('GET', `/api/lost/number/result?id=${r.body.id}`, { headers: { 'x-lost-token': 'test-token' } });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.numbers[0].number, '+201000000009', JSON.stringify(done.body));
  fakeNumbers.fetchNumbers = orig;
});

await check('number fetch failure gives a clear error body, not a hang', async () => {
  process.env.LOST_FAST_MS = '60';
  const orig = fakeNumbers.fetchNumbers;
  fakeNumbers.fetchNumbers = async () => { throw new Error('telegram down'); };
  const r = await call('POST', '/api/lost/number', { body: Buffer.from(JSON.stringify({ service: 'whatsapp', country: 'eg' })), headers: { 'x-lost-token': 'test-token', 'content-type': 'application/json', 'x-ext-caller': 'failer' } });
  assert.equal(r.status, 200, 'must never answer 5xx: the edge turns it into a bare 502');
  assert.equal(r.body.ok, false);
  assert.equal(r.body.error, 'fetch-failed');
  const res = await call('GET', `/api/lost/number/result?id=${r.body.id}`, { headers: { 'x-lost-token': 'test-token' } });
  assert.equal(res.status, 200);
  assert.equal(res.body.error, 'fetch-failed', 'result route must repeat the stored error as 200');
  fakeNumbers.fetchNumbers = orig;
});

await check('empty number list is reported as no-numbers', async () => {
  process.env.LOST_FAST_MS = '60';
  const orig = fakeNumbers.fetchNumbers;
  fakeNumbers.fetchNumbers = async () => ({ numbers: [] });
  const r = await call('POST', '/api/lost/number', { body: Buffer.from(JSON.stringify({ service: 'whatsapp', country: 'eg' })), headers: { 'x-lost-token': 'test-token', 'content-type': 'application/json', 'x-ext-caller': 'empty' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.error, 'no-numbers');
  fakeNumbers.fetchNumbers = orig;
});


await check('NOT_READY from the source is split into no-numbers vs numbers-not-ready', async () => {
  process.env.LOST_FAST_MS = '60';
  const orig = fakeNumbers.fetchNumbers;
  const mk = (detail) => { const e = new Error('NOT_READY'); e.detail = detail; return e; };
  fakeNumbers.fetchNumbers = async () => { throw mk('smslybot:empty'); };
  const a = await call('POST', '/api/lost/number', { body: Buffer.from(JSON.stringify({ service: 'whatsapp', country: 'eg' })), headers: { 'x-lost-token': 'test-token', 'content-type': 'application/json', 'x-ext-caller': 'nr1' } });
  assert.equal(a.body.error, 'no-numbers', JSON.stringify(a.body));
  fakeNumbers.fetchNumbers = async () => { throw mk('smslybot:timeout'); };
  const b = await call('POST', '/api/lost/number', { body: Buffer.from(JSON.stringify({ service: 'whatsapp', country: 'eg' })), headers: { 'x-lost-token': 'test-token', 'content-type': 'application/json', 'x-ext-caller': 'nr2' } });
  assert.equal(b.body.error, 'numbers-not-ready', JSON.stringify(b.body));
  fakeNumbers.fetchNumbers = orig;
});


await check('result route: unknown id is 200 with a clear error, admin token also authenticates', async () => {
  process.env.ERIN_ADMIN_TOKEN = 'admin-test';
  const a = await call('GET', '/api/lost/number/result?id=nope', { headers: { 'x-lost-token': 'test-token' } });
  assert.equal(a.status, 200);
  assert.equal(a.body.error, 'unknown-id');
  const b = await call('GET', '/api/lost/services', { headers: { 'x-erin-token': 'admin-test' } });
  assert.equal(b.status, 200, JSON.stringify(b.body));
  const c = await call('GET', '/api/lost/services', { headers: { 'x-erin-token': 'wrong' } });
  assert.equal(c.status, 403);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
