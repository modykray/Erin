/* فيديو عشوائي: الأمر موجود، المصدر مجاني بدون مفتاح، ومفيش تيك توك وهمي. */
import assert from 'node:assert';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };
const src = fs.readFileSync('plugins/tools/random_video.js', 'utf8');

check('الأمر واسمه التاني', () => {
  assert.ok(/command = \['فيديو_عشوائي', 'فيد_عشوائي'\]/.test(src));
});

check('مصدر مجاني بدون مفتاح', () => {
  assert.ok(/random\.dog/.test(src));
  assert.ok(!/process\.env\.[A-Z_]*KEY/.test(src));
});

check('مفيش أمر تيك توك وهمي', () => {
  const cmdLine = (src.match(/handler\.command = \[[^\]]*\]/) || [''])[0];
  assert.ok(!/تيك_عشوائي/.test(cmdLine), 'أمر تيك اتضاف');
});

check('بيفلتر على mp4 بس', () => {
  assert.ok(/\\.mp4/.test(src));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
