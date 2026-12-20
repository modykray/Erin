/* موقع التنصيب: الأرقام، الحدود، كود الربط، لينك اللوحة، وقفل بوت واحد.
   الاختبار محلي بالكامل: بوتات فرعية وهمية، من غير شبكة ومن غير واتساب. */
import assert from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';

const dir = mkdtempSync(join(tmpdir(), 'erin-install-'));
process.env.DATA_DIR = dir;
process.env.TEST_BASE = 'https://example.test';
process.env.SUB_IP_PER_HOUR = '5';
process.env.SUB_NUM_COOLDOWN_MS = '60000';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const I = await import('../lib/install_web.js');

/* بوتات فرعية وهمية: add بيرجع uid وبعدها بيبعت 'pair' */
const makeSubs = ({ failAdd = false } = {}) => {
  const bus = new EventEmitter();
  const added = [];
  const removed = [];
  bus.add = async (num) => {
    if (failAdd) throw new Error('add failed');
    const uid = 'U' + num;
    added.push(num);
    setTimeout(() => bus.emit('pair', uid, 'ABCD1234'), 30);
    return uid;
  };
  bus.removeByPhone = async (num) => { removed.push(num); return true; };
  bus.list = () => added.map((n) => ({ uid: 'U' + n, phone: n }));
  bus.get = (uid) => ({ sock: { user: { id: uid + '@s.whatsapp.net' } } });
  bus.added = added;
  bus.removed = removed;
  return bus;
};

await check('تطبيع الأرقام', () => {
  assert.equal(I.normalizeNumber('201012345678'), '201012345678');
  assert.equal(I.normalizeNumber('+20 101 234 5678'), '201012345678');
  assert.equal(I.normalizeNumber('00201012345678'), '201012345678');
  assert.equal(I.normalizeNumber('01012345678'), '201012345678');
  assert.equal(I.normalizeNumber('12345'), null);
  assert.equal(I.normalizeNumber('abcdefghij'), null);
  assert.equal(I.normalizeNumber(''), null);
});

await check('مفيش سقف: الصفحة بتفضل مفتوحة مهما كان العدد', () => {
  const info = I.publicInfo();
  assert.equal(info.open, true);
  assert.equal(info.off, false);
  assert.equal('cap' in info, false);
});

await check('مفتاح الإيقاف بيقفل الاستقبال فورًا', async () => {
  global.subBots = makeSubs();
  I.setOff(true);
  assert.equal(I.publicInfo().open, false);
  const r = await I.startInstall({ number: '201011112222', ip: '1.1.1.1' });
  assert.equal(r.error, 'off');
  I.setOff(false);
  assert.equal(I.publicInfo().open, true);
});

await check('كود الربط بيوصل وبعدها اللوحة', async () => {
  const subs = makeSubs();
  global.subBots = subs;
  const r = await I.startInstall({ number: '201011112222', ip: '2.2.2.2' });
  assert.ok(r.sid, 'sid');
  assert.equal(r.code, 'ABCD1234');
  assert.deepEqual(subs.added, ['201011112222']);
  const st = I.installStatus(r.sid);
  assert.equal(st.state, 'code');
  /* الربط بيتم */
  subs.emit('ready', 'U201011112222');
  const st2 = I.installStatus(r.sid);
  assert.equal(st2.state, 'ready');
  assert.ok(st2.panel && st2.panel.startsWith('https://example.test/panel?t='), 'panel link: ' + st2.panel);
});

await check('الرقم مش بياخد كودين ورا بعض', async () => {
  const subs = makeSubs();
  global.subBots = subs;
  const first = await I.startInstall({ number: '201055556666', ip: '3.3.3.3' });
  assert.ok(first.sid);
  const again = await I.startInstall({ number: '201055556666', ip: '3.3.3.3' });
  assert.equal(again.error, 'num_wait');
  assert.ok(again.waitSec > 0);
});

await check('rate limit لكل IP', async () => {
  const subs = makeSubs();
  global.subBots = subs;
  const ip = '4.4.4.4';
  let last = null;
  for (let i = 0; i < 6; i++) last = await I.startInstall({ number: '2010999000' + i, ip });
  assert.equal(last.error, 'ip_limit');
});

await check('رقم غلط بيترفض قبل أي حاجة', async () => {
  global.subBots = makeSubs();
  const r = await I.startInstall({ number: '12', ip: '5.5.5.5' });
  assert.equal(r.error, 'bad_number');
});

await check('لو نظام البوتات الفرعية مش موجود', async () => {
  global.subBots = null;
  const r = await I.startInstall({ number: '201077778888', ip: '6.6.6.6' });
  assert.equal(r.error, 'no_sub');
});

await check('قفل بوت فرعي واحد فورًا', async () => {
  const subs = makeSubs();
  global.subBots = subs;
  const r = await I.closeSub('+201011112222');
  assert.equal(r.ok, true);
  assert.deepEqual(subs.removed, ['201011112222']);
  const bad = await I.closeSub('');
  assert.equal(bad.ok, false);
});

await check('العزل: التنصيب بيستخدم subBots بس', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../lib/install_web.js', import.meta.url), 'utf8');
  assert.ok(!/client\s*\.\s*sock/.test(src), 'must not touch the main session socket');
  assert.ok(!/\.sock\b/.test(src.replace(/global\.subBots/g, '')), 'no direct sock use');
  assert.ok(/sub\.add\(/.test(src) && src.includes('global.subBots'), 'uses subBots.add only');
  assert.ok(src.includes("issueToken(num, 'own')"), 'panel token must be own-scoped');
});

await check('طلب الحذف بيتسجل ويظهر للمالك', () => {
  const r = I.requestRemoval({ number: '+201011112222', ip: '8.8.8.8' });
  assert.equal(r.ok, true);
  assert.ok(!JSON.stringify(r).includes('201011112222'), 'الرقم بيرجع مقنّع');
  const list = I.pendingRemovals();
  assert.equal(list.length, 1);
  assert.ok(!JSON.stringify(list).includes('201011112222'));
});

await check('الحذف الفعلي بيمسح الجلسة ومجلداتها', async () => {
  const { mkdirSync, existsSync } = await import('node:fs');
  const sub = join(dir, 'sub', 'U201011112222');
  mkdirSync(sub, { recursive: true });
  assert.ok(existsSync(sub));
  const subs = makeSubs();
  global.subBots = subs;
  const r = await I.purgeSub('201011112222');
  assert.equal(r.ok, true);
  assert.ok(r.dirs >= 1);
  assert.equal(existsSync(sub), false);
  assert.equal(I.pendingRemovals().length, 0);
});

/* ===== الراوتر ===== */
I.installInstallSite();
const route = global.webRoutes.find((r) => r.prefix === '/install');
const mkReq = (method, bodyObj, headers = {}) => {
  const req = new EventEmitter();
  req.method = method;
  req.headers = { host: 'example.test', ...headers };
  req.socket = { remoteAddress: '7.7.7.7' };
  req.destroy = () => {};
  process.nextTick(() => {
    if (bodyObj !== undefined) req.emit('data', Buffer.from(JSON.stringify(bodyObj)));
    req.emit('end');
  });
  return req;
};
const mkRes = () => {
  const out = { code: 0, headers: {}, body: '' };
  const res = {
    writeHead(c, h) { out.code = c; Object.assign(out.headers, h || {}); return res; },
    setHeader(k, v) { out.headers[String(k).toLowerCase()] = v; },
    end(b) { out.body = b === undefined ? '' : String(b); },
  };
  return { res, out };
};
const hit = async (method, path, opts = {}) => {
  const { res, out } = mkRes();
  await route.handler(mkReq(method, opts.body, opts.headers || {}), res, new URL('https://example.test' + path));
  return out;
};

await check('صفحة التنصيب بتتسلم', async () => {
  const out = await hit('GET', '/install');
  assert.equal(out.code, 200);
  assert.ok(out.body.includes('تنصيب بوت إيرن'));
  assert.ok(out.headers['content-security-policy']);
  assert.ok(out.body.includes('بيتحوّل لبوت على سيرفرنا'), 'لازم يقول بصراحة إن الرقم بيتحول لبوت على سيرفرنا');
});

await check('info بيرجع الحالة من غير أي بيانات حساسة', async () => {
  global.subBots = makeSubs();
  const out = await hit('GET', '/install/api/info');
  assert.equal(out.code, 200);
  const d = JSON.parse(out.body);
  assert.equal(d.open, true);
  assert.equal(JSON.stringify(d).includes('2010'), false);
});

await check('start + status من الـ API', async () => {
  const subs = makeSubs();
  global.subBots = subs;
  const out = await hit('POST', '/install/api/start', { body: { number: '201033344444' }, headers: { origin: 'https://example.test' } });
  assert.equal(out.code, 200);
  const d = JSON.parse(out.body);
  assert.ok(d.sid);
  assert.equal(d.code, 'ABCD1234');
  const st = await hit('GET', '/install/api/status?sid=' + d.sid);
  assert.equal(st.code, 200);
  assert.equal(JSON.parse(st.body).state, 'code');
});

await check('start من أوريجين تاني بيترفض', async () => {
  const out = await hit('POST', '/install/api/start', { body: { number: '201033344444' }, headers: { origin: 'https://evil.example' } });
  assert.equal(out.code, 403);
});

await check('مسار طلب الحذف من الصفحة', async () => {
  const out = await hit('POST', '/install/api/remove', { body: { number: '201066677777' }, headers: { origin: 'https://example.test' } });
  assert.equal(out.code, 200);
  const d = JSON.parse(out.body);
  assert.equal(d.ok, true);
  const bad = await hit('POST', '/install/api/remove', { body: { number: 'x' } });
  assert.equal(bad.code, 400);
});

await check('sid مش معروف = 404', async () => {
  const out = await hit('GET', '/install/api/status?sid=nope');
  assert.equal(out.code, 404);
});

await check('كود الربط اللي بييجي قبل ما add ترجّع الـuid مبيضيعش (سباق)', async () => {
  const bus = new EventEmitter();
  const added = [];
  bus.add = async (num) => {
    const uid = 'E' + num;
    added.push(num);
    bus.emit('pair', uid, 'EARLY999');   /* قبل الـreturn — زي meowsab */
    return uid;
  };
  bus.list = () => added.map((n) => ({ uid: 'E' + n, phone: n }));
  bus.get = () => ({ sock: null });
  global.subBots = bus;
  const r = await I.startInstall({ number: '201077788888', ip: '5.5.5.5' });
  assert.ok(r.sid, 'sid');
  assert.equal(r.code, 'EARLY999', 'code=' + JSON.stringify(r));
  const st = I.installStatus(r.sid);
  assert.equal(st.code, 'EARLY999');
  assert.equal(st.state, 'code');
});

await check('كود بيوصل بعد الرد: status بيرجّعه بدل ما يفضل فاضي', async () => {
  const bus = new EventEmitter();
  const added = [];
  bus.add = async (num) => { const uid = 'L' + num; added.push(num); return uid; };
  bus.list = () => added.map((n) => ({ uid: 'L' + n, phone: n }));
  bus.get = () => ({ sock: null });
  global.subBots = bus;
  const r = await I.startInstall({ number: '201099900000', ip: '6.6.6.6', waitMs: 1200 });
  assert.ok(r.sid, 'sid');
  assert.equal(r.code, null);
  bus.emit('pair', 'L201099900000', 'LATE1234');
  const st = I.installStatus(r.sid);
  assert.equal(st.code, 'LATE1234');
  assert.equal(st.state, 'code');
});

await check('رقم مربوط وشغّال: مفيش كود جديد (حماية من جهاز تاني على نفس الرقم)', async () => {
  const bus = new EventEmitter();
  const added = [];
  bus.add = async (num) => { const uid = 'Z' + num; added.push(num); return uid; };
  bus.list = () => [{ uid: 'Zlive', phone: '201012345678', connected: true }];
  bus.get = () => ({ sock: null });
  global.subBots = bus;
  const r = await I.startInstall({ number: '201012345678', ip: '9.9.9.9' });
  assert.equal(r.error, 'already_live', JSON.stringify(r));
  assert.deepEqual(added, [], 'فتح pairing لرقم شغّال');
});

await check('sub.js بيركّب الموقع وأمر المالك موجود', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const sub = readFileSync(new URL('../sub.js', import.meta.url), 'utf8');
  assert.ok(sub.includes('installInstallSite'));
  assert.ok(existsSync(new URL('../plugins/owner/install_site.js', import.meta.url)));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
