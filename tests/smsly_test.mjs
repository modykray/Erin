/* .رقم مع @smslybot: قراءة رسالة "Call detected" ورسالة الرقم + 🔑 الكود، وربط الكود بالرقم. */
import assert from 'assert';
let pass = 0, fail = 0;
const check = async (name, fn) => { try { await fn(); pass++; console.log('  ok', name); } catch (e) { fail++; console.log('  FAIL', name, '-', e?.message); } };
process.env.SESSION_PATH = process.env.SESSION_PATH || '/tmp/erin_smsly_test/session.json';
const O = await import('../lib/numbers/otp.js');
const A = await import('../lib/numbers/adapter.js');

await check('رسالة "Call detected" + الرقم', () => {
  const r = O.parseCallCode('⏳ Call detected for +972599623154\n📞 +972599623154');
  assert.equal(r.number, '972599623154');
  assert.equal(r.code, '');
  assert.equal(r.detected, true);
});

await check('رسالة الرقم + الكود', () => {
  const r = O.parseCallCode('📞 +972599623154\n🔑 789683');
  assert.equal(r.number, '972599623154');
  assert.equal(r.code, '789683');
});

await check('كود من غير رقم في نفس الرسالة', () => {
  const r = O.parseCallCode('🔑 445566');
  assert.equal(r.number, '');
  assert.equal(r.code, '445566');
});

await check('رسالة مش بتاعة الأكواد', () => {
  assert.equal(O.parseCallCode('تم شحن رصيدك بنجاح'), null);
  assert.equal(O.parseCallCode(''), null);
});

await check('خدمة «واتساب كول» موجودة في اللستة', () => {
  const ids = A.services().map((s) => s.id);
  assert.ok(ids.includes('whatsapp_call'), 'whatsapp_call مش موجود');
  assert.equal(A.services().find((s) => s.id === 'whatsapp_call').label, 'واتساب كول');
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
