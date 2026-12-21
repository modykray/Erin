/* حارس البوتات الفرعية + قفل المخزن: التستات دي بتستخدم سوكتات وهمية، فبتثبت
   السلوك (إمتى بيعيد الاتصال وإمتى بيسكت) من غير أي اتصال حقيقي. */
import assert from 'node:assert';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const W = await import('../lib/sub_watch.js');
const L = await import('../lib/store_lock.js');

const okSock = (id = 'pong-1') => ({ user: { id: '2010@s.whatsapp.net' }, ws: { isClosed: false }, query: async () => ({ attrs: { id } }) });
const hungSock = () => ({ user: { id: 'x' }, ws: { isClosed: false }, query: () => new Promise(() => {}) });
const throwSock = () => ({ user: { id: 'x' }, ws: { isClosed: false }, query: async () => { throw new Error('socket closed'); } });

/* ١) الفحص الحقيقي بيفرّق بين سوكت شغال وسوكت ميت */
await check('probe: no sock / no user / closed ws / pong / timeout / throw', async () => {
  assert.equal((await W.probeSock(null)).why, 'no-sock');
  assert.equal((await W.probeSock({})).why, 'no-user');
  assert.equal((await W.probeSock({ user: { id: 'x' }, ws: { isClosed: true } })).why, 'ws-closed');
  const good = await W.probeSock(okSock('abc'));
  assert.ok(good.ok && good.id === 'abc', JSON.stringify(good));
  const hung = await W.probeSock(hungSock(), 50);
  assert.equal(hung.ok, false);
  assert.equal(hung.why, 'probe-timeout');
  const bad = await W.probeSock(throwSock(), 50);
  assert.equal(bad.ok, false);
  assert.equal(bad.why, 'socket closed');
});

/* ٢) في رسائل بتمر → مفيش probe ومفيش أي تدخل */
await check('flowing socket is left alone', async () => {
  let probes = 0;
  const bot = { sock: okSock(), restart: async () => {} };
  const w = W.startSubWatch({ list: () => ['u1'], getBot: () => bot, intervalMs: 1e9, probe: async (s) => { probes++; return { ok: true }; } });
  w.touch('u1', 'in');
  const r = await w.tick();
  w.stop();
  assert.equal(probes, 0, 'probed a socket that is clearly alive');
  assert.equal(r[0].action, 'flowing');
});

/* ٣) probe فشل مرتين ورا بعض → إعادة اتصال + تحقق ناجح */
await check('two failed probes recover the bot with the same session', async () => {
  let restarts = 0;
  let alive = false;
  const bot = { sock: okSock(), restart: async () => { restarts++; alive = true; bot.sock = okSock(); } };
  const w = W.startSubWatch({ list: () => ['u1'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: alive }), verifyMs: 3000, recoverGapMs: 0 });
  /* رسالة قديمة: الفحص بيمشي */
  w.touch('u1', 'in');
  w.state.get('u1').inbound = Date.now() - 3600_000;
  const a = await w.tick();
  assert.equal(a[0].action, 'probe-fail', JSON.stringify(a));
  assert.equal(restarts, 0, 'restarted after one failure');
  const b = await w.tick();
  w.stop();
  assert.equal(restarts, 1, 'no restart after two failures');
  assert.ok(['recovered', 'recover-tried'].includes(b[0].action), JSON.stringify(b));
  assert.equal(w.state.get('u1').fails, 0, 'fail counter not reset after recovery');
});

/* ٤) سوكت ميت شكليًا (مفيش user) → إعادة اتصال فورًا، مش بعد فحصين */
await check('dead socket is recovered immediately', async () => {
  let restarts = 0;
  const bot = { sock: null, restart: async () => { restarts++; } };
  const w = W.startSubWatch({ list: () => ['u1'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: false }), verifyMs: 200, recoverGapMs: 0 });
  const r = await w.tick();
  w.stop();
  assert.equal(restarts, 1, 'dead socket not restarted');
  assert.ok(['recover-tried', 'recovered'].includes(r[0].action), JSON.stringify(r));
});

/* ٥) مفيش محاولتين ورا بعض في نفس اللحظة (الفاصل محترم) */
await check('recover gap is respected', async () => {
  let restarts = 0;
  const bot = { sock: null, restart: async () => { restarts++; } };
  const w = W.startSubWatch({ list: () => ['u1'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: false }), verifyMs: 100, recoverGapMs: 60000 });
  await w.tick();
  await w.tick();
  w.stop();
  assert.equal(restarts, 1, 'restarted twice inside the gap');
});

/* ٦) المحاولات خلصت → reload (آخر حل من غير ربط جديد) */
await check('reload is the last resort after repeated misses', async () => {
  const reloaded = [];
  const bot = { sock: null, restart: async () => {} };
  const w = W.startSubWatch({ list: () => ['u1'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: false }), verifyMs: 50, recoverGapMs: 0, maxRecover: 1, reload: async (uid) => { reloaded.push(uid); } });
  await w.tick();
  w.stop();
  assert.deepEqual(reloaded, ['u1']);
});

/* ٧) قفل المخزن: فاضي → بياخده؛ حديث لحد تاني → بيستنى ويفشل؛ قديم → بياخده */
await check('store lock: free, held, stale takeover, release', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'erin-lock-'));
  const a = L.makeStoreLock({ dir, staleMs: 3000 });
  const got = await a.acquire({ waitMs: 100 });
  assert.ok(got.ok, 'fresh dir lock not acquired');
  assert.ok(existsSync(join(dir, '.erin.lock')));

  /* قفل حديث من مضيف تاني = حد شغال: مفيش أخذ */
  writeFileSync(join(dir, '.erin.lock'), JSON.stringify({ pid: 999999, host: 'other-host', at: Date.now() }));
  const b = L.makeStoreLock({ dir, staleMs: 3000 });
  const busy = await b.acquire({ waitMs: 200, stepMs: 50 });
  assert.equal(busy.ok, false, 'took a lock that another live process holds');
  assert.ok(busy.holder && busy.holder.host === 'other-host');

  /* نفس القفل بس قديم = صاحبه مات: بناخده */
  writeFileSync(join(dir, '.erin.lock'), JSON.stringify({ pid: 999999, host: 'other-host', at: Date.now() - 60000 }));
  const c = L.makeStoreLock({ dir, staleMs: 3000 });
  const taken = await c.acquire({ waitMs: 200, stepMs: 50 });
  assert.ok(taken.ok && taken.tookOver, 'stale lock not taken over');
  c.release();
  assert.ok(!existsSync(join(dir, '.erin.lock')), 'lock file left behind after release');
  a.release();
});

/* ٨) الحارس متوصل فعلاً في sub.js: load وبعده start، والرسائل بتسجل حياة */
await check('sub.js wires the watch and the lock', () => {
  const src = readFileSync('sub.js', 'utf8');
  assert.ok(/startSubWatch\(\{/.test(src), 'watch not started');
  assert.ok(/makeStoreLock\(\{ dir: storeDir\(\)/.test(src), 'store lock not acquired');
  assert.ok(/subWatch\?\.touch\(uid, 'in'\)/.test(src), 'inbound not tracked');
  assert.ok(/subWatch\?\.touch\(uid, 'out'\)/.test(src), 'outbound not tracked');
  const iLock = src.indexOf('makeStoreLock');
  const iBots = src.indexOf('new SubBots(');
  assert.ok(iLock > 0 && iLock < iBots, 'lock must be taken before the store is opened');
});


/* ٩) سوكت حي وهادي (مفيش رسايل) → مانلمسوش. ده كان باج: قفلنا سوكتات سليمة
   لمجرد إنها ماسمعتش رسالة، وده اللي عمل churn على أرقام شغالة. */
await check('a healthy but quiet socket is left alone', async () => {
  let restarts = 0;
  const bots = {
    a: { sock: okSock(), connected: true, restart: async () => {} },
    b: { sock: okSock(), connected: true, restart: async () => { restarts++; } },
  };
  const w = W.startSubWatch({
    list: () => ['a', 'b'], getBot: (u) => bots[u], intervalMs: 1e9,
    probe: async () => ({ ok: true }), silentMs: 0, silentRounds: 1, flowOkMs: 60000,
    verifyMs: 200, recoverGapMs: 0,
  });
  w.touch('a', 'in');
  await w.tick(); await w.tick(); await w.tick();
  w.stop();
  assert.equal(restarts, 0, 'a quiet socket that answers ping must not be reconnected');
});

/* ٩ج) قطع ٥٠٠ → مفيش لمس لمهلة كاملة، وبعدها يتصرف */
await check('a 500 close is left to the library for the cooldown, then handled', async () => {
  let clock = 1_000_000;
  const nowFn = () => clock;
  let restarts = 0;
  const bot = { sock: null, connected: false, restart: async () => { restarts++; } };
  const w = W.startSubWatch({
    list: () => ['u'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: false }),
    now: nowFn, verifyMs: 0, recoverGapMs: 0, cooldownMs: 90000, failsBefore: 1, staggerMs: 0,
    reasonOf: () => ({ code: 500, raw: 'Stream Errored (ack)' }),
  });
  const r1 = await w.tick();
  assert.equal(r1[0].action, 'hold', 'must not touch the socket inside the cooldown');
  clock += 60000;
  const r2 = await w.tick();
  assert.equal(r2[0].action, 'hold', 'cooldown must last the full window');
  clock += 40000;
  const r3 = await w.tick();
  assert.notEqual(r3[0].action, 'hold', 'after the cooldown it must act');
  assert.equal(restarts, 1, 'expected one reconnect attempt after the cooldown');
  w.stop();
});

/* ٩ب) سوكت اتصل حالًا ومسمعش حاجة → مش «ساكت»، مانلمسوش */
await check('a freshly connected socket is not treated as silent', async () => {
  let restarts = 0;
  const bots = { a: { sock: okSock(), restart: async () => {} }, b: { sock: okSock(), restart: async () => { restarts++; } } };
  const w = W.startSubWatch({ list: () => ['a', 'b'], getBot: (u) => bots[u], intervalMs: 1e9, probe: async () => ({ ok: true }), silentMs: 60000, silentRounds: 1, verifyMs: 300, recoverGapMs: 0 });
  w.touch('a', 'in');
  await w.tick(); await w.tick();
  w.stop();
  assert.equal(restarts, 0, 'reconnected a socket that had only just connected');
});

/* ١٠) سوكت لوحده ساكت (مفيش أخ شغال) → مانلمسوش، ده هدوء طبيعي */
await check('lone silent socket is left alone', async () => {
  let restarts = 0;
  const bot = { sock: okSock(), restart: async () => { restarts++; } };
  const w = W.startSubWatch({ list: () => ['solo'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: true }), silentMs: 1, silentRounds: 1, verifyMs: 500, recoverGapMs: 0 });
  await w.tick(); await w.tick();
  w.stop();
  assert.equal(restarts, 0, 'reconnected an idle socket with no active sibling');
});


/* ١١) الفاصل بيتضاعف، وبعد سقف المحاولات بيقف خالص (حماية الرقم من الحظر) */
await check('reconnect gaps escalate and then stop at the cap', async () => {
  let clock = 1_000_000;
  const nowFn = () => clock;
  let restarts = 0;
  const bot = { sock: null, restart: async () => { restarts++; } };
  const w = W.startSubWatch({
    list: () => ['u'], getBot: () => bot, intervalMs: 1e9,
    probe: async () => ({ ok: false }), now: nowFn, verifyMs: 0,
    recoverGapMs: 1000, maxRecoverGapMs: 8000, recoverCap: 3, failsBefore: 1, staggerMs: 0,
  });
  await w.tick();                      // محاولة ١
  await w.tick();                      // لسه في الفاصل
  clock += 1000; await w.tick();       // محاولة ٢ (الفاصل بقى ٢٠٠٠)
  clock += 1000; await w.tick();       // لسه في الفاصل الجديد
  clock += 1000; await w.tick();       // محاولة ٣ (الفاصل بقى ٤٠٠٠)
  clock += 4000; await w.tick();       // السقف: مفيش محاولة رابعة
  clock += 60000; await w.tick();
  w.stop();
  assert.equal(restarts, 3, 'expected exactly 3 attempts, got ' + restarts);
  const st = w.state.get('u');
  assert.equal(st.gaveUp, true, 'watch never gave up');
});

/* ١٢) سبب القطع بيتقرا قبل أي إغلاق قسري */
await check('the disconnect reason is read before the forced close', async () => {
  let seen = null;
  const bot = { sock: null, restart: async () => {} };
  const w = W.startSubWatch({
    list: () => ['u'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: false }),
    verifyMs: 0, recoverGapMs: 0, recoverCap: 5, failsBefore: 1, staggerMs: 0,
    reasonOf: (uid) => { seen = uid; return { code: 428, raw: 'Connection Terminated' }; },
  });
  await w.tick();
  w.stop();
  assert.equal(seen, 'u', 'reasonOf was never called');
});


/* ١٣) سوكت أخد ٥٠٠ وبيرد على ping بس مفيش inbound → يتعامل كأنه ميت بعد المهلة */
await check('a socket that took a 500 and got no inbound is treated as dead', async () => {
  let clock = 1_000_000;
  let restarts = 0;
  const bot = { sock: okSock(), connected: true, restart: async () => { restarts++; } };
  const w = W.startSubWatch({
    list: () => ['u'], getBot: () => bot, intervalMs: 1e9, probe: async () => ({ ok: true }),
    now: () => clock, verifyMs: 0, recoverGapMs: 0, staggerMs: 0, cooldownMs: 90000,
    after500GraceMs: 300000, failsBefore: 2,
    reasonOf: () => ({ code: 500, raw: 'Stream Errored (ack)' }),
  });
  await w.tick();                    // يسجّل وقت الـ٥٠٠
  clock += 60000; await w.tick();    // لسه داخل المهلة
  assert.equal(restarts, 0, 'acted before the grace window');
  clock += 300000; await w.tick();   // عدّت المهلة ومفيش inbound → يتعامل كأنه ميت
  assert.equal(restarts, 1, 'deaf socket after a 500 was never recovered');
  w.stop();
});

/* ١٤) الرقم الأساسي: سقوطه لازم يطلع بسطر [ERIN-MAIN] لوحده، مش مدفون في سطور البوتات */
await check('main number failure is logged on its own line', async () => {
  const lines = [];
  const orig = console.log;
  console.log = (...a) => { lines.push(a.join(' ')); };
  try {
    const mainBot = { sock: { user: { id: '201554302724:3@s.whatsapp.net' }, ws: { isClosed: false } }, connected: false, restart: async () => {} };
    const otherBot = { sock: { user: { id: '201118967793:2@s.whatsapp.net' }, ws: { isClosed: false } }, connected: false, restart: async () => {} };
    const bots = { 'main-uid': mainBot, 'sub-uid': otherBot };
    const w = W.startSubWatch({
      list: () => ['main-uid', 'sub-uid'], getBot: (u) => bots[u], intervalMs: 1e9,
      probe: async () => ({ ok: true }), verifyMs: 0, recoverGapMs: 0, staggerMs: 0, failsBefore: 2,
    });
    await w.tick();
    w.stop();
  } finally { console.log = orig; }
  const mainLines = lines.filter((l) => l.startsWith('[ERIN-MAIN]'));
  assert.ok(mainLines.length >= 1, 'no [ERIN-MAIN] line at all');
  assert.ok(mainLines.some((l) => l.includes('down') || l.includes('recovering')), mainLines.join(' | '));
  assert.ok(!mainLines.some((l) => l.includes('sub-uid')), 'sub bot leaked into the main line');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
