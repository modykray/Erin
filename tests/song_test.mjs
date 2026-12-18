/* .صنع: بناء الطلب، المزوّد، الحد، والفشل الواضح. مفيش أي نداء شبكة حقيقي. */
import assert from 'assert';

let pass = 0, fail = 0;
const check = async (name, fn) => { try { await fn(); pass++; console.log('  ok', name); } catch (e) { fail++; console.log('  FAIL', name, '-', e?.message); } };

process.env.SESSION_PATH = process.env.SESSION_PATH || '/tmp/erin_song_test/session.json';
const S = await import('../lib/song/styles.js');
const P = await import('../lib/song/provider.js');
const L = await import('../lib/song/quota.js');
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

const env = { SONG_API_URL: 'https://song.example/api', SONG_POLL_MS: '1000', SONG_MODE: 'rest' };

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

await check('الكوتة: ٢ لكل مستخدم في اليوم', () => {
  L._reset();
  const u = 'test-user';
  const now = Date.now();
  assert.equal(L.take(u, now).ok, true);
  assert.equal(L.take(u, now).ok, true);
  const third = L.take(u, now);
  assert.equal(third.ok, false);
  assert.equal(third.reason, 'user');
  assert.equal(L.remainingFor(u, now), 0);
});

await check('الكوتة: ٥ للبوت كله حتى لو مستخدمين مختلفين', () => {
  L._reset();
  const now = Date.now();
  const env = { SONG_DAILY_GLOBAL: '5', SONG_DAILY_USER: '3' };
  assert.equal(L.take('a', now, env).ok, true);
  assert.equal(L.take('a', now, env).ok, true);
  assert.equal(L.take('b', now, env).ok, true);
  assert.equal(L.take('b', now, env).ok, true);
  assert.equal(L.take('c', now, env).ok, true);
  const sixth = L.take('c', now, env);
  assert.equal(sixth.ok, false);
  assert.equal(sixth.reason, 'global');
});

await check('الكوتة: refund بيرجّع المكان', () => {
  L._reset();
  const now = Date.now();
  L.take('u2', now); L.take('u2', now);
  assert.equal(L.take('u2', now).ok, false);
  assert.equal(L.refund('u2', now), true);
  assert.equal(L.take('u2', now).ok, true);
});

await check('الكوتة: يوم جديد = كوتة جديدة', () => {
  L._reset();
  const t0 = Date.parse('2026-12-18T20:00:00+02:00');
  L.take('u3', t0); L.take('u3', t0);
  assert.equal(L.take('u3', t0).ok, false);
  const t1 = t0 + 24 * 60 * 60 * 1000;
  assert.equal(L.take('u3', t1).ok, true);
});

await check('الستايل بياخد كلمات مكتوبة قبل النداء', async () => {
  const r = I.buildRequest('حزين');
  assert.ok(r.fallbackLyrics && r.fallbackLyrics.length > 20, 'مفيش كلمات احتياطية');
  const out = await I.withLyrics(r, { writeLyricsFn: async () => 'كلمات من الموديل هنا وهي طويلة كفاية' });
  assert.equal(out.body.lyrics, 'كلمات من الموديل هنا وهي طويلة كفاية');
  assert.ok(!('sample_mode' in out.body), 'sample_mode لسه موجود');
  assert.ok(out.body.prompt && out.body.prompt.length > 10, 'الوصف مش مبعوت');
});

await check('لو الموديل وقع، بنستخدم الكلمات الاحتياطية', async () => {
  const r = I.buildRequest('رومانسي');
  const out = await I.withLyrics(r, { writeLyricsFn: async () => { throw new Error('model down'); }, log: () => {} });
  assert.equal(out.body.lyrics, r.fallbackLyrics);
});

await check('مدة الأغنية متنفعش تعدي ٦٠ ثانية', () => {
  const r = I.buildRequest('حزين');
  assert.ok(r.body.audio_duration <= 60, 'duration over cap: ' + r.body.audio_duration);
});

/* ===== أدابتر Gradio ===== */
const G = await import('../lib/song/gradio.js');

const infoBody = { named_endpoints: {
  '/load_model': { parameters: [{ parameter_name: 'model' }] },
  '/generate_music': { parameters: [
    { parameter_name: 'caption' }, { parameter_name: 'lyrics' }, { parameter_name: 'audio_duration' },
    { parameter_name: 'bpm' }, { parameter_name: 'vocal_language' }, { parameter_name: 'seed' } ] },
} };

await check('detectMode: Space بـGradio → gradio', async () => {
  P._clearModeCache();
  const fetchImpl = async (url) => {
    if (url.endsWith('/gradio_api/info')) return { ok: true, status: 200, json: async () => infoBody };
    throw new Error('no');
  };
  assert.equal(await P.detectMode({ SONG_API_URL: 'https://sp.example', SONG_MODE: 'auto' }, { fetchImpl }), 'gradio');
});

await check('detectMode: مفيش Gradio → rest', async () => {
  P._clearModeCache();
  const fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({}) });
  assert.equal(await P.detectMode({ SONG_API_URL: 'https://x.example', SONG_MODE: 'auto' }, { fetchImpl }), 'rest');
});

await check('discover بيختار endpoint التوليد وبيطابق الحقول', async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => infoBody });
  const ep = await G.discover('https://sp.example', { fetchImpl });
  assert.equal(ep.apiName, '/generate_music');
  const fields = ep.params.map((p) => p.field);
  assert.deepEqual(fields, ['prompt', 'lyrics', 'duration', 'bpm', 'language', 'seed']);
});

await check('buildData بيرتب القيم على باراميترز الـendpoint', async () => {
  const params = [{ field: 'prompt' }, { field: 'lyrics' }, { field: 'duration' }, { field: 'language' }, { field: null }];
  const d = G.buildData(params, { sample_query: 'sad arabic', lyrics: 'كلام', audio_duration: 30, vocal_language: 'ar' });
  assert.deepEqual(d, ['sad arabic', 'كلام', 30, 'ar', null]);
});

await check('findAudio بيلاقي الملف جوّه نتيجة متداخلة', () => {
  const res = [{ meta: 'x' }, [{ url: 'https://sp.example/gradio_api/file=/tmp/a.mp3', orig_name: 'a.mp3' }]];
  assert.equal(G.findAudio(res), 'https://sp.example/gradio_api/file=/tmp/a.mp3');
  assert.equal(G.findAudio([{ foo: 'bar' }]), null);
});

await check('المسار الكامل عبر Gradio', async () => {
  const fetchImpl = async (url, opts = {}) => {
    if (url.endsWith('/gradio_api/info')) return { ok: true, status: 200, json: async () => infoBody };
    if (url.endsWith('/gradio_api/call/generate_music')) return { ok: true, status: 200, json: async () => ({ event_id: 'e1' }) };
    if (url.endsWith('/gradio_api/call/generate_music/e1')) {
      return { ok: true, status: 200, text: async () => 'event: complete\ndata: [[{"url":"https://sp.example/gradio_api/file=/tmp/s.mp3","orig_name":"s.mp3"}]]\n\n' };
    }
    if (url.includes('/gradio_api/file=')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(5000).buffer };
    throw new Error('unexpected ' + url);
  };
  let sentData = null;
  const fetchImpl2 = async (url, opts = {}) => {
    if (/\/gradio_api\/call\/[^/]+$/.test(url) && opts.body) { sentData = JSON.parse(opts.body).data; return fetchImpl(url, opts); }
    return fetchImpl(url, opts);
  };
  const out = await I.makeSong('راب', { env: { SONG_API_URL: 'https://sp.example', SONG_MODE: 'gradio' }, fetchImpl: fetchImpl2, writeLyricsFn: async () => '[Verse]\nكلمات تجريبية طويلة شوية عشان تعدي الحد' });
  assert.ok(Array.isArray(sentData), 'مفيش نداء');
  assert.ok(/كلمات تجريبية/.test(String(sentData[1])), 'الكلمات مش مبعوتة: ' + sentData[1]);
  assert.equal(out.buf.length, 5000);
  assert.equal(out.request.style, 'راب');
});

await check('Gradio خطأ كوتة → كود quota', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/gradio_api/call/generate')) return { ok: true, status: 200, json: async () => ({ event_id: 'e3' }) };
    return { ok: true, status: 200, text: async () => 'event: error\ndata: "You have exceeded your GPU quota"\n\n' };
  };
  await assert.rejects(() => G.call('https://sp.example', '/generate', [], { fetchImpl }), (e) => e.code === 'quota');
});

await check('Gradio بيرجع error → كود failed', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/gradio_api/call/generate_music')) return { ok: true, status: 200, json: async () => ({ event_id: 'e2' }) };
    return { ok: true, status: 200, text: async () => 'event: error\ndata: "boom"\n\n' };
  };
  await assert.rejects(() => G.call('https://sp.example', '/generate_music', [], { fetchImpl }), (e) => e.code === 'failed');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
