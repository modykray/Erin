/* اختبار رتب الفيلق: ترتيب متزايد، 21 حد، تحديث صامت للقب القديم، وترقية فورية */
import assert from 'assert';

const { LEVELS, levelIndexFor, rankFor, nextLevelXp } = await import('../lib/levels.js');

/* 1) 21 رتبة، حدود متزايدة ومتواصلة، مفيش أسماء مكررة */
assert.strictEqual(LEVELS.length, 21, '21 ranks');
for (let i = 1; i < LEVELS.length; i++) {
  assert.ok(LEVELS[i].min > LEVELS[i - 1].min, 'thresholds increase at ' + i);
  assert.strictEqual(LEVELS[i].min, LEVELS[i - 1].max + 1, 'thresholds contiguous at ' + i);
}
assert.strictEqual(LEVELS[LEVELS.length - 1].max, Infinity, 'last rank open ended');
const names = LEVELS.map((l) => l.name);
assert.strictEqual(new Set(names).size, names.length, 'no duplicate rank names');
console.log('ok 1 21 increasing, contiguous, unique ranks');

/* 2) نفس حدود النقط القديمة */
const OLD = [0, 100, 250, 500, 800, 1200, 1700, 2300, 3000, 3800, 4700, 5700, 6800, 8000, 9300, 10700, 12200, 13800, 15500, 17500, 20000];
assert.deepStrictEqual(LEVELS.map((l) => l.min), OLD, 'same 21 xp thresholds as before');
console.log('ok 2 xp thresholds unchanged');

/* 3) الترتيب بيعكس تقدّم واضح */
assert.strictEqual(rankFor(0), '🪖 مجنّد');
assert.strictEqual(rankFor(99), '🪖 مجنّد');
assert.strictEqual(rankFor(100), '🥾 متدرب');
assert.strictEqual(rankFor(250), '⚔️ جندي');
assert.strictEqual(rankFor(500), '🕊️ عضو فيلق الاستطلاع');
assert.strictEqual(rankFor(19999), '🔥 حامي الجدران الثلاثة');
assert.strictEqual(rankFor(20000), '🕊️ قائد الفيلق');
assert.strictEqual(rankFor(999999), '🕊️ قائد الفيلق');
assert.strictEqual(levelIndexFor(6800), 12);
assert.strictEqual(nextLevelXp(0), 100);
assert.strictEqual(nextLevelXp(20), 20000);
console.log('ok 3 rank mapping + next threshold');

/* 4) تحديث صامت: حد عنده نقط ولقب سيرك قديم ياخد لقب الفيلق من غير رسالة */
global.db = { users: {}, lidmap: {} };
const { default: levelCheck } = await import('../plugins/bank/level.js');
const sent = [];
const conn = { sendMessage: async (chat, p) => { sent.push(p); return { key: { id: 'm' } }; } };
const PN = '201000000009@s.whatsapp.net';
global.db.users[PN] = { xp: 300, level: 2, nameLevel: '🎪 لاعب أكروبات' };
await levelCheck({ chat: 'g@g.us', sender: PN, key: { participant: PN }, msg: {} }, { conn });
assert.strictEqual(global.db.users[PN].nameLevel, '⚔️ جندي', 'old circus label refreshed');
assert.strictEqual(global.db.users[PN].level, 2, 'level unchanged when it already matches xp');
assert.strictEqual(sent.length, 0, 'silent: no message for a label refresh');
console.log('ok 4 old circus label refreshed silently');

/* 5) الترقية الحقيقية: رسالة واحدة بثيم الفيلق */
global.db.users[PN] = { xp: 100, level: 0, nameLevel: '🪖 مجنّد' };
sent.length = 0;
await levelCheck({ chat: 'g@g.us', sender: PN, key: { participant: PN }, msg: {} }, { conn });
assert.strictEqual(global.db.users[PN].nameLevel, '🥾 متدرب', 'promoted label');
assert.strictEqual(sent.length, 1, 'one promotion message');
const txt = String(sent[0].text || '');
assert.ok(txt.includes('تـرقـيـة فـي الـفـيـلـق'), 'AoT promotion title');
assert.ok(!txt.includes('السيرك'), 'no circus wording');
assert.ok(txt.includes('🥾 متدرب'), 'new rank named in message');
console.log('ok 5 promotion message uses the new theme');

/* 6) مفيش رسالة لو اللقب صح والمستوى صح */
sent.length = 0;
await levelCheck({ chat: 'g@g.us', sender: PN, key: { participant: PN }, msg: {} }, { conn });
assert.strictEqual(sent.length, 0, 'no message when nothing changed');
console.log('ok 6 quiet when nothing changed');

console.log('\nALL RANK TESTS PASSED');
process.exit(0);
