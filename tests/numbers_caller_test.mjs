/* فصل ناحية الموقع عن ناحية البوت: رقم، كود، نتيجة سحب، ونسبة — كل حاجة
   بتتسجل باسم صاحبها ومحدش بيقرا حاجة مش بتاعته. تستين في ملف واحد:
   ١) الوحدة اللي شايلة الملكية (owners.js).
   ٢) الخدمة نفسها على HTTP: توكن مختلف = ناحية مختلفة، ومحاولة قراءة
      شغل الناحية التانية بترجع not-yours. */
import assert from 'node:assert';
import http from 'node:http';
import { createHash } from 'node:crypto';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

/* ===== ١) الوحدة ===== */
const owners = await import('../services/numbers/owners.js');
owners._reset();

await check('claim: الرقم بيتسجل على اللي سحبه', async () => {
  owners.claim([{ number: '+201111111111' }], { caller: 'site', country: 'georgia', serviceId: 'whatsapp' });
  owners.claim([{ number: '+201222222222' }], { caller: 'bot', country: 'egypt', serviceId: 'whatsapp' });
  assert.equal(owners.ownerOf('201111111111'), 'site');
  assert.equal(owners.ownerOf('201222222222'), 'bot');
  assert.equal(owners.ownerOf('201999999999'), null);
});

await check('claim: من غير ناحية بيرفض (مفيش تسجيل بالغلط)', async () => {
  assert.throws(() => owners.claim([{ number: '+201333333333' }], { country: 'egypt' }), /caller-required/);
  assert.equal(owners.ownerOf('201333333333'), null);
});

await check('code: كود الموقع مش بيظهر للبوت والعكس', async () => {
  owners.noteCode({ number: '+201111111111', code: '1111' });
  owners.noteCode({ number: '+201222222222', code: '2222' });
  assert.equal(owners.codeFor('201111111111', 'site'), '1111');
  assert.equal(owners.codeFor('201111111111', 'bot'), null);
  assert.equal(owners.codeFor('201222222222', 'bot'), '2222');
  assert.equal(owners.codeFor('201222222222', 'site'), null);
});

await check('code: رقم مالوش مالك مبيتسلّمش لحد', async () => {
  owners.noteCode({ number: '+201444444444', code: '4444' });
  assert.equal(owners.codeFor('201444444444', 'site'), null);
  assert.equal(owners.codeFor('201444444444', 'bot'), null);
});

await check('recentCodes: كل ناحية بتشوف أكوادها بس', async () => {
  const site = owners.recentCodes(0, 'site').map((c) => c.code);
  const bot = owners.recentCodes(0, 'bot').map((c) => c.code);
  assert.deepEqual(site, ['1111']);
  assert.deepEqual(bot, ['2222']);
  assert.deepEqual(owners.recentCodes(0, 'all'), []);
});

await check('traffic: النسبة بتتحسب جوه الناحية لوحدها', async () => {
  owners.noteEvent({ caller: 'site', country: 'georgia', kind: 'call' });
  owners.noteEvent({ caller: 'site', country: 'georgia', kind: 'code' });
  owners.noteEvent({ caller: 'bot', country: 'egypt', kind: 'code' });
  owners.noteEvent({ caller: 'bot', country: 'egypt', kind: 'call' });
  owners.noteEvent({ caller: 'bot', country: 'egypt', kind: 'call' });
  const site = owners.workingCountries('site');
  const bot = owners.workingCountries('bot');
  assert.equal(site.events, 2);
  assert.equal(bot.events, 3);
  assert.equal(site.countries.length, 1);
  assert.equal(site.countries[0].id, 'georgia');
  assert.equal(site.countries[0].share, 1);
  assert.equal(bot.countries[0].id, 'egypt');
  assert.equal(bot.countries[0].share, 1);
  const all = owners.workingCountries('all');
  assert.equal(all.events, 5);
  assert.equal(all.countries.find((c) => c.id === 'egypt').byCaller.bot, 3);
  assert.equal(all.countries.find((c) => c.id === 'georgia').byCaller.site, 2);
});

/* ===== ٢) الخدمة على HTTP ===== */
const PORT = 19200 + Math.floor(Math.random() * 700);
process.env.PORT = String(PORT);
process.env.LOST_TOKEN = 'site-secret';
process.env.SESSION_FILE = '/tmp/numtest-' + PORT + '.session';
delete process.env.TG_API_ID;
delete process.env.TG_API_HASH;
delete process.env.TG_APP;
const BOT = createHash('sha256').update('site-secret|caller|bot').digest('hex').slice(0, 32);
await import('../services/numbers/server.js');
await new Promise((r) => setTimeout(r, 300));

const call = (path, { token, method = 'GET', body = null, headers = {} } = {}) => new Promise((resolve, reject) => {
  const data = body ? JSON.stringify(body) : null;
  const h = { ...headers };
  if (token) h['x-lost-token'] = token;
  if (data) h['content-type'] = 'application/json';
  const req = http.request({ host: '127.0.0.1', port: PORT, path, method, headers: h }, (res) => {
    let b = '';
    res.on('data', (c) => { b += c; });
    res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch {} resolve({ status: res.statusCode, json: j }); });
  });
  req.on('error', reject);
  if (data) req.write(data);
  req.end();
});

await check('http: من غير توكن = 401', async () => {
  const r = await call('/health');
  assert.equal(r.status, 200); /* الصحة مفتوحة */
  const r2 = await call('/services');
  assert.equal(r2.status, 401);
});

await check('http: توكن الموقع وتوكن البوت ناحيتين مختلفتين', async () => {
  const s = await call('/callers', { token: 'site-secret' });
  const b = await call('/callers', { token: BOT });
  assert.equal(s.json.you, 'site');
  assert.equal(b.json.you, 'bot');
});

await check('http: سحب الموقع مش بيتقرأ بتوكن البوت', async () => {
  const start = await call('/number', { token: 'site-secret', method: 'POST', body: { service: 'whatsapp', country: 'georgia' } });
  assert.equal(start.json.ok, true);
  assert.equal(start.json.caller, 'site');
  const id = start.json.id;
  const cross = await call('/number/result?id=' + id, { token: BOT });
  assert.equal(cross.json.ok, false);
  assert.equal(cross.json.error, 'not-yours');
  const own = await call('/number/result?id=' + id, { token: 'site-secret' });
  assert.notEqual(own.json.error, 'not-yours');
});

await check('http: سحب البوت مش بيتقرأ بتوكن الموقع', async () => {
  const start = await call('/number', { token: BOT, method: 'POST', body: { service: 'whatsapp', country: 'egypt' } });
  assert.equal(start.json.caller, 'bot');
  const id = start.json.id;
  const cross = await call('/number/result?id=' + id, { token: 'site-secret' });
  assert.equal(cross.json.error, 'not-yours');
  const codeCross = await call('/number/code?id=' + id, { token: 'site-secret' });
  assert.equal(codeCross.json.error, 'not-yours');
});

await check('http: working-countries لكل ناحية، والإجمالي للبوت بس', async () => {
  const s = await call('/working-countries', { token: 'site-secret' });
  const sAll = await call('/working-countries?caller=all', { token: 'site-secret' });
  const bAll = await call('/working-countries?caller=all', { token: BOT });
  assert.equal(s.json.caller, 'site');
  assert.equal(sAll.json.caller, 'site');
  assert.equal(bAll.json.caller, 'all');
});

await check('http: تسجيل الدخول بتاع تيليجرام للبوت بس', async () => {
  const s = await call('/login/start', { token: 'site-secret', method: 'POST', body: { phone: '+201000000000' } });
  assert.equal(s.status, 403);
  assert.equal(s.json.error, 'bot-only');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
