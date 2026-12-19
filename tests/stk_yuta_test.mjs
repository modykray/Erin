/* ستيكرات نصية محلية: الرسم شغال، المقاس 512 webp، والأوامر موجودة من غير تعارض. */
import assert from 'node:assert';
import fs from 'node:fs';
import sharp from 'sharp';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const B = await import('../lib/brat.js');
const P = await import('../plugins/tools/stk_yuta.js');
const cmds = (Array.isArray(P.default) ? P.default : [P.default]).flatMap((h) => h.command || []);

await check('الأوامر نزلت', () => {
  for (const c of ['bratwhite', 'bratgreen', 'brathd', 'bratbahlil', 'bratcewek', 'bratpatrick', 'bratsquidward', 'انمي_برات', 'نص_ملصق', 'qc', 'smeme', 'لملصق']) {
    assert.ok(cmds.includes(c), 'ناقص ' + c);
  }
});

await check('الستيكر 512 webp والنص بيرسم فعلًا', async () => {
  const png = await B.renderTextSticker('اختبار الرسم', B.BRAT_STYLES.bratgreen);
  const webp = await B.toSticker(png);
  const meta = await sharp(webp).metadata();
  assert.equal(meta.width, 512);
  assert.equal(meta.height, 512);
  assert.equal(meta.format, 'webp');
  const st = await sharp(webp).stats();
  /* خلفية #8ace00 معناها G عالي جدًا؛ وجود نص أسود بينزّل المتوسط */
  assert.ok(st.channels[1].mean < 205, 'النص مش باين (الخلفية فاضية)');
});

await check('كل الستايلات بتترسم', async () => {
  for (const [k, st] of Object.entries(B.BRAT_STYLES)) {
    const png = await B.renderTextSticker('تجربة', st);
    assert.ok(png.length > 1000, 'فاضي: ' + k);
  }
});

await check('مفيش مصدر خارجي ولا مفتاح', () => {
  for (const f of ['lib/brat.js', 'plugins/tools/stk_yuta.js']) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!/fetch\(|https:\/\/(?!www\.w3\.org)/.test(s), 'فيه مصدر خارجي في ' + f);
    assert.ok(!/process\.env\.[A-Z_]*KEY/.test(s), 'فيه مفتاح في ' + f);
  }
});

await check('مفيش تعارض مع أمر موجود', () => {
  const names = new Set();
  const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = `${d}/${f}`;
      if (fs.statSync(p).isDirectory()) { walk(p); continue; }
      if (!f.endsWith('.js') || p.endsWith('stk_yuta.js')) continue;
      const s = fs.readFileSync(p, 'utf8');
      for (const m of s.matchAll(/\.command\s*=\s*\[([^\]]*)\]/g)) for (const q of m[1].matchAll(/'([^']+)'/g)) names.add(q[1]);
    }
  };
  walk('plugins');
  const clash = cmds.filter((c) => names.has(c));
  assert.deepEqual(clash, [], 'تعارض: ' + clash.join(', '));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
