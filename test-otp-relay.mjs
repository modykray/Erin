import * as state from './lib/numbers/state.js';
import { setSender, deliverFromChannel, deliverCode } from './lib/numbers/relay.js';

const out = [];
setSender(async (chat, text) => { out.push({ chat, text }); });

let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); }
  else console.log('ok  ', name);
};

const CHAT = '201044013292@s.whatsapp.net';
const nums = ['201557123551', '201557123552', '201555123553', '201557123554'];

/* ١) التسليم بيفتح المراقبة */
const h = state.watchNumbers(CHAT, nums);
eq('handout items', h.items.length, 4);
eq('handout keys', h.items[0], { ...state._keys(nums[0]), at: h.at });

/* ٢) بوست مش من أرقامنا */
await deliverFromChannel({ prefix6: '201557', tail3: '999', code: '111222', msgId: 1, at: Date.now() });
eq('stranger tail → nothing', out.length, 0);

/* ٣) نفس آخر ٣ ببريفكس مختلف (تكرار شفناه فعلًا في القناة) */
await deliverFromChannel({ prefix6: '967782', tail3: '551', code: '333444', msgId: 2, at: Date.now() });
eq('tail collision → nothing', out.length, 0);

/* ٤) الكود الصح */
const now = Date.now();
await deliverFromChannel({ prefix6: '201557', tail3: '551', code: '226182', msgId: 3, at: now });
eq('match → one send', out.length, 1);
eq('sent to chat', out[0].chat, CHAT);
eq('names the number', out[0].text.includes('+201557123551'), true);
eq('carries the code', out[0].text.includes('226182'), true);
console.log('--- message ---\n' + out[0].text + '\n---');

/* ٥) نفس الرقم استقبل كود تاني → مفيش إرسال تاني */
await deliverFromChannel({ prefix6: '201557', tail3: '551', code: '999888', msgId: 4, at: now + 5000 });
eq('second code for same number → nothing', out.length, 1);

/* ٦) بوست قديم (قبل التسليم) */
await deliverFromChannel({ prefix6: '201557', tail3: '552', code: '555666', msgId: 5, at: now - 60000 });
eq('post older than handout → nothing', out.length, 1);

/* ٧) بوست جديد لرقم تاني من نفس الدفعة */
await deliverFromChannel({ prefix6: '201555', tail3: '553', code: '777888', msgId: 6, at: now + 1000 });
eq('other number → send', out.length, 2);
eq('second number correct', out[1].text.includes('+201555123553'), true);

/* ٨) التسليم انتهت مدته */
state.watchNumbers('other@s.whatsapp.net', ['201000111222'], 1);
await new Promise((r) => setTimeout(r, 5));
await deliverFromChannel({ prefix6: '201000', tail3: '222', code: '123456', msgId: 7, at: Date.now() });
eq('expired handout → nothing', out.length, 2);

/* ٩) شاتين ليهم نفس الرقم: الاتنين بياخدوا الكود */
const A = 'a@s.whatsapp.net', B = 'b@s.whatsapp.net';
state.watchNumbers(A, ['201557123551']);
state.watchNumbers(B, ['201557123551']);
await deliverFromChannel({ prefix6: '201557', tail3: '551', code: '246810', msgId: 8, at: Date.now() });
eq('both chats get it', out.filter((o) => o.text.includes('246810')).length, 2);

/* ١٠) مسار شات البوت: رقم كامل مطابق */
state.watchNumbers('c@s.whatsapp.net', ['201557999111']);
await deliverCode({ number: '201557999111', code: '135790', at: Date.now() });
eq('bot path exact number → send', out.filter((o) => o.text.includes('135790')).length, 1);
await deliverCode({ number: '201557999111', code: '201557', at: Date.now() });
eq('prefix as code → blocked', out.filter((o) => o.text.includes('*201557*')).length, 0);

console.log(fail ? `\n${fail} FAILED` : '\nall relay tests passed');
process.exit(fail ? 1 : 0);
