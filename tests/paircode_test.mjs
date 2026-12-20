/* كود الاقتران الثابت: لازم 8 حروف، والمسارين (globalPairCode + atob) ياخدوا نفس الكود،
   والصلاحية زي ما هي (مفيش أي منطق بيمدّد أو بيعيد استخدام كود). */
import assert from 'node:assert';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PAIR_CODE } from '../lib/paircode.js';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

check('الكود 8 حروف', () => {
  assert.equal(PAIR_CODE.length, 8, 'PAIR_CODE=' + JSON.stringify(PAIR_CODE));
  assert.equal(PAIR_CODE, 'ERINBOTS');
});

check('SUB_PAIR_CODE=off بيرجع العشوائي', () => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', "import('./lib/paircode.js').then(m=>console.log(JSON.stringify(m.PAIR_CODE)))"], { env: { ...process.env, SUB_PAIR_CODE: 'off' }, encoding: 'utf8' }).trim();
  assert.equal(out, '""', 'طلع ' + out);
});

check('مسار globalPairCode بياخد الكود الثابت', () => {
  const s = fs.readFileSync('sub.js', 'utf8');
  assert.ok(/const code = PAIR_CODE \|\| randomPairCode\(\)/.test(s), 'sub.js لسه بيولّد عشوائي بس');
});

check('مسار atob بياخد الكود الثابت', () => {
  const s = fs.readFileSync('lib/relink.js', 'utf8');
  assert.ok(/PAIR_CODE \|\| randPairCode\(\)/.test(s), 'relink.js لسه عشوائي بس');
});

check('مفيش إعادة استخدام لكود منتهي (مفيش كاش كود)', () => {
  for (const f of ['sub.js', 'lib/relink.js', 'lib/install_web.js']) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!/savedCode|reuseCode|lastPairCode\s*=/.test(s), f + ' فيه كاش لكود');
  }
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
