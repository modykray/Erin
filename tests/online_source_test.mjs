/* .اونلاين: المصدر (بوت تلجرام) بيقول «عدد أرقام متاحة» — وده مخزون مش دليل إن الرقم
   يتسجل. الدليل الوحيد: كود وصل لرقم من البلد. التستات دي بتثبت إن الترتيب والقرار
   بقوا على الدليل مش على المخزون. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const L = await import('../lib/numbers/live.js');

const SVC = 'test_svc_' + Date.now();
const c = (id, count) => ({ id, label: `${id} · متاح ${count}`, count });

check('stock alone is not "working"', () => {
  const list = [c('djibouti', 9000), c('taiwan', 10), c('salvador', 5)];
  assert.equal(L.bestOf(SVC, list), null, 'stock ranked as a working country');
  assert.equal(L.stateOf(SVC, 'djibouti').state, 'unknown');
  assert.equal(L.topStock(SVC, list, 2).map((x) => x.id).join(','), 'djibouti,taiwan');
});

check('a successful request is still not proof', () => {
  L.record(SVC, 'djibouti', { traffic: null, ok: true });
  assert.equal(L.stateOf(SVC, 'djibouti').state, 'up');
  assert.equal(L.bestOf(SVC, [c('djibouti', 9000)]), null, 'an unmeasured success was called working');
});

check('a delivered code is proof, and it wins', () => {
  const list = [c('djibouti', 9000), c('taiwan', 10)];
  L.noteIssued(['886900000001'], SVC, 'taiwan');
  L.recordCode('886900000001', SVC);
  assert.equal(L.stateOf(SVC, 'taiwan').state, 'verified');
  const best = L.bestOf(SVC, list);
  assert.ok(best && best.id === 'taiwan', 'verified country not picked: ' + JSON.stringify(best && best.id));
});

check('a code for an unknown number proves nothing', () => {
  assert.equal(L.recordCode('15550001111', SVC), null);
});

check('a failed request marks the country down', () => {
  L.record(SVC, 'salvador', { ok: false });
  assert.equal(L.stateOf(SVC, 'salvador').state, 'down');
  assert.equal(L.bestOf(SVC, [c('salvador', 5)]), null);
});

check('source text: .اونلاين no longer names a country on stock', () => {
  const src = readFileSync('plugins/tools/raqm.js', 'utf8');
  assert.ok(/مش معناه إن الرقم يتسجل/.test(src), 'the stock disclaimer is missing');
  assert.ok(/live\.recordCode\(/.test(src), 'code delivery is not recorded');
  assert.ok(/live\.noteIssued\(/.test(src), 'issued numbers are not mapped to countries');
  assert.ok(/topStock\(/.test(src), 'stock list is not shown as stock');
});

check('source text: the country list labels the number as stock', () => {
  const src = readFileSync('lib/numbers/telegram.js', 'utf8');
  assert.ok(/· متاح \$\{c\.count\}/.test(src), 'country label does not say the number is stock');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
