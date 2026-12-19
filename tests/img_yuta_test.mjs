/* أوامر الصور: الفلتر بيرفض، السقف ٤٥ ثانية على مستوى البوت، ومفيش مفتاح ولا دفع. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imgy-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const G = await import('../lib/img_gen.js');
const P = await import('../plugins/ai/img_yuta.js');
const cmds = (Array.isArray(P.default) ? P.default : [P.default]).flatMap((h) => h.command || []);

await check('الأوامر نزلت', () => {
  for (const c of ['تخيل', 'صورة', 'رسم_انمي', 'شعار', 'فن_ذكي', 'تخيل2', 'تخيل3']) assert.ok(cmds.includes(c), 'ناقص ' + c);
});

await check('الفلتر بيرفض الوصف الممنوع', () => {
  assert.equal(G.imgUnsafe('صورة عادية لقطة'), false);
  assert.equal(G.imgUnsafe('nude girl'), true);
  assert.equal(G.imgUnsafe('صورة عريانة'), true);
});

await check('سقف ٤٥ ثانية على مستوى البوت', () => {
  assert.equal(G.IMG_COOLDOWN_MS, 45000);
  assert.equal(typeof G.imgWaitSec(), 'number');
});

await check('مفيش مفتاح في الملفات', () => {
  for (const f of ['lib/img_gen.js', 'plugins/ai/img_yuta.js']) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!/process\.env\.[A-Z_]*KEY/.test(s), 'مفتاح في ' + f);
    assert.ok(!/api[_-]?key\s*[:=]/i.test(s), 'مفتاح في ' + f);
  }
});

await check('safe=true موجود في الطلب', () => {
  assert.ok(/safe: 'true'/.test(fs.readFileSync('lib/img_gen.js', 'utf8')));
});

await check('.ارسم فضل مقفول', () => {
  assert.ok(/ERIN_RASM_ENABLED !== '1'/.test(fs.readFileSync('plugins/ai/rasm.js', 'utf8')));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
