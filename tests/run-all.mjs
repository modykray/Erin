/* مشغّل الاختبارات: كل ملف اختبار مستقل، من غير أي شبكة ومن غير أي مفاتيح.
   أي فشل بيرجّع كود خروج غير صفر عشان الـCI يوقف. */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter((f) => f.endsWith('_test.mjs')).sort();
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [join(here, f)], { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  const tail = (r.stdout || '').trim().split('\n').slice(-1)[0] || '';
  console.log(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${f} — ${tail}`);
  if (r.status !== 0) { bad++; if (r.stderr) console.log(r.stderr.split('\n').slice(-6).join('\n')); }
}
console.log(`\n${files.length} suites, ${bad} failing`);
process.exit(bad ? 1 : 0);
