/* أوامر الاستعلام: موجودة بأسمائها، واجهات مجانية بدون مفتاح، ومفيش الأوامر المرفوضة. */
import assert from 'node:assert';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };
const src = fs.readFileSync('plugins/tools/lookup_yuta.js', 'utf8');

check('الأوامر المعتمدة موجودة', () => {
  for (const c of ['بحث_روبلوكس', 'تجسس_روبلوكس', 'تجسس_جيثب', 'تجسس_نبيإم', 'تجسس_جينشين', 'تجسس_يوتيوب']) {
    assert.ok(src.includes(`'${c}'`), 'ناقص ' + c);
  }
});

check('الأوامر المرفوضة مش موجودة', () => {
  for (const c of ['تجسس_واتساب', 'تجسس_انستغرام', 'تجسس_فيسبوك', 'تجسس_تويتر', 'تجسس_تيكتوك', 'تجسس_ديسكورد']) {
    const cmdLine = (src.match(/\.command = \[[^\]]*\]/g) || []).join(' ');
    assert.ok(!cmdLine.includes(c), 'اتضاف: ' + c);
  }
});

check('مفيش مفاتيح ولا تسجيل دخول', () => {
  assert.ok(!/process\.env\.[A-Z_]*KEY/.test(src));
  assert.ok(!/authorization|bearer|token/i.test(src));
});

check('مفيش إيميل ولا رقم تليفون في المخرجات', () => {
  assert.ok(!/email|phone/i.test(src));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
