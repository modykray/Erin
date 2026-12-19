/* بوت تليجرام للتنصيب: التدفق، الكارت، الحدود، منع التكرار، الطابور، إشعار القفل.
   كله بمحاكي Bot API و subBots وهمي — مفيش أي شبكة ولا أي رسالة حقيقية. */
import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import { readFileSync, rmSync } from 'node:fs';
import { createStore } from '../lib/tg_install/store.js';
import { createInstaller, validPhone, normalizePhone } from '../lib/tg_install/index.js';
import * as cards from '../lib/tg_install/cards.js';

let pass = 0;
const fails = [];
const check = async (name, fn) => {
  try { await fn(); pass++; } catch (e) { fails.push(`${name} — ${e.message}`); }
};

const STORE = '/tmp/erin_tg_install_test.json';
const freshStore = () => { try { rmSync(STORE); } catch {} return createStore({ file: STORE }); };

const fakeApi = () => {
  const sent = [];
  const answers = [];
  return {
    sent,
    answers,
    sendMessage: async (chat_id, text, extra = {}) => { sent.push({ chat_id, text, extra }); return { ok: true, result: { message_id: sent.length } }; },
    answerCallbackQuery: async (id, text) => { answers.push({ id, text }); return { ok: true }; },
    editMessageText: async () => ({ ok: true }),
    call: async () => ({ ok: true, result: true }),
  };
};

const fakeSubs = ({ slow = 0, existing = null } = {}) => {
  const sub = new EventEmitter();
  let active = 0;
  let maxActive = 0;
  sub.maxActive = () => maxActive;
  sub.add = async (phone) => {
    active += 1; maxActive = Math.max(maxActive, active);
    const uid = 'uid-' + phone;
    if (slow) await new Promise((r) => setTimeout(r, slow));
    active -= 1;
    setTimeout(() => sub.emit('pair', uid, 'CODE' + phone.slice(-4)), 2);
    return uid;
  };
  sub.getByPhone = () => existing;
  sub.removed = [];
  sub.removeByPhone = async (p) => { sub.removed.push(p); return true; };
  sub.get = () => undefined;
  return sub;
};

const msg = (phone, id = 777) => ({ chat: { id: 555 }, from: { id, first_name: 'مودي' }, text: String(phone) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- ١) التحقق من الرقم ---------- */
await check('validPhone: يقبل رقم دولي ويرفض القصير ورقم البوت نفسه', () => {
  assert.equal(normalizePhone('+20 101-234-5678'), '201012345678');
  assert.ok(validPhone('201012345678'));
  assert.ok(!validPhone('12345'));
  assert.ok(!validPhone('201012345678', '201012345678'));
  assert.ok(!validPhone('abcdefgh'));
});

/* ---------- ٢) الكروت ---------- */
await check('كارت الكود فيه الرقم والكود وزرار نسخ (copy_text) وخطوات 1..5', () => {
  const t = cards.pairText({ phone: '201012345678', code: 'ABCD1234' });
  assert.ok(t.includes('201012345678') && t.includes('ABCD1234'));
  assert.ok(t.includes('الأجهزة المرتبطة') && t.includes('ربط جهاز') && t.includes('1️⃣') && t.includes('5️⃣'));
  const kb = cards.pairKeyboard({ code: 'ABCD1234' });
  const flat = JSON.stringify(kb);
  assert.ok(flat.includes('copy_text') && flat.includes('ABCD1234'), 'مفيش زرار نسخ');
  assert.ok(flat.includes('شرح التنصيب بالفيديو') && flat.includes('"video"'), 'مفيش زرار الفيديو');
});

await check('مفيش أي براندنج تاني في الكروت (لا ZINKS ولا غيره)', () => {
  const src = readFileSync('lib/tg_install/cards.js', 'utf8').toUpperCase();
  for (const bad of ['ZINKS', 'ZINKSBOT', 'ZINKS OR MORNING']) assert.ok(!src.includes(bad), 'لقيت ' + bad);
});

await check('كارت SESSION CLOSED فيه الرقم والزرارين', () => {
  const t = cards.closedText({ phone: '201012345678' });
  assert.ok(t.includes('SESSION CLOSED') && t.includes('201012345678') && t.includes('لم تتأثر'));
  const flat = JSON.stringify(cards.closedKeyboard());
  assert.ok(flat.includes('ربط حساب جديد') && flat.includes('حساباتي'));
});

/* ---------- ٣) التخزين ---------- */
await check('التخزين: عدّاد اليوم، ملكية الرقم، الحالة، البحث بالـuid', () => {
  const s = freshStore();
  const ts = Date.parse('2026-12-18T12:00:00Z');
  s.addAttempt(7, ts); s.addAttempt(7, ts + 1000);
  assert.equal(s.attemptsInLastHour(7, ts + 2000), 2);
  assert.equal(s.attemptsInLastHour(7, ts + 3700_000), 0);
  s.bumpDay(ts);
  assert.equal(s.dayCount(ts), 1);
  s.addInstall(7, { phone: '201012345678', uid: 'uid-1', at: ts });
  assert.equal(s.byPhone('201012345678').tgId, '7');
  s.setState(7, '201012345678', 'connected');
  assert.equal(s.byUid('uid-1').install.state, 'connected');
  assert.equal(s.installs(7).length, 1);
  assert.ok(!s.byPhone('201000000000'));
});

/* ---------- ٤) التدفق الكامل ---------- */
await check('التدفق: رقم → كارت الكود → ready → رسالة نجاح + أوامر + حالة متصل', async () => {
  const api = fakeApi();
  const sub = fakeSubs();
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0, pairWaitMs: 40, pairTimeoutMs: 500 } });

  const p = ins.handleMessage(msg('201012345678'));
  await sleep(10);
  assert.equal(api.sent.length, 1, 'الكارت ما اتبعتش');
  assert.ok(api.sent[0].text.includes('201012345678') && api.sent[0].text.includes('CODE5678'));
  assert.ok(JSON.stringify(api.sent[0].extra).includes('copy_text'));

  sub.emit('ready', 'uid-201012345678');
  await p;
  await sleep(10);
  const last = api.sent[api.sent.length - 1];
  assert.ok(last.text.includes('تم الاتصال بنجاح') && last.text.includes('.منيو'));
  assert.equal(store.byPhone('201012345678').install.state, 'connected');
});

await check('منع نفس الرقم مرتين: الرقم المتسطب بيرفض من غير ما يبعت كارت', async () => {
  const api = fakeApi();
  const sub = fakeSubs({ existing: { id: 'x', connected: true } });
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0 } });
  await ins.handleMessage(msg('201012345678'));
  assert.ok(api.sent.length === 1 && api.sent[0].text.includes('متسطب بالفعل'));
});

await check('رقم متسطب بس الجلسة مقفولة: بيتشال ويتعاد ربطه', async () => {
  const api = fakeApi();
  const sub = fakeSubs({ existing: { id: 'x', connected: false } });
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0, pairWaitMs: 40, pairTimeoutMs: 300 } });
  const p = ins.handleMessage(msg('201012345678'));
  await sleep(10);
  assert.deepEqual(sub.removed, ['201012345678'], 'القديم ما اتشالش');
  assert.ok(api.sent[0].text.includes('CODE5678'), 'كارت الكود ما اتبعتش');
  sub.emit('ready', 'uid-201012345678');
  await p;
  assert.equal(store.byPhone('201012345678').install.state, 'connected');
});

await check('رقم مربوط بحساب تليجرام تاني بيرفض', async () => {
  const api = fakeApi();
  const sub = fakeSubs();
  const store = freshStore();
  store.linkNumber('201012345678', '999');
  store.addInstall('999', { phone: '201012345678', uid: 'uid-9', at: Date.now() });
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0 } });
  await ins.handleMessage(msg('201012345678', 777));
  assert.ok(api.sent[0].text.includes('حساب تليجرام تاني'));
});

/* ---------- ٥) الحدود ---------- */
await check('rate limit: المحاولة الرابعة في الساعة بتترفض برسالة استنى', async () => {
  const api = fakeApi();
  const sub = fakeSubs();
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0, perHour: 3, dailyMax: 99, pairTimeoutMs: 50 } });
  for (let i = 0; i < 4; i++) {
    const p = ins.handleMessage(msg('20155430' + String(2700 + i)));
    await sleep(6);
    sub.emit('ready', 'uid-20155430' + String(2700 + i));
    await p;
  }
  const lastText = api.sent[api.sent.length - 1].text;
  assert.ok(lastText.includes('محاولات في الساعة'), 'آخر رسالة: ' + lastText.slice(0, 120));
});

await check('cooldown: محاولتين ورا بعض بسرعة التانية بتترفض', async () => {
  const api = fakeApi();
  const sub = fakeSubs();
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 60, pairTimeoutMs: 50 } });
  store.addAttempt(777, Date.now());
  await ins.handleMessage(msg('201012345678'));
  assert.ok(api.sent[0].text.includes('ثانية'));
});

await check('سقف يومي: لما اليوم يوصل الحد مفيش تنصيب', async () => {
  const api = fakeApi();
  const sub = fakeSubs();
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0, dailyMax: 2 } });
  store.bumpDay(Date.now()); store.bumpDay(Date.now());
  await ins.handleMessage(msg('201012345678'));
  assert.ok(api.sent[0].text.includes('النهاردة'));
});

/* ---------- ٦) الطابور ---------- */
await check('الطابور: تنصيبين مع بعض بيتموا واحد ورا التاني', async () => {
  const api = fakeApi();
  const sub = fakeSubs({ slow: 30 });
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0, perHour: 99, pairTimeoutMs: 200 } });
  const a = ins.enqueueInstall({ chatId: 1, tgId: 11, phone: '201554300001' });
  const b = ins.enqueueInstall({ chatId: 2, tgId: 22, phone: '201554300002' });
  await sleep(5);
  sub.emit('ready', 'uid-201554300001');
  await sleep(40);
  sub.emit('ready', 'uid-201554300002');
  const [ra, rb] = await Promise.all([a, b]);
  assert.equal(sub.maxActive(), 1, 'التنصيبات اشتغلت مع بعض');
  assert.ok(ra.ok && rb.ok);
});

/* ---------- ٧) إشعار القفل ---------- */
await check('إشعار القفل: بيتبعت مرة واحدة لصاحب الرقم بالزرارين', async () => {
  const api = fakeApi();
  const sub = fakeSubs();
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0 } });
  store.addInstall(777, { phone: '201012345678', uid: 'uid-1', at: Date.now() });
  store.setState(777, '201012345678', 'connected');
  assert.ok(await ins.notifyClose('uid-1'));
  assert.ok(api.sent[0].text.includes('SESSION CLOSED'));
  assert.ok(JSON.stringify(api.sent[0].extra).includes('حساباتي'));
  assert.equal(await ins.notifyClose('uid-1'), false, 'اتبعت مرتين');
});

await check('زرار الفيديو بيرد "قريبًا" من غير لينك', async () => {
  const api = fakeApi();
  const ins = createInstaller({ api, subBots: fakeSubs(), store: freshStore(), cfg: {} });
  await ins.handleCallback({ id: 'q9', from: { id: 5 }, message: { chat: { id: 5 } }, data: 'video' });
  assert.ok(JSON.stringify(api.answers).includes('قريبًا'), 'مفيش رد قريبًا');
  assert.equal(api.sent.length, 0, 'بعت رسالة زيادة');
});

/* ---------- ٨) الرئيسية وحساباتي ---------- */
await check('/start بيعرض الرئيسية، وحساباتي بتعرض الأرقام وحالتها', async () => {
  const api = fakeApi();
  const store = freshStore();
  const ins = createInstaller({ api, subBots: fakeSubs(), store, cfg: {} });
  await ins.handleMessage({ chat: { id: 9 }, from: { id: 777, first_name: 'م' }, text: '/start' });
  assert.ok(api.sent[0].text.includes('ابعت رقم واتسابك'));
  store.addInstall(777, { phone: '201012345678', uid: 'u1', at: Date.now() });
  store.setState(777, '201012345678', 'closed');
  await ins.handleCallback({ id: 'q1', from: { id: 777 }, message: { chat: { id: 9 } }, data: 'accounts' });
  const last = api.sent[api.sent.length - 1];
  assert.ok(last.text.includes('201012345678') && last.text.includes('مقفول'));
});

/* ---------- ٩) الفصل عن مسار جروب التنصيب ---------- */
await check('مسار تليجرام مالوش علاقة بقاعدة جروب التنصيب', () => {
  const src = readFileSync('lib/tg_install/index.js', 'utf8');
  assert.ok(!/from '.*install_group\.js'/.test(src), 'لسه بيستورد قاعدة الجروب');
  assert.ok(!/isInstallChat\s*\(/.test(src), 'لسه بينادي isInstallChat');
});

/* ---------- ١٠) الجلسة الأساسية مقفولة ---------- */
await check('الجلسة الأساسية مقفولة: بنحاول برضه (البوت الفرعي بيفتح سوكت لوحده)', async () => {
  const api = fakeApi();
  const sub = fakeSubs();
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0, pairWaitMs: 60 }, isMainOnline: () => false });
  const p = ins.handleMessage(msg('201012345678'));
  await sleep(10);
  assert.ok(api.sent[0].text.includes('CODE5678'), 'مفيش محاولة اقتران');
  sub.emit('ready', 'uid-201012345678');
  await p;
  assert.equal(store.byPhone('201012345678').install.state, 'connected');
});

/* ---------- ١١) مفيش كود من واتساب ---------- */
await check('مفيش كود من واتساب: مفيش كارت كود خالص، ورسالة بسبب واضح', async () => {
  const api = fakeApi();
  const sub = new EventEmitter();
  sub.add = async (phone) => { const uid = 'uid-' + phone; setTimeout(() => sub.emit('error', uid, new Error('connection closed')), 2); return uid; };
  sub.getByPhone = () => null;
  sub.get = () => undefined;
  const store = freshStore();
  const ins = createInstaller({ api, subBots: sub, store, cfg: { cooldownSec: 0, pairWaitMs: 60, pairTimeoutMs: 400 } });
  const p = ins.handleMessage(msg('201012345678'));
  await sleep(80);
  const txt = api.sent.map((x) => x.text).join('\n');
  assert.ok(!/copy_text/.test(JSON.stringify(api.sent.map((x) => x.extra))), 'اتبعت كارت كود من غير ما واتساب يطلّعه');
  assert.ok(txt.includes('ماكتملش'), 'مفيش رسالة فشل: ' + txt.slice(0, 120));
  await p;
});

for (const f of fails) console.log('FAIL', f);
console.log(`${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
