/* .عرض: مالك بس، لازم رد على ميديا، ويعيدها في نفس الشات بنفس النوع من غير كابشن. */
import assert from 'node:assert';
import { unwrapMedia, kindOf, downloadNode, resendSame } from '../lib/viewonce.js';
import view from '../plugins/owner/viewonce.js';

let pass = 0;
const fails = [];
const check = async (name, fn) => { try { await fn(); pass++; } catch (e) { fails.push(`${name} — ${e.message}`); } };

const calls = [];
const logs = [];
const realLog = console.log;
console.log = (...a) => { logs.push(a.join(' ')); };

const conn = () => ({ sendMessage: async (chat, payload) => { calls.push({ chat, payload }); return { key: { id: 'K1' } }; } });

const mediaMsg = (inner) => ({
  chat: 'g@g.us',
  sender: '201044019293@s.whatsapp.net',
  key: { remoteJid: 'g@g.us' },
  isOwner: true,
  quoted: { message: inner },
  msg: { contextInfo: { quotedMessage: inner } },
  reply: async (t) => { calls.push({ reply: String(t) }); return {}; },
});

const VO_IMAGE = { viewOnceMessageV2: { message: { imageMessage: { mimetype: 'image/jpeg', viewOnce: true } } } };

await check('unwrapMedia بيفك غلاف view once', () => {
  const f = unwrapMedia(VO_IMAGE);
  assert.ok(f, 'مفيش ميديا');
  assert.equal(f.type, 'image');
  assert.equal(f.vo, true);
});

await check('kindOf: صور/فيديو/فويس/مستند', () => {
  assert.equal(kindOf('image'), 'image');
  assert.equal(kindOf('video'), 'video');
  assert.equal(kindOf('audio'), 'audio');
  assert.equal(kindOf('document'), 'document');
  assert.equal(kindOf('ptt'), '');
});

await check('downloadNode بيجمع الأجزاء', async () => {
  const buf = await downloadNode({}, 'image', async () => (async function* () { yield Buffer.from('ab'); yield Buffer.from('cd'); })());
  assert.equal(buf.toString(), 'abcd');
});

await check('resendSame بيبعت نفس النوع من غير كابشن', async () => {
  const c = conn();
  await resendSame(c, 'chat1', 'image', Buffer.from('x'), {});
  await resendSame(c, 'chat1', 'audio', Buffer.from('y'), { ptt: true, mimetype: 'audio/ogg; codecs=opus' });
  assert.equal(calls[0].payload.image.length, 1);
  assert.ok(!('caption' in calls[0].payload), 'فيه كابشن زيادة');
  assert.equal(calls[1].payload.ptt, true);
  assert.ok(!('caption' in calls[1].payload));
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

await check('الميديا غير متاحة: رسالة واضحة بالسبب', async () => {
  calls.length = 0;
  const m = mediaMsg(VO_IMAGE);
  /* downloadContentFromMessage بيرمي في التست (مفيش عقدة حقيقية) */
  await view(m, { conn: conn() });
  assert.ok(/مش قادر أجيب الميديا/.test(calls[0].reply || ''), 'الرد: ' + (calls[0].reply || ''));
});

console.log = realLog;
for (const f of fails) console.log('FAIL', f);
console.log(`${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
