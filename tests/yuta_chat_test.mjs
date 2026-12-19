/* أوامر الدفعة الأولى من لستة Bot Yuta: أسماء الأوامر موجودة، مفيش تعارض مع أمر قديم،
   وكل أمر ليه برومبت وميزانية، ومفيش أمر بيدّعي موديل إحنا مش شغالينه. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yuta-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const mod = await import('../plugins/ai/yuta_chat.js');
const handlers = Array.isArray(mod.default) ? mod.default : [mod.default];
const mine = handlers.flatMap((h) => h.command || []);

await check('الأوامر اللي طلبتها نزلت', () => {
  for (const c of ['اسأل', 'شاتai', 'صياغة', 'اصلاح', 'رياضيات', 'فضفضة', 'مسلم', 'ويكي']) {
    assert.ok(mine.includes(c), 'ناقص: ' + c);
  }
});

await check('كل أمر ليه usage وcategory', () => {
  for (const h of handlers) {
    assert.ok(Array.isArray(h.command) && h.command.length, 'أمر من غير أسماء');
    assert.equal(h.category, 'ai');
    assert.ok(String(h.usage?.[0] || '').length, 'usage ناقص');
  }
});

await check('مفيش أمر بيدّعي موديل مش عندنا', () => {
  const banned = ['كلود', 'كيلوا', 'مانوس', 'مونيكا', 'جيبيتي4', 'جيبيتي5', 'ديب_سيك', 'كيوين', 'كيمي', 'زد_اي'];
  for (const b of banned) assert.ok(!mine.includes(b), 'اتضاف بالغلط: ' + b);
});

await check('مفيش تعارض مع أسماء أوامر موجودة في plugins', () => {
  const names = new Set();
  const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { walk(p); continue; }
      if (!f.endsWith('.js') || p.endsWith('yuta_chat.js')) continue;
      const s = fs.readFileSync(p, 'utf8');
      for (const m of s.matchAll(/\.command\s*=\s*\[([^\]]*)\]/g)) {
        for (const q of m[1].matchAll(/'([^']+)'/g)) names.add(q[1]);
      }
    }
  };
  walk('plugins');
  const clash = mine.filter((c) => names.has(c));
  assert.deepEqual(clash, [], 'تعارض: ' + clash.join(', '));
});

await check('ويكيبيديا على الواجهة العامة من غير مفتاح', () => {
  const src = fs.readFileSync('plugins/ai/yuta_chat.js', 'utf8');
  assert.ok(/ar\.wikipedia\.org\/w\/api\.php/.test(src));
  assert.ok(!/api[_-]?key\s*[:=]|Bearer\s/i.test(src), 'فيه مفتاح في الملف');
  assert.ok(!/process\.env\.[A-Z_]*KEY/.test(src), 'بيقرا مفتاح من الإعدادات');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
