/* اختبار: نقط الألعاب (اختبار/تفاعل) بتحسب نقط بروفايل وترقية فورية */
import assert from 'assert';

global.db = { users: {}, lidmap: {} };
const { awardXp } = await import('../lib/xp.js');

const sent = [];
const conn = {
  sendMessage: async (chat, payload) => { sent.push(payload); return { key: { id: 'm1' } }; },
  profilePictureUrl: async () => '',
  groupMetadata: async () => ({ participants: [] }),
};

const LID = '777777777777777@lid';
const PN = '201000000007@s.whatsapp.net';
global.db.lidmap[LID] = PN;
const m = { chat: 'g@g.us', sender: LID, key: { participant: LID }, msg: {} };

/* 1) أول نقاط: 100 -> المستوى 1 + رسالة ترقية */
const r1 = await awardXp(conn, m, LID, 100, { label: 'اختبار' });
assert.strictEqual(r1.key, PN, 'xp goes to the number record');
assert.strictEqual(r1.user.xp, 100, 'xp added');
assert.strictEqual(r1.level, 1, 'level 1 at 100 xp');
assert.ok(r1.levelUp, 'level up flagged');
assert.ok(sent.some((p) => String(p.text || '').includes('تـرقـيـة')), 'level-up message sent');
console.log('ok 1 quiz points became profile xp + promotion');

/* 2) 150 كمان -> 250 = مستوى 2 */
const r2 = await awardXp(conn, m, LID, 150, { label: 'تفاعل' });
assert.strictEqual(r2.user.xp, 250, 'xp accumulated');
assert.strictEqual(r2.level, 2, 'level 2 at 250 xp');
console.log('ok 2 accumulated xp promotes again');

/* 3) جولة التفاعل الكبيرة: 50 نقطة + كوكيز */
const before = r2.user.cookies || 0;
const r3 = await awardXp(conn, m, LID, 50, { cookies: 5, label: 'تفاعل-كبيرة' });
assert.strictEqual(r3.user.xp, 300, 'bonus xp added');
assert.strictEqual(r3.user.cookies, before + 5, 'cookies added');
assert.strictEqual(r3.level, 2, 'still level 2 at 300 xp');
console.log('ok 3 big round bonus + cookies');

/* 4) عضو رقمه مش معروف: النقط تتحسب على الـ LID ومش بتضيع */
const LID2 = '888888888888888@lid';
const m2 = { chat: 'g@g.us', sender: LID2, key: { participant: LID2 }, msg: {} };
const r4 = await awardXp(conn, m2, LID2, 120, { label: 'اختبار' });
assert.strictEqual(r4.key, LID2, 'unknown number keeps LID key');
assert.strictEqual(r4.user.xp, 120, 'xp still recorded');
assert.strictEqual(r4.level, 1, 'promotion still works');
console.log('ok 4 unknown number still earns xp and promotes');

console.log('\nALL XP TESTS PASSED');
process.exit(0);
