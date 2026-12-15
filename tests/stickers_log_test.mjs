/* لوج الملصقات ممنوع يحتوي كلمة البحث نفسها — الأرقام والعدد كفاية. */
import assert from 'node:assert';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../lib/stickers.js', import.meta.url), 'utf8');
const lines = src.split('\n').filter((l) => /LOG\(/.test(l) && /term|en\b/.test(l));
let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

check('no LOG line carries the raw term', () => {
  for (const l of lines) assert.ok(!/\bterm:\s*String\(term\)/.test(l), l.trim());
});
check('retry-en logs length only', () => assert.ok(!/LOG\('retry-en',\s*en\)/.test(src)));
check('pack logs qlen', () => assert.ok(/LOG\('pack'[\s\S]{0,160}qlen/.test(src)));

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
