/* اختبارات الهوية: خريطة LID->رقم، الدمج، وحفظها في الداتابيز */
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import assert from 'assert';

const dir = mkdtempSync(path.join(tmpdir(), 'erin-db-'));
process.env.SESSION_PATH = path.join(dir, 'session.json');

const { default: UltraDB } = await import('../system/UltraDB.js');
const { getUser, knownPn, learnLidPn, displayPhone, findUserByAnyId, userKey } = await import('../lib/member.js');

const LID = '111111111111111@lid';
const PN = '201000000001@s.whatsapp.net';

/* 1) db حقيقي (UltraDB) + تعلم + حفظ */
global.db = new UltraDB();
learnLidPn(LID, PN);
assert.strictEqual(knownPn(LID), PN, 'knownPn after learn');
assert.strictEqual(displayPhone(LID), '', 'LID is not a phone');
assert.strictEqual(displayPhone(PN), '201000000001', 'PN shown as number');

await new Promise((r) => setTimeout(r, 300));
const onDisk = JSON.parse(readFileSync(path.join(dir, 'database.json'), 'utf-8'));
assert.strictEqual(onDisk.lidmap[LID], PN, 'lidmap persisted to disk');
console.log('ok 1 lidmap learned + persisted');

/* 2) إعادة تشغيل: الخريطة ترجع من الملف */
const lidPn2 = '222222222222222@lid';
const PN2 = '201000000002@s.whatsapp.net';
global.db = new UltraDB();
assert.strictEqual(knownPn(LID), PN, 'lidmap reloaded from disk');
learnLidPn(lidPn2, PN2);
await new Promise((r) => setTimeout(r, 300));
console.log('ok 2 lidmap survives restart');

/* 3) دمج سجل قديم متخزن بالـ LID في سجل الرقم */
global.db = { users: { [LID]: { xp: 500, cookies: 7, name: 'مودي', age: 19, level: 2 } }, lidmap: { [LID]: PN } };
const m1 = { sender: LID, key: { participant: LID }, chat: 'g@g.us', msg: {} };
const r1 = await getUser(m1, null);
assert.strictEqual(r1.key, PN, 'key is the real number');
assert.strictEqual(r1.user.xp, 500, 'xp carried over');
assert.strictEqual(r1.user.name, 'مودي', 'name carried over');
assert.strictEqual(r1.user.age, 19, 'age carried over');
assert.strictEqual(global.db.users[LID], undefined, 'old LID record removed');
console.log('ok 3 old LID record merged into number record');

/* 4) التسجيل ما يضيعش لو الرقم مش معروف: سجل بالرقم + بحث بالـ LID */
const LID3 = '333333333333333@lid';
const PN3 = '201000000003@s.whatsapp.net';
global.db = { users: {}, lidmap: {} };
global.db.users[PN3] = { name: 'مسجل', age: 20, ids: [PN3, LID3] };
const found = findUserByAnyId(LID3);
assert.ok(found && found.key === PN3 && found.user.name === 'مسجل', 'registered record found by LID');
console.log('ok 4 registered record found through another id');

/* 5) رسالة فيها participantAlt تتعلم وتخزن الجيدين على السجل */
const LID4 = '444444444444444@lid';
const PN4 = '201000000004@s.whatsapp.net';
global.db = { users: {}, lidmap: {} };
const m4 = { sender: LID4, key: { participant: LID4 }, chat: 'g@g.us', msg: { contextInfo: { participantAlt: PN4 } } };
const r4 = await getUser(m4, null);
assert.strictEqual(r4.key, PN4, 'alt resolves to real number');
assert.ok(r4.user.ids.includes(LID4) && r4.user.ids.includes(PN4), 'both ids remembered on the record');
assert.strictEqual(knownPn(LID4), PN4, 'map learned from alt');
console.log('ok 5 participantAlt learned + ids remembered');

/* 6) من غير أي معلومة رقم: المفتاح يفضل LID والبروفايل يقول غير متاح */
const LID5 = '555555555555555@lid';
global.db = { users: {}, lidmap: {} };
const m5 = { sender: LID5, key: { participant: LID5 }, chat: 'g@g.us', msg: {} };
const r5 = await getUser(m5, null);
assert.strictEqual(r5.key, LID5, 'unknown stays LID');
assert.strictEqual(displayPhone(r5.key), '', 'unknown number is not printed as a number');
assert.strictEqual(await userKey(m5, null), LID5, 'userKey stable');
console.log('ok 6 unknown number never shown as digits');

console.log('\nALL IDENTITY TESTS PASSED');
