/* .زرف: خطوتين، صلاحية للمشرف/المالك، والبوت واللي بعت الأمر مايتشالش.
   كل ده بسوكت وهمي — مفيش أي جروب حقيقي بيتلمس. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { default: handler } = await import('../plugins/admins/zarf.js');

const BOT = '201554302724@s.whatsapp.net';
const ME = '201044019293@s.whatsapp.net';
const OTHER_ADMIN = '201284694860@s.whatsapp.net';
const MEMBERS = Array.from({ length: 23 }, (_, i) => `2010000${String(1000 + i)}@s.whatsapp.net`);

let chatSeq = 0;
const make = ({ participants, updates = null } = {}) => {
  const chat = `12036300000000000${++chatSeq}@g.us`;
  const calls = [];
  const replies = [];
  const conn = {
    user: { id: BOT },
    groupMetadata: async () => ({ participants }),
    groupParticipantsUpdate: async (chat, jids, action) => {
      calls.push({ chat, jids, action });
      if (updates) return updates(jids, action);
      return jids.map((jid) => ({ status: '200', jid }));
    },
  };
  const m = {
    chat,
    sender: ME,
    isGroup: true,
    isOwner: false,
    isAdmin: true,
    reply: async (t) => { replies.push(String(t)); },
  };
  return { conn, m, calls, replies };
};

const allParts = () => [
  { id: BOT, admin: 'admin' },
  { id: ME, admin: 'superadmin' },
  { id: OTHER_ADMIN, admin: 'admin' },
  ...MEMBERS.map((id) => ({ id, admin: null })),
];

/* ١) عضو عادي = مرفوض */
await check('a normal member cannot run it', async () => {
  const parts = allParts().map((p) => (p.id === ME ? { id: ME, admin: null } : p));
  const { conn, m, calls, replies } = make({ participants: parts });
  m.isAdmin = false;
  await handler(m, { conn, command: 'زرف' });
  assert.equal(calls.length, 0);
  assert.ok(/لازم تكون مشرف في الجروب ده/.test(replies[0]), replies[0]);
});

/* ١ب) مطوّر البوت اللي مش مشرف في الجروب ده = مرفوض (البوت في ٨٩ جروب) */
await check('a bot developer who is not a group admin is refused', async () => {
  const parts = allParts().map((p) => (p.id === ME ? { id: ME, admin: null } : p));
  const { conn, m, calls, replies } = make({ participants: parts });
  m.isOwner = true; /* مطوّر/مالك البوت */
  m.isAdmin = true; /* حتى لو العلم بتاعنا بيقول مشرف */
  await handler(m, { conn, command: 'زرف' });
  assert.equal(calls.length, 0, 'a developer emptied a group he does not administer');
  assert.ok(/لازم تكون مشرف في الجروب ده/.test(replies[0]), replies[0]);
});

/* ١ج) المشرفية بتتقرا من الميتاداتا بالـLID أو برقم الهاتف كمان */
await check('admin is read from metadata by lid or phoneNumber', async () => {
  const lid = '99990000111122';
  const parts = allParts().map((p) => (p.id === ME ? { id: `${lid}@lid`, admin: 'admin' } : p));
  const { conn, m, calls, replies } = make({ participants: parts });
  m.sender = `${lid}@lid`;
  m.isOwner = false;
  m.isAdmin = false;
  await handler(m, { conn, command: 'زرف' });
  assert.equal(calls.length, 0, 'the ask step removed someone');
  assert.ok(/زرف_تأكيد/.test(replies[0]), replies[0]);
});

/* ٢) الخطوة الأولى بتسأل ومابتشيلش حد */
await check('the first step only asks', async () => {
  const { conn, m, calls, replies } = make({ participants: allParts() });
  await handler(m, { conn, command: 'زرف' });
  assert.equal(calls.length, 0, 'removed someone before confirmation');
  assert.ok(/زرف_تأكيد/.test(replies[0]), replies[0]);
  /* 26 عضو - البوت - اللي بعت = 24 */
  assert.ok(/24/.test(replies[0]), replies[0]);
});

/* ٣) التأكيد من غير طلب = مرفوض */
await check('confirm without a pending ask is refused', async () => {
  const { conn, m, calls, replies } = make({ participants: allParts() });
  await handler(m, { conn, command: 'زرف_تأكيد' });
  assert.equal(calls.length, 0);
  assert.ok(/مفيش طلب/.test(replies[0]), replies[0]);
});

/* ٤) التأكيد بعد الطلب: بيشيل الكل ما عدا البوت واللي بعت، وبيعدّ صح */
await check('confirm removes everyone except the bot and the caller', async () => {
  const { conn, m, calls, replies } = make({ participants: allParts() });
  await handler(m, { conn, command: 'زرف' });
  await handler(m, { conn, command: 'زرف_تأكيد' });
  const flat = calls.flatMap((c) => c.jids);
  assert.equal(flat.length, 24, 'wrong target count: ' + flat.length);
  assert.ok(!flat.includes(BOT), 'the bot removed itself');
  assert.ok(!flat.includes(ME), 'the caller was removed');
  assert.ok(flat.includes(OTHER_ADMIN), 'an admin was left behind');
  assert.ok(calls.every((c) => c.action === 'remove'));
  assert.ok(calls.every((c) => c.jids.length <= 10), 'batch bigger than 10');
  assert.ok(/اتشال: \*24\*/.test(replies[1]), replies[1]);
  assert.ok(/فشل: \*0\*/.test(replies[1]), replies[1]);
});

/* ٥) لما واتساب يرفض: بيوقف ويعدّ الفشل بدل ما يضرب الباب */
await check('a refusal stops the run and is counted', async () => {
  let n = 0;
  const { conn, m, calls, replies } = make({
    participants: allParts(),
    updates: (jids) => { n++; if (n === 2) throw new Error('forbidden'); return jids.map((jid) => ({ status: '200', jid })); },
  });
  await handler(m, { conn, command: 'زرف' });
  await handler(m, { conn, command: 'زرف_تأكيد' });
  assert.equal(calls.length, 2, 'kept hammering after a refusal');
  assert.ok(/فشل: \*14\*/.test(replies[1]), replies[1]);
  assert.ok(/اتوقفت/.test(replies[1]), replies[1]);
});

/* ٦) البوت نفسه مش مشرف → بيقول كده ومابيحاولش */
await check('a bot that is not an admin refuses up front', async () => {
  const parts = allParts().map((p) => (p.id === BOT ? { id: BOT, admin: null } : p));
  const { conn, m, calls, replies } = make({ participants: parts });
  await handler(m, { conn, command: 'زرف' });
  assert.equal(calls.length, 0);
  assert.ok(/لازم أكون مشرف/.test(replies[0]), replies[0]);
});

/* ٧) طلب قديم (أكتر من دقيقتين) مايتنفذش */
await check('an expired ask does not execute', async () => {
  const { conn, m, calls, replies } = make({ participants: allParts() });
  const realNow = Date.now;
  try {
    await handler(m, { conn, command: 'زرف' });
    Date.now = () => realNow() + 10 * 60 * 1000;
    await handler(m, { conn, command: 'زرف_تأكيد' });
  } finally { Date.now = realNow; }
  assert.equal(calls.length, 0, 'an expired confirmation executed');
  assert.ok(/اتأخر/.test(replies[1]), replies[1]);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
