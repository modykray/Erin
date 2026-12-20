/* زر الدولة في @smslybot: السعر اللي في آخر النص مكانش بيتقرا صح، فكان بيطلّع
   اسم دولة غلط وعدد غلط — والطلب بعدها يفشل. */
import assert from 'node:assert';
const { _parseCountryBtn } = await import('../lib/numbers/telegram.js');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

t('plain country with count', () => {
  const r = _parseCountryBtn('Egypt 1,204');
  assert.equal(r.name, 'Egypt'); assert.equal(r.count, 1204); assert.equal(r.key, 'egypt');
});
t('country with a price suffix keeps the real count', () => {
  const r = _parseCountryBtn('Mali 33,927 · $0.0009');
  assert.equal(r.name, 'Mali', JSON.stringify(r));
  assert.equal(r.count, 33927, JSON.stringify(r));
  assert.equal(r.key, 'mali');
});
t('two-word country', () => {
  const r = _parseCountryBtn("Cote d'Ivoire 2,953");
  assert.equal(r.name, "Cote d'Ivoire"); assert.equal(r.count, 2953);
});
t('navigation buttons are ignored', () => {
  assert.equal(_parseCountryBtn('Back To Services'), null);
  assert.equal(_parseCountryBtn('Change Country'), null);
  assert.equal(_parseCountryBtn(''), null);
});
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
