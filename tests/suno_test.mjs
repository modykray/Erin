/* .سونو: قراءة الحسابات، التبديل عند 401/كريدت، اختيار أقصر مقطع ≤ ٦٠ ثانية، الحد اليومي. */
import assert from 'assert';

let pass = 0, fail = 0;
const check = async (name, fn) => { try { await fn(); pass++; console.log('  ok', name); } catch (e) { fail++; console.log('  FAIL', name, '-', e?.message); } };

process.env.SESSION_PATH = process.env.SESSION_PATH || '/tmp/erin_suno_test/session.json';
const S = await import('../lib/song/suno.js');
const L = await import('../lib/song/suno_limit.js');
const ST = await import('../lib/song/suno_store.js');
const AD = await import('../lib/song/suno_admin.js');

const ACC = JSON.stringify({ accounts: [
  { id: 'a1', token: 't1', cookie: 'c1' },
  { id: 'a2', token: 't2' },
  { id: 'a3', token: 't3' },
] });
const env = { SUNO_ACCOUNTS: ACC, SUNO_POLL_MS: '1000', SUNO_TIMEOUT_MS: '30000' };

await check('قراءة الحسابات من JSON في متغيّر واحد', () => {
  ST._reset();
  const a = S.parseAccounts(env);
  assert.equal(a.length, 3);
  assert.equal(a[0].id, 'a1');
  assert.equal(a[0].cookie, 'c1');
  assert.equal(S.sunoConfigured(env), true);
  assert.equal(S.sunoConfigured({}), false);
});

await check('JSON مكسور أو فاضي → مفيش حسابات', () => {
  ST._reset();
  assert.deepEqual(S.parseAccounts({ SUNO_ACCOUNTS: '{oops' }), []);
  assert.deepEqual(S.parseAccounts({}), []);
});

await check('اختيار المقطع: الأقرب لـ٣ دقايق جوه ٢–٤ دقايق', () => {
  const clips = [
    { audio_url: 'u1', metadata: { duration: 120 } },
    { audio_url: 'u2', metadata: { duration: 58 } },
    { audio_url: 'u3', metadata: { duration: 175 } },
    { audio_url: 'u4', metadata: { duration: 235 } },
  ];
  assert.equal(S.pickClip(clips).audio_url, 'u3', 'لازم ١٧٥ (الأقرب لـ١٨٠)');
  assert.equal(S.pickClip([{ audio_url: 'x', metadata: { duration: 200 } }]).audio_url, 'x');
  assert.equal(S.pickClip([]), null);
});

await check('اختيار المقطع: مفيش ولا واحد في المدى → الأطول في الدفعة', () => {
  const clips = [
    { audio_url: 'short', metadata: { duration: 45 } },
    { audio_url: 'nearMin', metadata: { duration: 110 } },
    { audio_url: 'long', metadata: { duration: 300 } },
    { audio_url: 'nearMax', metadata: { duration: 250 } },
  ];
  assert.equal(S.pickClip(clips).audio_url, 'long');
  assert.equal(S.pickClip(clips, { min: 120, max: 240, target: 180 }).audio_url, 'long');
});

await check('كليب أقصر من ١٢٠ → بيترجع short=true', async () => {
  S._reset(); ST._reset();
  const fetchImpl = async (url) => {
    if (url.endsWith('/api/generate/v2/')) return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'c1' }] }) };
    if (url.includes('/api/feed/v2')) return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'c1', status: 'complete', audio_url: 'https://cdn/x.mp3', metadata: { duration: 20, prompt: 'كلمات', make_instrumental: false } }] }) };
    throw new Error('unexpected ' + url);
  };
  const out = await S.generateClip({ mode: 'simple', description: 'اغنية مصرية' }, { env, fetchImpl, now: () => Date.now(), log: () => {} });
  assert.equal(out.short, true);
  assert.deepEqual(out.durations, [20]);
});

await check('الكليب من غير كلام → instrumental (مش بيتبعت)', async () => {
  S._reset(); ST._reset();
  const fetchImpl = async (url) => {
    if (url.endsWith('/api/generate/v2/')) return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'c1' }] }) };
    if (url.includes('/api/feed/v2')) return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'c1', status: 'complete', audio_url: 'https://cdn/x.mp3', metadata: { duration: 180, prompt: '', make_instrumental: true } }] }) };
    throw new Error('unexpected ' + url);
  };
  await assert.rejects(
    () => S.generateClip({ mode: 'simple', description: 'اغنية مصرية' }, { env, fetchImpl, now: () => Date.now(), log: () => {} }),
    (e) => e.code === 'instrumental',
  );
});

await check('lyricsState: فاضي = موسيقى، غايب = مش دليل', () => {
  assert.equal(S.lyricsState({ metadata: { prompt: '' } }), 'empty');
  assert.equal(S.lyricsState({ metadata: { prompt: 'كلام' } }), 'yes');
  assert.equal(S.lyricsState({ metadata: {} }), 'none');
  assert.equal(S.lyricsState({ metadata: { make_instrumental: true, prompt: 'x' } }), 'empty');
});

await check('وصف سونو البسيط فيه «مصري» + نوع + صوت، وكشف الكلمات', async () => {
  const B = await import('../lib/song/suno_brief.js');
  const b = B.localBrief('عايز اغنية راب حزينة عن صحاب الشارع');
  assert.ok(/مصري/.test(b.description), 'الوصف مش فيه مصري');
  assert.ok(/راب/.test(b.description));
  assert.ok(b.title.length > 0);
  assert.equal(B.looksLikeLyrics('[Verse]\nسطر\nسطر\nسطر'), true);
  assert.equal(B.looksLikeLyrics('اغنية رومانسي عن البحر'), false);
});

await check('مدى المدة من البيئة', () => {
  const w = S.clipWindow({ SUNO_MIN_SEC: '100', SUNO_MAX_SEC: '200', SUNO_TARGET_SEC: '150' });
  assert.deepEqual(w, { min: 100, max: 200, target: 150 });
  const d = S.clipWindow({});
  assert.deepEqual(d, { min: 120, max: 240, target: 180 });
});

const makeFetch = (plan) => async (url, opts = {}) => {
  const acc = String(opts.headers?.Authorization || opts.headers?.authorization || '');
  if (url.endsWith('/api/generate/v2/')) {
    const p = plan[acc];
    if (p === 'auth') return { status: 401, ok: false };
    if (p === 'credits') return { status: 402, ok: false };
    return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'c-' + acc }] }) };
  }
  if (url.includes('/api/feed/v2')) {
    return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'c', status: 'complete', audio_url: 'https://cdn/x.mp3', metadata: { duration: 42 } }] }) };
  }
  if (url.startsWith('https://cdn/')) return { status: 200, ok: true, arrayBuffer: async () => new Uint8Array(5000).buffer };
  throw new Error('unexpected ' + url);
};

await check('حساب شغال → بيرجع الملف', async () => {
  S._reset(); ST._reset();
  const out = await S.generateSuno({ prompt: 'x' }, { env, fetchImpl: makeFetch({ 'Bearer t1': 'ok' }), now: () => Date.now(), log: () => {}, allowDecrypt: false });
  assert.equal(out.buf.length, 5000);
  assert.equal(out.account, 'a1');
});

await check('أول حساب توكنه مرفوض → بينتقل للتاني', async () => {
  S._reset(); ST._reset();
  const out = await S.generateSuno({ prompt: 'x' }, { env, fetchImpl: makeFetch({ 'Bearer t1': 'auth', 'Bearer t2': 'ok' }), now: () => Date.now(), log: () => {}, allowDecrypt: false });
  assert.equal(out.account, 'a2');
  assert.equal(S.isSpentToday('a1'), true);
});

await check('كريدت خلص → الحساب التاني', async () => {
  S._reset(); ST._reset();
  const out = await S.generateSuno({ prompt: 'x' }, { env, fetchImpl: makeFetch({ 'Bearer t1': 'credits', 'Bearer t2': 'ok' }), now: () => Date.now(), log: () => {}, allowDecrypt: false });
  assert.equal(out.account, 'a2');
  assert.equal(S.isSpentToday('a1'), true);
});

await check('كل الحسابات خلصت → all-exhausted', async () => {
  S._reset(); ST._reset();
  const all = { 'Bearer t1': 'credits', 'Bearer t2': 'auth', 'Bearer t3': 'credits' };
  await assert.rejects(
    () => S.generateSuno({ prompt: 'x' }, { env, fetchImpl: makeFetch(all), now: () => Date.now(), log: () => {} }),
    (e) => e.code === 'all-exhausted',
  );
});

await check('مفيش حسابات → not-configured', async () => {
  ST._reset();
  await assert.rejects(() => S.generateSuno({ prompt: 'x' }, { env: {}, fetchImpl: makeFetch({}), log: () => {} }), (e) => e.code === 'not-configured');
});

await check('حد .سونو: ٣ في اليوم والرابع مرفوض', () => {
  L._reset();
  const u = 'u1';
  const now = Date.now();
  assert.equal(L.take(u, now), true);
  assert.equal(L.take(u, now), true);
  assert.equal(L.take(u, now), true);
  assert.equal(L.take(u, now), false);
  assert.equal(L.remaining(u, now), 0);
  assert.equal(L.refund(u, now), true);
  assert.equal(L.take(u, now), true);
});

await check('التوليد والتوصيل منفصلين: generateClip مش بينزّل صوت', async () => {
  S._reset(); ST._reset();
  const urls = [];
  const fetchImpl = async (url, opts = {}) => {
    urls.push(url);
    if (url.endsWith('/api/generate/v2/')) return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'clip-1' }] }) };
    if (url.includes('/api/feed/v2')) return { status: 200, ok: true, json: async () => ({ clips: [{ id: 'clip-1', status: 'complete', audio_url: 'https://cdn/x.mp3', metadata: { duration: 40 } }] }) };
    throw new Error('unexpected ' + url);
  };
  const out = await S.generateClip({ prompt: 'x' }, { env, fetchImpl, now: () => Date.now(), log: () => {} });
  assert.equal(out.clip.id, 'clip-1');
  assert.ok(!urls.some((u) => u.startsWith('https://cdn/')), 'نزّل صوت في مرحلة التوليد');
});

await check('التوصيل لوحده: clip id → mp3 من غير أي حساب', async () => {
  const fetchImpl = async (url) => {
    if (url.startsWith('https://cdn/')) return { status: 200, ok: true, arrayBuffer: async () => new Uint8Array(4096).buffer };
    throw new Error('unexpected ' + url);
  };
  const out = await S.deliverClip({ id: 'clip-1', audio_url: 'https://cdn/x.mp3' }, { env, fetchImpl, log: () => {}, allowDecrypt: false });
  assert.equal(out.buf.length, 4096);
  assert.equal(out.via, 'url');
});

await check('التوصيل بيفضّل مزوّد فك التشفير لو موجود', async () => {
  const calls = [];
  const downloader = async (clip) => { calls.push(clip.id); return Buffer.alloc(3000, 1); };
  const out = await S.deliverClip({ id: 'c9' }, { env, fetchImpl: async () => { throw new Error('no net'); }, downloader });
  assert.equal(out.via, 'decrypt');
  assert.deepEqual(calls, ['c9']);
});

/* ===== فك التشفير من غير حساب ===== */
const A = await import('../lib/song/suno_audio.js');

await check('clipIdOf بياخد id من كائن أو نص', () => {
  assert.equal(A.clipIdOf({ id: 'abc' }), 'abc');
  assert.equal(A.clipIdOf(' xyz '), 'xyz');
  assert.equal(A.clipIdOf({ clipId: 'q1' }), 'q1');
  assert.equal(A.clipIdOf(null), '');
});

await check('downloadClipAudio: info → decrypt → mp3 من غير أي توكن', async () => {
  const calls = [];
  const impl = {
    clipInfo: async (id) => { calls.push('info:' + id); return { title: 't', media_urls: [{ url: 'https://cdn/x.m4a' }] }; },
    decryptClip: async (id, url) => { calls.push('decrypt:' + id + ':' + url); return Buffer.alloc(9000, 3); },
  };
  const out = await A.downloadClipAudio('03e1569f', { impl, bitrate: '96k', convert: async (buf) => Buffer.concat([buf, Buffer.from('MP3')]) });
  assert.deepEqual(calls, ['info:03e1569f', 'decrypt:03e1569f:https://cdn/x.m4a']);
  assert.ok(out.buf.length > 0, 'مفيش mp3');
  assert.equal(out.info.title, 't');
});

await check('downloadClipAudio: من غير معرّف → خطأ واضح', async () => {
  await assert.rejects(() => A.downloadClipAudio({}, { impl: {} }), (e) => e.code === 'no-clip-id');
});

await check('deliverClip بيستخدم فك التشفير ويرجّع via=decrypt', async () => {
  const downloader = async (clip) => ({ buf: Buffer.alloc(2500, 1), info: { title: 'x' } });
  const out = await S.deliverClip({ id: 'c1' }, { env, fetchImpl: async () => { throw new Error('no net'); }, downloader });
  assert.equal(out.via, 'decrypt');
  assert.equal(out.buf.length, 2500);
});


/* ===== المخزون والـendpoint الإداري ===== */
await check('upsertAccount بيضيف ويحدّث على الإيميل', async () => {
  ST._reset();
  const a = ST.upsertAccount({ email: 'x@y.com', session: 'tok1', device_id: 'd1' });
  assert.equal(a.ok, true);
  const b = ST.upsertAccount({ email: 'x@y.com', session: 'tok2' });
  assert.equal(b.ok, true);
  const pool = ST.listAccounts({});
  assert.equal(pool.length, 1);
  assert.equal(pool[0].token, 'tok2');
  assert.equal(pool[0].deviceId, 'd1', 'الجهاز القديم ضاع');
});

await check('من غير email أو session → مرفوض', () => {
  ST._reset();
  assert.equal(ST.upsertAccount({ email: 'a@b.c' }).ok, false);
  assert.equal(ST.upsertAccount({ session: 't' }).ok, false);
});

await check('الـendpoint: سر غلط أو مش متظبط → 404', async () => {
  const mk = (headers, body) => ({ method: 'POST', headers, on: (ev, fn) => { if (ev === 'data') fn(Buffer.from(body)); if (ev === 'end') fn(); } });
  const res = () => ({ code: 0, body: '', writeHead(c) { this.code = c; }, end(b) { this.body = String(b || ''); } });
  const r1 = res(); await AD.sunoAdminRoute(mk({ 'x-suno-key': 'nope' }, '{}'), r1); assert.equal(r1.code, 404);
  process.env.SUNO_ADMIN_KEY = '';
  const r2 = res(); await AD.sunoAdminRoute(mk({}, '{}'), r2); assert.equal(r2.code, 404);
});

await check('الـendpoint: سر صح → الحساب بيتضاف', async () => {
  ST._reset();
  process.env.SUNO_ADMIN_KEY = 'k'.repeat(64);
  const body = JSON.stringify({ email: 'z@z.com', session: 'sess-1', device_id: 'dev-9' });
  const req = { method: 'POST', headers: { 'x-suno-key': 'k'.repeat(64) }, on: (ev, fn) => { if (ev === 'data') fn(Buffer.from(body)); if (ev === 'end') fn(); } };
  const r = { code: 0, body: '', writeHead(c) { this.code = c; }, end(b) { this.body = String(b || ''); } };
  await AD.sunoAdminRoute(req, r);
  assert.equal(r.code, 200);
  assert.ok(/ok/.test(r.body));
  const pool = ST.listAccounts({});
  assert.equal(pool.length, 1);
  assert.equal(pool[0].email, 'z@z.com');
  delete process.env.SUNO_ADMIN_KEY;
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
