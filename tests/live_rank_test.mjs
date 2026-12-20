/* زرار «اونلاين»: قراءة معدل التسليم وترتيب البلاد. من غير شبكة. */
import assert from 'node:assert';
import * as L from '../lib/numbers/live.js';

let pass = 0; const fails = [];
const check = (n, f) => { try { f(); pass++; } catch (e) { fails.push(n + ' — ' + e.message); } };

check('معدل التسليم من نص المصدر', () => {
  assert.equal(L.parseTraffic('Live Traffic\n33.5% · 5 min'), 33.5);
  assert.equal(L.parseTraffic('Live Traffic 1.3% · 5 min'), 1.3);
  assert.equal(L.parseTraffic('no traffic here'), null);
});

check('الحالة حسب المعدل', () => {
  L.record('whatsapp', 'aa', { ok: true, traffic: 33.5 });
  L.record('whatsapp', 'bb', { ok: true, traffic: 1.3 });
  L.record('whatsapp', 'cc', { ok: true, traffic: 9 });
  L.record('whatsapp', 'dd', { ok: false });
  assert.equal(L.stateOf('whatsapp', 'aa').state, 'good');
  assert.equal(L.stateOf('whatsapp', 'bb').state, 'bad');
  assert.equal(L.stateOf('whatsapp', 'cc').state, 'weak');
  assert.equal(L.stateOf('whatsapp', 'dd').state, 'down');
  assert.equal(L.stateOf('whatsapp', 'zz').state, 'unknown');
});

check('الترتيب: الشغال الأول والواقف الآخر', () => {
  const rows = L.rank('whatsapp', [
    { id: 'zz', label: 'مجهول', count: 10 },
    { id: 'dd', label: 'واقف', count: 9999 },
    { id: 'bb', label: 'واطي', count: 5000 },
    { id: 'aa', label: 'شغال', count: 8 },
    { id: 'cc', label: 'ضعيف', count: 100 },
  ]);
  assert.deepEqual(rows.map((r) => r.id), ['aa', 'cc', 'bb', 'zz', 'dd']);
});

check('ملخص العدادات', () => {
  const { by } = L.summary('whatsapp', [{ id: 'aa' }, { id: 'bb' }, { id: 'zz' }]);
  assert.equal(by.good, 1);
  assert.equal(by.bad, 1);
  assert.equal(by.unknown, 1);
});


check('دولة واحدة شغالة: الأعلى تسليمًا', () => {
  L.record('wa2', 'il', { ok: true, traffic: 1.3 });
  L.record('wa2', 'rs', { ok: true, traffic: 33.5 });
  L.record('wa2', 'am', { ok: true, traffic: 9 });
  const b = L.bestOf('wa2', [{ id: 'il', label: 'إسرائيل' }, { id: 'rs', label: 'صربيا' }, { id: 'am', label: 'أرمينيا' }, { id: 'zz', label: 'مجهول' }]);
  assert.equal(b.id, 'rs');
  assert.equal(b.label, 'صربيا');
});

check('مفيش دولة شغالة: مفيش نتيجة', () => {
  L.record('wa3', 'il', { ok: true, traffic: 1.3 });
  L.record('wa3', 'dd', { ok: false });
  assert.equal(L.bestOf('wa3', [{ id: 'il', label: 'إسرائيل' }, { id: 'dd', label: 'واقف' }, { id: 'zz', label: 'مجهول' }]), null);
  assert.equal(L.bestOf('wa4', [{ id: 'zz', label: 'مجهول' }]), null);
});

/* اتغيّر 20/12: «ضعيف ٩٪» مايتقالش عليه «شغالة» — المصدر نفسه بيقول تسليم واطي.
   البلاد الضعيفة بتظهر في القايمة بحالتها، بس زرار «اونلاين» ماينفعش يسمّيها شغالة. */
check('الضعيف مابيتقالش عليه شغال', () => {
  L.record('wa5', 'am', { ok: true, traffic: 9 });
  assert.equal(L.bestOf('wa5', [{ id: 'am', label: 'أرمينيا' }]), null);
  assert.equal(L.stateOf('wa5', 'am').state, 'weak');
});

if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(pass + ' passed, 0 failed');
