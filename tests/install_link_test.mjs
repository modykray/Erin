/* .اعمل_بوت: أمر عام بيبعت لينك التنصيب + ٣ خطوات، وبيحترم قفل التنصيب، ومش بيعمل أي تنصيب بنفسه. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instlink-'));
process.env.DATA_DIR = dir;
const cmd = (await import('../plugins/info/install_link.js')).default;

let pass = 0; const fails = [];
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fails.push(n + ' — ' + e.message); } };

const mkM = () => {
  const out = [];
  return { out, m: { chat: 'g@g.us', sender: '201000000001@s.whatsapp.net', reply: async (t) => { out.push(t); } } };
};

await check('بيبعت اللينك و٣ خطوات بالعربي', async () => {
  const { out, m } = mkM();
  await cmd(m, {});
  assert.equal(out.length, 1, 'عدد الردود: ' + out.length);
  const t = out[0];
  assert.ok(t.includes('https://erin-ams-production.up.railway.app/install'), 'اللينك مش موجود');
  assert.ok(/١\)/.test(t) && /٢\)/.test(t) && /٣\)/.test(t), 'الخطوات مش ٣');
  assert.ok(/كود ربط من ٨ حروف/.test(t), 'مفيش شرح الكود');
  assert.ok(/الأجهزة المرتبطة/.test(t), 'مفيش مكان إدخال الكود');
});

await check('أمر عام: مش ownerOnly', () => {
  assert.ok(!cmd.ownerOnly, 'الأمر مقفول على المطور');
});

await check('ظاهر في قائمة .اوامر (usage + category)', () => {
  assert.deepEqual(cmd.usage, ['اعمل_بوت']);
  assert.equal(cmd.category, 'info');
  assert.ok(Array.isArray(cmd.command) && cmd.command.includes('اعمل_بوت'));
});

await check('قفل التنصيب: بيقول مقفول ومش بيبعت اللينك', async () => {
  process.env.SUB_INSTALL_OFF = '1';
  try {
    const { out, m } = mkM();
    await cmd(m, {});
    assert.equal(out.length, 1);
    assert.ok(/مقفول/.test(out[0]), 'مفيش رسالة قفل: ' + out[0]);
    assert.ok(!out[0].includes('/install'), 'بيبعت اللينك وهو مقفول');
  } finally { delete process.env.SUB_INSTALL_OFF; }
});

await check('مش بيلمس .تنصيب القديم', () => {
  assert.ok(!cmd.command.includes('تنصيب'), 'بياخد اسم الأمر القديم');
});

if (fails.length) { console.error('FAILURES\n' + fails.join('\n')); process.exit(1); }
console.log('ALL PASS — ' + pass + ' passed, 0 failed');
