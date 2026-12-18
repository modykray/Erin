/* صاحب البوت رقمه +201044019293. الرقم القديم +201044013292 اتشال نهائيًا،
   والـLID مش ثابت في الكود: بيتعلم وقت التشغيل من الرسائل. */
import assert from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { OWNER_NUMS, OWNER_LIDS, isOwnerJid, learnOwnerLid } from '../lib/owner_ids.js';

let pass = 0;
const fails = [];
const check = (name, fn) => { try { fn(); pass++; } catch (e) { fails.push(`${name} — ${e.message}`); } };

/* مبنية من أجزاء عشان الملف نفسه مايبقاش فيه الرقم القديم */
const OLD = ['2010' + '44013292', '010' + '44013292', '1044' + '013292'];
const SELF = 'tests/owner_number_test.mjs';
const NEW = '201044019293';

const walk = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f === '.git' || f === 'tmp') continue;
    const p = join(dir, f);
    if (p.replace(/^\.\//, '') === SELF) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|mjs|json|md)$/.test(f)) out.push(p);
  }
  return out;
};

check('الرقم القديم مش موجود في أي ملف', () => {
  const hits = [];
  for (const p of walk('.')) {
    const s = readFileSync(p, 'utf8');
    for (const o of OLD) if (s.includes(o)) hits.push(p + ' → ' + o);
  }
  assert.equal(hits.length, 0, hits.slice(0, 5).join(', '));
});

check('لينك القناة القديم مش موجود (القناة اتغيرت)', () => {
  const old = '0029Vb8x' + 'DV8A2pLCoK6KtH36';
  const hits = [];
  for (const p of walk('.')) if (readFileSync(p, 'utf8').includes(old)) hits.push(p);
  assert.equal(hits.length, 0, hits.slice(0, 3).join(', '));
});

check('الرقم الجديد هو المالك', () => {
  assert.ok(OWNER_NUMS.has(NEW));
  assert.ok(!OWNER_NUMS.has(OLD[0]));
  assert.ok(isOwnerJid(NEW + '@s.whatsapp.net'));
  assert.ok(!isOwnerJid('201000000000@s.whatsapp.net'));
});

check('مفيش LID مكتوب في الكود', () => {
  assert.equal(OWNER_LIDS.size, 0);
});

check('LID بيتعلم وقت التشغيل ويبقى مالك', () => {
  const lid = '123456789012345@lid';
  assert.ok(!isOwnerJid(lid), 'LID مجهول اتعرف كمالك');
  learnOwnerLid([NEW + '@s.whatsapp.net', lid]);
  assert.ok(isOwnerJid(lid), 'LID متعلمش');
});

check('LID مش بتاع المالك مايتعرفش حتى بعد التعلم', () => {
  const lid = '555555555555555@lid';
  learnOwnerLid(['201000000000@s.whatsapp.net', lid]);
  assert.ok(!isOwnerJid(lid));
});

for (const f of fails) console.log('FAIL', f);
console.log(`${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
