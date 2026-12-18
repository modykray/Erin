/* .عرض + كاش المرة الواحدة: تخزين عند الوصول، إعادة إرسال من الكاش، حذف بعد الإرسال،
   انتهاء الـTTL، ورسائل واضحة لو الميديا مش موجودة. */
import assert from 'node:assert';
import { unwrapMedia, kindOf, downloadNode, resendSame } from '../lib/viewonce.js';
import { voCachePut, voCacheTake, voCacheHas, voCacheStats, voCacheSweep, _clearVoCache, TTL_MS } from '../lib/vo_cache.js';
import { captureViewOnce } from '../lib/vo_hook.js';
import view from '../plugins/owner/viewonce.js';

let pass = 0;
const fails = [];
const check = async (name, fn) => { try { await fn(); pass++; } catch (e) { fails.push(`${name} — ${e.message}`); } };

const calls = [];
const logs = [];
const realLog = console.log;
console.log = (...a) => { logs.push(a.join(' ')); };

const conn = () => ({ sendMessage: async (chat, payload) => { calls.push({ chat, payload }); return { key: { id: 'K1' } }; } });

const VO_IMAGE = { viewOnceMessageV2: { message: { imageMessage: { mimetype: 'image/jpeg', viewOnce: true } } } };

const mediaMsg = (inner, id = 'MSG1') => ({
  chat: 'g@g.us',
  sender: '201044019293@s.whatsapp.net',
  key: { remoteJid: 'g@g.us', id },
  isOwner: true,
  message: inner,
  quoted: { message: inner, key: { id: 'Q1' } },
  msg: { contextInfo: { quotedMessage: inner, stanzaId: 'Q1' } },
  reply: async (t) => { calls.push({ reply: String(t) }); return {}; },
});

await check('unwrapMedia بيفك غلاف view once', () => {
  const f = unwrapMedia(VO_IMAGE);
  assert.equal(f.type, 'image');
  assert.equal(f.vo, true);
});

await check('الكاش: حفظ ثم قراءة بتحذف', () => {
  _clearVoCache();
  assert.ok(voCachePut('K1', Buffer.from('abc'), { type: 'image' }));
  assert.ok(voCacheHas('K1'));
  const hit = voCacheTake('K1');
  assert.equal(hit.buf.toString(), 'abc');
  assert.equal(voCacheHas('K1'), false, 'الملف فضل بعد القراءة');
});

await check('الكاش: انتهاء الـTTL بيشيل الملف', () => {
  _clearVoCache();
  const old = Date.now() - TTL_MS() - 5000;
  voCachePut('K2', Buffer.from('xyz'), { type: 'video', at: old });
  assert.equal(voCacheHas('K2'), false, 'القديم لسه موجود');
  assert.equal(voCacheStats().items, 0);
});

await check('الكاش: أكبر من الحد الأقصى مايتخزنش', () => {
  _clearVoCache();
  const big = Buffer.alloc(25 * 1024 * 1024, 1);
  assert.equal(voCachePut('K3', big, { type: 'video' }), false);
});

await check('هوك الوصول: بينزّل ويخزن، واللوج من غير محتوى', async () => {
  _clearVoCache();
  logs.length = 0;
  const m = { key: { id: 'ARR1' }, message: VO_IMAGE };
  const ok = await captureViewOnce(m, { download: async () => (async function* () { yield Buffer.from('img'); })(), log: (...a) => logs.push(a.join(' ')) });
  assert.equal(ok, true);
  assert.ok(voCacheHas('ARR1'));
  const all = logs.join('\n');
  assert.ok(/cached/.test(all), 'مفيش لوج');
  assert.ok(!/img|ARR1|\/tmp/.test(all), 'اللوج فيه محتوى أو مسار: ' + all);
});

await check('شكل المكتبة: mtype + m.msg + isViewOnce من غير غلاف', async () => {
  _clearVoCache();
  const m = { key: { id: 'LIB1' }, mtype: 'imageMessage', isViewOnce: true, msg: { mimetype: 'image/jpeg', viewOnce: true } };
  const ok = await captureViewOnce(m, { download: async () => (async function* () { yield Buffer.from('lib'); })(), log: () => {} });
  assert.equal(ok, true, 'ما اتخزنش');
  assert.ok(voCacheHas('LIB1'));
});

await check('ميديا عادية: بتتساب ومفيش تخزين', async () => {
  _clearVoCache();
  const logs2 = [];
  const m = { key: { id: 'PLAIN1' }, mtype: 'imageMessage', isViewOnce: false, msg: { mimetype: 'image/jpeg' } };
  const ok = await captureViewOnce(m, { download: async () => (async function* () { yield Buffer.from('p'); })(), log: (...a) => logs2.push(a.join(' ')) });
  assert.equal(ok, false);
  assert.ok(logs2.some((l) => /skip/.test(l)), 'مفيش لوج skip');
});

await check('هوك الوصول: مش بيخزن رسالة عادية', async () => {
  _clearVoCache();
  const m = { key: { id: 'N1' }, message: { conversation: 'كلام' } };
  assert.equal(await captureViewOnce(m, { download: async () => (async function* () {})() }), false);
});

await check('.عرض: بيبعت من الكاش ويمسحه', async () => {
  _clearVoCache();
  calls.length = 0;
  voCachePut('Q1', Buffer.from('img-bytes'), { type: 'image', mime: 'image/jpeg' });
  const m = mediaMsg(VO_IMAGE);
  await view(m, { conn: conn() });
  assert.equal(calls.length, 1, 'مفيش إرسال');
  assert.ok(calls[0].payload.image, 'اتبعت مش صورة');
  assert.equal(voCacheHas('Q1'), false, 'الكاش ما اتمسحش بعد الإرسال');
});

await check('.عرض: مش في الكاش ومش قادر ينزّل → رسالة واضحة', async () => {
  _clearVoCache();
  calls.length = 0;
  const m = mediaMsg(VO_IMAGE);
  await view(m, { conn: conn() });
  assert.ok(/مش محفوظة/.test(calls[0].reply || ''), 'الرد: ' + (calls[0].reply || ''));
});

await check('غير المالك بيترفض', async () => {
  calls.length = 0;
  const m = mediaMsg(VO_IMAGE);
  m.isOwner = false;
  await view(m, { conn: conn() });
  assert.ok(/للمطور بس/.test(calls[0].reply || ''));
});

await check('من غير رد: بيترفض برسالة', async () => {
  calls.length = 0;
  const m = mediaMsg(VO_IMAGE);
  delete m.quoted;
  await view(m, { conn: conn() });
  assert.ok(/اعمل رد/.test(calls[0].reply || ''));
});

await check('رد على رسالة من غير ميديا: رسالة واضحة', async () => {
  calls.length = 0;
  const m = mediaMsg({ conversation: 'كلام عادي' });
  await view(m, { conn: conn() });
  assert.ok(/مفيش فيها ميديا/.test(calls[0].reply || ''));
});

console.log = realLog;
for (const f of fails) console.log('FAIL', f);
console.log(`${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
