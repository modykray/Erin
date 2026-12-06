/* باتش الهوية: المكتبة فيها اسم "Pomni AI" ولينك is.gd ورقم wa.me
   مكتوبين جوّاها كافتراضي في رسايل الزراير. بنستبدلهم بهوية إيرين. */
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'node_modules', 'meowsab', 'dist', 'index.mjs');

const BRAND = 'Erin';
const SITE = 'https://erin-production-11ef7f8a.up.railway.app';
const WA = 'wa.me/201044013292';

const edits = [
  ['default button header name', 't?.button_title||"Pomni AI"', `t?.button_title||"${BRAND}"`],
  ['default bot name', 'nameBot:"Pomni AI"', `nameBot:"${BRAND}"`],
  ['default channel name', /nameChannel:"[^"]*"/, `nameChannel:"${BRAND}"`],
  ['tap target wa.me link', 'atob("d2EubWUvMjAxMDY2ODI2NzUw")', `"${WA}"`],
  ['is.gd short link', 'atob("aHR0cHM6Ly9pcy5nZC9HWUpCbDM=")', `"${SITE}"`],
];

try {
  let s = fs.readFileSync(file, 'utf8');
  let changed = 0;
  for (const [name, before, after] of edits) {
    const hit = before instanceof RegExp ? before.test(s) : s.includes(before);
    if (!hit) { console.log('[patch] brand', name, 'pattern not found, skipped'); continue; }
    s = before instanceof RegExp ? s.replace(before, after) : s.split(before).join(after);
    changed += 1;
    console.log('[patch] brand', name, 'ok');
  }
  if (changed) fs.writeFileSync(file, s);
  console.log('[patch] brand done, changed', changed);
} catch (e) {
  console.log('[patch] brand failed', e && e.message);
}
