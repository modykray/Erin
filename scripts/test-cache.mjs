/* اختبار كاش الهوية: نداء واحد لكل رسالة، كاش سلبي بحدود، والرقم الصريح بيكسر الكاش السلبي */
import assert from 'assert';

global.db = { users: {}, lidmap: {} };
const { resolveSender, groupParts, CACHE } = await import('../lib/member.js');

const calls = { meta: 0 };
const mkConn = (participants = []) => ({
  groupMetadata: async () => { calls.meta++; return { participants }; },
  sendMessage: async () => ({ key: { id: 'x' } }),
  profilePictureUrl: async () => '',
});

/* 1) نفس الرسالة: أكتر من هوك بيسأل -> نداء واتساب واحد بس */
calls.meta = 0;
const conn = mkConn([]);
const m1 = { chat: 'c1@g.us', sender: '111111111111111@lid', key: { participant: '111111111111111@lid' }, msg: {} };
const [a1, a2] = await Promise.all([resolveSender(m1, conn), resolveSender(m1, conn)]);
assert.strictEqual(a1, '111111111111111@lid', 'unknown stays lid');
assert.strictEqual(a2, a1, 'same answer');
assert.strictEqual(calls.meta, 1, 'one groupMetadata call for one message');
console.log('ok 1 same message resolved once');

/* 2) الكاش السلبي: رسالة تانية لنفس العضو -> مفيش نداء جديد */
const m2 = { chat: 'c1@g.us', sender: '111111111111111@lid', key: { participant: '111111111111111@lid' }, msg: {} };
await resolveSender(m2, conn);
assert.strictEqual(calls.meta, 1, 'negative cache prevents another lookup');
console.log('ok 2 negative cache stops repeat lookups');

/* 3) كاش بيانات الجروب: عضو تاني في نفس الجروب -> نفس النداء المخزّن */
const m3 = { chat: 'c1@g.us', sender: '222222222222222@lid', key: { participant: '222222222222222@lid' }, msg: {} };
await resolveSender(m3, conn);
assert.strictEqual(calls.meta, 1, 'group metadata reused across members');
console.log('ok 3 group metadata cached per chat');

/* 4) رقم صريح (participantAlt) يكسر الكاش السلبي فورًا ومن غير نداء شبكة */
const m4 = { chat: 'c1@g.us', sender: '111111111111111@lid', key: { participant: '111111111111111@lid' }, msg: { contextInfo: { participantAlt: '201000000011@s.whatsapp.net' } } };
const r4 = await resolveSender(m4, conn);
assert.strictEqual(r4, '201000000011@s.whatsapp.net', 'fresh alt overrides negative cache');
assert.strictEqual(calls.meta, 1, 'no extra network call for alt');
const m5 = { chat: 'c1@g.us', sender: '111111111111111@lid', key: { participant: '111111111111111@lid' }, msg: {} };
assert.strictEqual(await resolveSender(m5, conn), '201000000011@s.whatsapp.net', 'learned mapping reused later');
console.log('ok 4 direct phone mapping overrides negative cache immediately');

/* 5) الكاش السلبي بينتهي بعد مدته */
const oldTtl = CACHE.negTtlMs;
CACHE.negTtlMs = 20;
calls.meta = 0;
const conn2 = mkConn([]);
const m6 = { chat: 'c2@g.us', sender: '333333333333333@lid', key: { participant: '333333333333333@lid' }, msg: {} };
await resolveSender(m6, conn2);
assert.strictEqual(calls.meta, 1, 'first lookup hits the network');
await new Promise((r) => setTimeout(r, 40));
/* نفس الجروب: بيانات الأعضاء لسه في الكاش، فمفيش نداء شبكة */
const m7 = { chat: 'c2@g.us', sender: '333333333333333@lid', key: { participant: '333333333333333@lid' }, msg: {} };
await resolveSender(m7, conn2);
assert.strictEqual(calls.meta, 1, 'cached group metadata still serves it');
/* جروب تاني: بعد ما الكاش السلبي انتهى تاني، بيرجع يسأل */
await new Promise((r) => setTimeout(r, 40));
const m7b = { chat: 'c2b@g.us', sender: '333333333333333@lid', key: { participant: '333333333333333@lid' }, msg: {} };
await resolveSender(m7b, conn2);
assert.strictEqual(calls.meta, 2, 'expired negative cache looks again in a new chat');
CACHE.negTtlMs = oldTtl;
console.log('ok 5 negative cache expires');

/* 6) لو جروب فيه رقم حقيقي: بيتحول ويتعلم من أول مرة */
calls.meta = 0;
const conn3 = mkConn([{ id: '444444444444444@lid', phoneNumber: '201000000044@s.whatsapp.net' }]);
const m8 = { chat: 'c3@g.us', sender: '444444444444444@lid', key: { participant: '444444444444444@lid' }, msg: {} };
assert.strictEqual(await resolveSender(m8, conn3), '201000000044@s.whatsapp.net', 'resolved from group metadata');
const parts = await groupParts(conn3, m8);
assert.strictEqual(parts.length, 1, 'cached parts available');
assert.strictEqual(calls.meta, 1, 'single call for parts + resolve');
console.log('ok 6 real number resolved and learned');

console.log('\nALL CACHE TESTS PASSED');
process.exit(0);
