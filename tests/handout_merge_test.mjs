/* طلب أرقام تانية مايلغيش الأرقام اللي لسه مستنية كود:
   كود الرقم القديم لازم يفضل matched بعد الريفريش. */
import assert from 'node:assert';
import * as S from '../lib/numbers/state.js';

let pass = 0; const fails = [];
const check = (name, fn) => { try { fn(); pass++; } catch (e) { fails.push(name + ' — ' + e.message); } };

const chat = '120363000000000001@g.us';
S.watchNumbers(chat, [{ number: '972567659293' }, { number: '972567588204' }]);
S.watchNumbers(chat, [{ number: '972560000580' }, { number: '972560000631' }, { number: '972560000824' }]);

check('الأرقام القديمة لسه مفتوحة بعد الريفريش', () => {
  const nums = S.handoutEntries().filter((e) => e.chat === chat).map((e) => String(e.number));
  assert.ok(nums.includes('972567659293'), 'الرقم القديم اتشال: ' + nums.join(','));
  assert.ok(nums.includes('972560000824'), 'الرقم الجديد مش موجود: ' + nums.join(','));
  assert.equal(nums.length, 5, 'العدد غلط: ' + nums.length);
});

check('الكود القديم بيطابق', () => {
  const d = '972567659293';
  const hit = S.handoutEntries().some((e) => String(e.number) === d && Date.now() <= (e.until || 0));
  assert.ok(hit, 'مش مطابق');
});

check('dropNumber بيشيل الرقم من الانتظار', () => {
  S.dropNumber(chat, '972567659293');
  const nums = S.handoutEntries().filter((e) => e.chat === chat).map((e) => String(e.number));
  assert.ok(!nums.includes('972567659293'));
  assert.equal(nums.length, 4);
});

if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(pass + ' passed, 0 failed');
