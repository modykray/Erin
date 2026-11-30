/* اختبار اسم العرض: رقم لو معروف، اسم لو معروف، وإلا @LID زي الأول */
import assert from 'assert';

global.db = { users: {}, lidmap: {} };
globalThis.erinAct = { ACT: {
  '120363410643139097@g.us': {
    '2736649166857@lid': { n: 9, name: '𝑴𝒂𝒅𝒊𝒉𝒂 🎀' },
    '130442502127815@lid': { n: 3, name: 'العمدة👑' },
    '201000000011@s.whatsapp.net': { n: 2, name: 'رقم معروف' },
  },
  '120363413927902104@g.us': {
    '999999999999999@lid': { n: 1, name: 'اسم في جروب تاني' },
  },
} };

const { displayMember, knownName } = await import('../lib/member.js');
const CHAT = '120363410643139097@g.us';

/* 1) رقم حقيقي معروف -> منشن بالرقم (واتساب بيعرض الاسم المحفوظ) */
const r1 = displayMember({ chat: CHAT, raw: '201000000011@s.whatsapp.net', pn: '201000000011@s.whatsapp.net' });
assert.strictEqual(r1.text, '@201000000011', 'phone shown as number');
assert.deepStrictEqual(r1.mentions, ['201000000011@s.whatsapp.net'], 'mention is the phone jid');
console.log('ok 1 known phone -> @phone');

/* 2) LID من غير رقم بس الاسم متسجل -> اسم مقروء بدل 15 رقم */
const r2 = displayMember({ chat: CHAT, raw: '2736649166857@lid', pn: '2736649166857@lid' });
assert.strictEqual(r2.text, '𝑴𝒂𝒅𝒊𝒉𝒂 🎀', 'name instead of lid digits');
assert.deepStrictEqual(r2.mentions, [], 'no dead mention when only the name is known');
console.log('ok 2 lid without phone -> readable name');

/* 3) الاسم متسجل في جروب تاني -> برضه بيتلاقى */
const r3 = displayMember({ chat: CHAT, raw: '999999999999999@lid' });
assert.strictEqual(r3.text, 'اسم في جروب تاني', 'name found across chats');
console.log('ok 3 name found in another chat');

/* 4) مفيش رقم ولا اسم -> نفس السلوك القديم @LID (مفيش كسر) */
const r4 = displayMember({ chat: CHAT, raw: '555555555555555@lid' });
assert.strictEqual(r4.text, '@555555555555555', 'fallback keeps old behaviour');
assert.deepStrictEqual(r4.mentions, ['555555555555555@lid'], 'fallback mention is the lid jid');
console.log('ok 4 unknown -> old @lid fallback');

/* 5) resolveTarget بيرجع pn = raw لو مفيش تحويل -> ميتعاملش كرقم */
const r5 = displayMember({ chat: CHAT, raw: '2736649166857@lid', pn: '2736649166857@lid', lid: '2736649166857@lid' });
assert.strictEqual(r5.phone, '', 'lid is never treated as a phone');
console.log('ok 5 lid-shaped pn is not a phone');

/* 6) مفيش أي معرف -> نص عام مش فراغ */
const r6 = displayMember({ chat: CHAT, raw: '' });
assert.strictEqual(r6.text, 'العضو', 'safe generic text');
console.log('ok 6 empty id -> generic label');

/* 7) الاسم الفاضي في السجل ميتحسبش اسم */
assert.strictEqual(knownName('888888888888888@lid', CHAT), '', 'blank name is not a name');
console.log('ok 7 blank name ignored');

console.log('\nكل اختبارات الاسم عدّت ✅');
