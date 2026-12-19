/* .بند — dry-run كامل من غير شبكة: بنتأكد إن الحزمة فيها كل المطلوب،
   وإن البوت مبيبعش حاجة للجروب، ومبيردش على أي حد غير المطور، ومفيش أي بلاغ بيتقدّم. */
import assert from 'node:assert';
import { buildBundle, pickAround, mediaLabel } from '../lib/report_bundle.js';
import bind from '../plugins/owner/bind.js';
import { push as recentPush } from '../lib/recent_msgs.js';

let pass = 0; const fails = [];
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fails.push(n + ' — ' + e.message); } };

const GROUP = '120363000000000001@g.us';
const OWNER = '201044019293@s.whatsapp.net';

const now = Date.now();
const entries = [
  { id: 'a1', participant: '201111111111@s.whatsapp.net', ts: now - 300000, type: 'conversation', text: 'كلام قبل الرسالة' },
  { id: 'a2', participant: '201222222222@s.whatsapp.net', ts: now - 240000, type: 'conversation', text: 'كلام تاني قبلها' },
  { id: 'bad', participant: '201333333333@s.whatsapp.net', ts: now - 180000, type: 'conversation', text: 'الرسالة اللي فيها المخالفة' },
  { id: 'a4', participant: '201444444444@s.whatsapp.net', ts: now - 120000, type: 'imageMessage', text: '' },
  { id: 'a5', participant: '201555555555@s.whatsapp.net', ts: now - 60000, type: 'conversation', text: 'كلام بعدها' },
  { id: 'a6', participant: '201666666666@s.whatsapp.net', ts: now - 30000, type: 'videoMessage', text: '' },
];

await check('الحزمة فيها اسم الجروب واللينك والرسالة والأدلة', () => {
  const b = buildBundle({
    groupName: 'جروب تجريبي',
    groupJid: GROUP,
    invite: 'https://chat.whatsapp.com/ABC123',
    reported: { id: 'bad', sender: '201333333333@s.whatsapp.net', name: 'مخالف', ts: now - 180000, text: 'الرسالة اللي فيها المخالفة', type: 'conversation' },
    around: pickAround(entries, 'bad', 5),
    botNum: '201000000099',
  });
  assert.ok(b.text.includes('جروب تجريبي'), 'اسم الجروب مش موجود');
  assert.ok(b.text.includes('https://chat.whatsapp.com/ABC123'), 'اللينك مش موجود');
  assert.ok(b.text.includes('+201333333333'), 'صاحب الرسالة مش موجود');
  assert.ok(b.text.includes('الرسالة اللي فيها المخالفة'), 'نص الرسالة مش موجود');
  assert.ok(b.evidenceCount >= 3 && b.evidenceCount <= 5, 'عدد الأدلة غلط: ' + b.evidenceCount);
});

await check('نص البلاغ بالعربي والإنجليزي موجودين', () => {
  const b = buildBundle({ groupName: 'G', groupJid: GROUP, reported: { text: 'x' }, around: [] });
  assert.ok(b.ar.includes('أبلغ عن مجموعة'), 'مفيش نص عربي');
  assert.ok(b.en.includes('I am reporting'), 'مفيش نص إنجليزي');
  assert.ok(b.text.includes('نص البلاغ بالعربي'), 'العنوان العربي مش موجود');
  assert.ok(b.text.includes('Report text (English)'), 'العنوان الإنجليزي مش موجود');
});

await check('من غير لينك: بيقول مش متاح مش بيسكت', () => {
  const b = buildBundle({ groupName: 'G', groupJid: GROUP, invite: null, reported: { text: 'x' }, around: [] });
  assert.ok(b.text.includes('مش متاح'), 'مفيش توضيح إن اللينك مش متاح');
  assert.equal(b.hasInvite, false);
});

await check('الميديا بتتوصف بالنوع', () => {
  assert.equal(mediaLabel('imageMessage'), 'صورة');
  assert.equal(mediaLabel('videoMessage'), 'فيديو');
  assert.equal(mediaLabel('conversation'), 'نص');
  const b = buildBundle({ groupName: 'G', groupJid: GROUP, reported: { text: '', type: 'videoMessage' }, around: [] });
  assert.ok(b.text.includes('فيديو'), 'نوع الميديا مش موصوف');
});

await check('pickAround بياخد من الناحيتين وبحد أقصى ٥', () => {
  const a = pickAround(entries, 'bad', 5);
  assert.ok(a.length <= 5, 'أكتر من ٥: ' + a.length);
  assert.ok(!a.some((x) => x.id === 'bad'), 'الرسالة نفسها اتحسبت دليل');
  assert.ok(a.some((x) => x.id === 'a2') && a.some((x) => x.id === 'a4'), 'مش من الناحيتين');
});

/* ===== dry-run على الأمر نفسه: conn مزيّف بيسجّل كل إرسال ===== */
const mkConn = (opts = {}) => {
  const sent = [];
  return {
    sent,
    user: { id: '201000000099:5@s.whatsapp.net', lid: '999@s.whatsapp.net' },
    groupMetadata: async () => ({ subject: opts.subject || 'جروب تجريبي', participants: opts.participants || [{ id: '201000000099@s.whatsapp.net', admin: 'admin' }] }),
    groupInviteCode: async () => { if (opts.inviteFail) throw new Error('not admin'); return 'INV123'; },
    sendMessage: async (to, payload) => { sent.push({ to, payload }); return { key: { id: 'm1' } }; },
  };
};

const mkMsg = (over = {}) => ({
  chat: GROUP,
  sender: OWNER,
  isOwner: true,
  key: { remoteJid: GROUP, id: 'cmd1', participant: OWNER },
  quoted: { id: 'bad', sender: '201333333333@s.whatsapp.net', text: 'الرسالة اللي فيها المخالفة', mtype: 'conversation' },
  reply: async () => { throw new Error('ممنوع أي رد في الجروب'); },
  ...over,
});

globalThis.erinIsOwnerMsg = () => true;
/* بنملأ ذاكرة آخر الرسايل زي ما البوت بيعمل وقت التشغيل */
for (const e of entries) {
  recentPush({ remoteJid: GROUP, id: e.id, participant: e.participant }, { conversation: e.text || (e.type === 'imageMessage' ? '' : '') }, Math.floor(e.ts / 1000), 'عضو');
}

await check('المطور: رسالة واحدة بس في الخاص، ومفيش أي إرسال للجروب', async () => {
  const conn = mkConn();
  await bind(mkMsg(), { conn, text: '' });
  assert.equal(conn.sent.length, 1, 'عدد الإرسال: ' + conn.sent.length);
  assert.equal(conn.sent[0].to, OWNER, 'اتبعت لغير الخاص: ' + conn.sent[0].to);
  assert.ok(!conn.sent.some((x) => x.to === GROUP), 'اتبعت حاجة للجروب');
  assert.ok(conn.sent[0].payload.text.includes('جروب تجريبي'));
  assert.ok(conn.sent[0].payload.text.includes('https://chat.whatsapp.com/INV123'));
  assert.ok(conn.sent[0].payload.text.includes('أدلة حواليها'), 'مفيش قسم الأدلة');
  assert.ok(conn.sent[0].payload.text.includes('كلام قبل الرسالة'), 'أدلة النص مش واصلة');
});

await check('البوت مش أدمن: مفيش لينك، والباقي شغال', async () => {
  const conn = mkConn({ participants: [{ id: '201000000099@s.whatsapp.net', admin: null }] });
  await bind(mkMsg(), { conn, text: '' });
  assert.equal(conn.sent.length, 1);
  assert.ok(conn.sent[0].payload.text.includes('مش متاح'), 'المفروض يقول اللينك مش متاح');
});

await check('لو مش رد على رسالة: بيقول للمطور يرد، ومفيش إرسال للجروب', async () => {
  const conn = mkConn();
  await bind(mkMsg({ quoted: null }), { conn, text: '' });
  assert.equal(conn.sent.length, 1);
  assert.ok(conn.sent[0].payload.text.includes('رد على الرسالة'));
  assert.ok(!conn.sent.some((x) => x.to === GROUP));
});

await check('حد غير المطور: مفيش أي رد ولا أي إرسال', async () => {
  globalThis.erinIsOwnerMsg = () => false;
  const conn = mkConn();
  await bind(mkMsg({ isOwner: false, sender: '201999999999@s.whatsapp.net' }), { conn, text: '' });
  assert.equal(conn.sent.length, 0, 'ردّ على حد غير المطور');
  globalThis.erinIsOwnerMsg = () => true;
});

await check('الأمر مسجّل باسم بند وللمطور بس', () => {
  assert.deepEqual(bind.command, ['بند']);
  assert.equal(bind.ownerOnly, true);
});

if (fails.length) { console.error('FAILURES\n' + fails.join('\n')); process.exit(1); }
console.log('ALL PASS — ' + pass + ' passed, 0 failed');
