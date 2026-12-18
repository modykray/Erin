/* .صنع: بناء الطلب، المزوّد، الحد، والفشل الواضح. مفيش أي نداء شبكة حقيقي. */
import assert from 'assert';

let pass = 0, fail = 0;
const check = async (name, fn) => { try { await fn(); pass++; console.log('  ok', name); } catch (e) { fail++; console.log('  FAIL', name, '-', e?.message); } };

process.env.SESSION_PATH = process.env.SESSION_PATH || '/tmp/erin_song_test/session.json';
const S = await import('../lib/song/styles.js');
const P = await import('../lib/song/provider.js');
const L = await import('../lib/song/limit.js');
const I = await import('../lib/song/index.js');

await check('ستايل معروف ولهجة قريبة', () => {
  assert.equal(S.pickStyle('حزين').key, 'حزين');
  assert.equal(S.pickStyle('رومنسي').key, 'رومانسي');
  assert.equal(S.pickStyle('مهرجانات').key, 'مهرجان');
  assert.equal(S.pickStyle('كلام عادي'), null);
});

await check('فاضي → ستايل عشوائي وكلمات من الموديل', () => {
  const r = I.buildRequest('', { rnd: () => 0.1 });
  assert.equal(r.mode, 'random');
  assert.equal(r.body.sample_mode, true);
  assert.equal(r.body.vocal_language, 'ar');
  assert.equal(r.body.audio_format, 'mp3');
});

await check('كلمة ستايل لوحدها → نفس الستايل بإعداداته', () => {
  const r = I.buildRequest('حزين');
  assert.equal(r.mode, 'style');
  assert.equal(r.body.bpm, 70);
  assert.ok(/sad ballad/i.test(r.body.sample_query));
});

await check('نص حر → كلمات + use_format', () => {
  const r = I.buildRequest('بحبك يا بلدي');
  assert.equal(r.mode, 'lyrics');
  assert.equal(r.body.lyrics, 'بحبك يا بلدي');
  assert.equal(r.body.use_format, true);
});

await check('مفيش SONG_API_URL → not-configured', async () => {
  await assert.rejects(() => I.makeSong('حزين', { env: {} }), (e) => e.code === 'not-configured');
});

const env = { SONG_API_URL: 'https://song.example/api', SONG_POLL_MS: '1000' };

await check('المسار الكامل: إرسال → استعلام → تنزيل', async () => {
  let calls = 0;
  const fetchImpl = async (url, opts = {}) => {
    calls++;
    if (url.endsWith('/release_task')) {
      const body = JSON.parse(opts.body);
      assert.equal(body.vocal_language, 'ar');
      return { ok: true, status: 200, json: async () => ({ data: { task_id: 't1' }, code: 200 }) };
    }
    if (url.endsWith('/query_result')) {
      return { ok: true, status: 200, json: async () => ({ data: [{ task_id: 't1', status: 1, result: JSON.stringify([{ file: '/v1/audio?path=x.mp3', metas: { bpm: 70, duration: 45 } }]) }] }) };
    }
    if (url.includes('/v1/audio')) {
      return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(4096).buffer };
    }
    throw new Error('unexpected url ' + url);
  };
  const out = await I.makeSong('حزين', { env, fetchImpl, sleep: async () => {} });
  assert.equal(out.buf.length, 4096);
  assert.ok(/حزين/.test(out.caption), 'caption missing style');
  assert.equal(calls, 3);
});

await check('السيرفر بيرجع status=2 → فشل واضح', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/release_task')) return { ok: true, status: 200, json: async () => ({ data: { task_id: 't2' } }) };
    return { ok: true, status: 200, json: async () => ({ data: [{ task_id: 't2', status: 2 }] }) };
  };
  await assert.rejects(() => P.generate({ prompt: 'x' }, { env, fetchImpl, sleep: async () => {} }), (e) => e.code === 'failed');
});

await check('السيرفر واقع → unreachable', async () => {
  const fetchImpl = async () => { throw new Error('ECONNREFUSED'); };
  await assert.rejects(() => P.generate({ prompt: 'x' }, { env, fetchImpl }), (e) => e.code === 'unreachable');
});

await check('مهلة التوليد → timeout', async () => {
  let t = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith('/release_task')) return { ok: true, status: 200, json: async () => ({ data: { task_id: 't3' } }) };
    return { ok: true, status: 200, json: async () => ({ data: [{ task_id: 't3', status: 0 }] }) };
  };
  await assert.rejects(
    () => P.generate({ prompt: 'x' }, { env: { ...env, SONG_TIMEOUT_MS: '30000' }, fetchImpl, sleep: async () => { t += 20000; }, now: () => t }),
    (e) => e.code === 'timeout',
  );
});

await check('الحد: ٣ في الساعة والرابع بيترفض', () => {
  L._reset();
  const u = 'test-user';
  const now = Date.now();
  assert.equal(L.take(u, now), true);
  assert.equal(L.take(u, now), true);
  assert.equal(L.take(u, now), true);
  assert.equal(L.take(u, now), false);
  assert.equal(L.remaining(u, now), 0);
});

await check('الحد: refund بيرجّع مكان', () => {
  L._reset();
  const u = 'u2';
  const now = Date.now();
  L.take(u, now); L.take(u, now); L.take(u, now);
  assert.equal(L.take(u, now), false);
  assert.equal(L.refund(u, now), true);
  assert.equal(L.take(u, now), true);
});

await check('الحد: بعد ساعة المكان بيفضى', () => {
  L._reset();
  const u = 'u3';
  const t0 = Date.now();
  L.take(u, t0); L.take(u, t0); L.take(u, t0);
  assert.equal(L.take(u, t0), false);
  assert.equal(L.take(u, t0 + 61 * 60 * 1000), true);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
