/* .ملصقات للمالك بس: المالك بيعدّي، والأدمن/المطوّر/العضو العادي بياخدوا نفس اللي
   بياخده أي أمر مش موجود (مفيش أي رد، ومفيش رسالة بتكشف إن الأمر موجود). */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const mkM = (opts = {}) => {
  const replies = [];
  return {
    chat: 'g@g.us', sender: '200000000000@s.whatsapp.net', text: '', ...opts,
    reply: (t) => replies.push(String(t)), replies,
    react: () => {}
  };
};
const conn = { sendMessage: async () => {} };

const { default: handler } = await import('../plugins/tools/stickers.js');

/* المالك: بنكلمه من غير كلمة بحث فبيرد بمثال الاستخدام = عدّى البوابة */
globalThis.erinIsOwnerMsg = (m) => m.isOwner === true;

const owner = mkM({ isOwner: true });
await handler(owner, { conn, text: '' });
check('owner passes the gate (usage reply)', () => assert.equal(owner.replies.length, 1));
check('owner reply names the command', () => assert.ok(owner.replies[0].includes('ملصقات')));

/* أدمن مش مالك */
const admin = mkM({ isAdmin: true });
await handler(admin, { conn, text: '' });
check('admin refused silently', () => assert.equal(admin.replies.length, 0));

/* مطوّر مش مالك */
const dev = mkM({ isDeveloper: true, isDev: true });
await handler(dev, { conn, text: '' });
check('developer refused silently', () => assert.equal(dev.replies.length, 0));

/* عضو عادي */
const member = mkM({});
await handler(member, { conn, text: '' });
check('plain member refused silently', () => assert.equal(member.replies.length, 0));

/* مفيش رد لأي حد مش مالك فيه أي كلمة بتكشف وجود الأمر أو صلاحية حد تاني */
for (const [name, m] of [['admin', admin], ['dev', dev], ['member', member]]) {
  check(`${name} got no revealing text`, () => assert.equal(m.replies.join(''), ''));
}

/* مع كلمة بحث برضه ممنوع يلمس الشبكة أو يرد */
const memberQ = mkM({ text: 'جورجينا' });
await handler(memberQ, { conn, text: 'جورجينا' });
check('non-owner with a query stays silent', () => assert.equal(memberQ.replies.length, 0));

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
