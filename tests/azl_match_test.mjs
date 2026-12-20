/* .عزل: الطلب ماياخدش غير ملفات اسمها فيه توكنه وأحدث من وقته، ولو المطابقة غامضة
   مع طلب متزامن، الأقدم يفشل برسالة واضحة بدل ما ياخد ملفات غلط. */
import assert from 'node:assert';
import { matchSepFiles, decideSepFiles, sepInflight } from '../lib/numbers/telegram.js';
import azl from '../plugins/tools/azl.js';

let pass = 0, fail = 0;
const checks = [];
const check = (n, fn) => checks.push([n, fn]);

const item = (name, at, extra = {}) => ({ id: Math.random().toString(36).slice(2), date: at, isOutgoing: false, media: { type: 'audio', fileName: name, fileSize: 100, mimeType: 'audio/mpeg' }, raw: {}, ...extra });
const T0 = 1_800_000_000_000;

check('بياخد بس الملفات اللي فيها توكنه وأحدث من الرفع', () => {
  const items = [item('erin-qabc-vocals.mp3', T0 + 5000), item('erin-qabc-instrumental.mp3', T0 + 6000), item('erin-qother-vocals.mp3', T0 + 7000), item('old-qabc.mp3', T0 - 60000)];
  const { matched, fresh } = matchSepFiles({ items, t0: T0, token: 'qabc' });
  assert.equal(matched.length, 2, 'عدد الملفات المتطابقة غلط');
  assert.ok(matched.every((f) => f.name.includes('qabc')));
  assert.equal(fresh.length, 1, 'الملف اللي بتوكن تاني لازم يبقى fresh مش matched');
});

check('مفيش قبول لملفات من غير توكن', () => {
  const v = decideSepFiles({ matched: [], fresh: [item('a.mp3', T0 + 1), item('b.mp3', T0 + 2)], hasNewer: false, waitedMs: 120000 });
  assert.equal(v.take.length, 0, 'خد ملفات من غير توكن');
  assert.equal(v.ambiguous, false);
});

check('طلب متزامن أقدم + ملفات غامضة → يفشل برسالة', () => {
  const v = decideSepFiles({ matched: [], fresh: [item('a.mp3', T0 + 1)], hasNewer: true, waitedMs: 25000 });
  assert.equal(v.take.length, 0);
  assert.equal(v.ambiguous, true);
});

check('طلب متزامن بس الملفات بتوكنه → بياخدها عادي', () => {
  const v = decideSepFiles({ matched: [item('erin-qabc-vocals.mp3', T0 + 1)], fresh: [item('x.mp3', T0 + 2)], hasNewer: true, waitedMs: 25000 });
  assert.equal(v.take.length, 1);
  assert.equal(v.ambiguous, false);
});

check('سجل الطلبات الشغالة موجود وبيتنضف', () => {
  assert.equal(typeof sepInflight.set, 'function');
  sepInflight.set('t1', { t0: 1 });
  assert.equal(sepInflight.size, 1);
  sepInflight.delete('t1');
  assert.equal(sepInflight.size, 0);
});

let chatSeq = 0;
const mkCtx = () => {
  const sent = [];
  const replies = [];
  const conn = { sendMessage: async (chat, p) => { sent.push(p); return { key: { id: 'x' } }; } };
  const m = {
    chat: `120${++chatSeq}@g.us`, sender: '999@s.whatsapp.net', text: '.عزل',
    reply: async (t) => { replies.push(String(t)); return {}; },
    quoted: { download: async () => Buffer.alloc(2048), mimetype: 'audio/mpeg', seconds: 30 },
  };
  return { sent, replies, conn, m };
};

check('الأمر شغّال (مش بيقول متوقف) وبيرد برسالة الانتظار', async () => {
  const { sent, replies, conn, m } = mkCtx();
  await azl(m, { conn, tgSeparate: async () => ({ ok: true, files: [] }) });
  assert.ok(!replies.some((r) => r.includes('متوقف')), 'لسه بيقول متوقف: ' + replies.join(' | '));
  assert.ok(replies.some((r) => r.includes('بفصل الصوت')), 'مفيش رسالة بدء');
  assert.ok(replies.some((r) => r.includes('خدمة خارجية')), 'الإفصاح عن الخدمة الخارجية مش موجود');
});

check('المطابقة الغامضة بترد برسالة عربية واضحة ومفيش ملفات', async () => {
  const { sent, replies, conn, m } = mkCtx();
  await azl(m, { conn, tgSeparate: async () => ({ ok: false, reason: 'ambiguous', files: [] }) });
  assert.equal(sent.length, 0, 'اتبعت ملفات رغم الغموض');
  assert.ok(replies.some((r) => r.includes('طلب تاني شغّال')), 'مفيش رسالة الغموض: ' + replies.join(' | '));
});

check('الملفات الصح بتتبعت لما التوكن يطابق', async () => {
  const { sent, conn, m } = mkCtx();
  const files = [{ name: 'erin-qabc-vocals.mp3', type: 'audio', bytes: 3000, buffer: Buffer.alloc(3000) }, { name: 'erin-qabc-instrumental.mp3', type: 'audio', bytes: 4000, buffer: Buffer.alloc(4000) }];
  await azl(m, { conn, tgSeparate: async () => ({ ok: true, reason: 'ok', files }) });
  assert.equal(sent.length, 2, 'مفيش ملفين اتبعتوا: ' + sent.length);
});

for (const [n, fn] of checks) {
  try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
