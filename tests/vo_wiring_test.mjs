/* الهوك لازم يكون مربوط بستريم السوكيت مش بهوكس الأوامر بس:
   المكتبة مش بتشغّل هوكس الأوامر على رسالة من غير بادئة أمر، فميديا «المرة الواحدة» كانت بتضيع. */
import fs from 'fs';
import assert from 'assert';

let pass = 0, fail = 0;
const check = async (name, fn) => { try { await fn(); pass++; console.log('  ok', name); } catch (e) { fail++; console.log('  FAIL', name, '-', e?.message); } };

const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');
const sub = fs.readFileSync(new URL('../sub.js', import.meta.url), 'utf8');

await check('index.js: الالتقاط جوّه messages.upsert', async () => {
  let at = idx.indexOf("sock.ev.on('messages.upsert'");
  assert.ok(at > 0, 'مفيش listener');
  let hit = false;
  while (at > 0 && !hit) {
    if (/captureViewOnce\(/.test(idx.slice(at, at + 4000))) hit = true;
    at = idx.indexOf("sock.ev.on('messages.upsert'", at + 1);
  }
  assert.ok(hit, 'الالتقاط مش جوّه الستريم');
});

await check('sub.js: الالتقاط جوّه حدث رسائل البوت الفرعي', async () => {
  const at = sub.indexOf("global.subBots.on('message'");
  assert.ok(at > 0, 'مفيش listener للفرعي');
  const seg = sub.slice(at, at + 600);
  assert.ok(/captureViewOnce\(/.test(seg), 'الالتقاط مش مربوط بالفرعي');
});

await check('sub.js: الالتقاط قبل فلتر النص الفاضي', async () => {
  const at = sub.indexOf('captureViewOnce(msg)');
  const ret = sub.indexOf('if (!sock || !body) return;');
  assert.ok(at > 0 && ret > 0 && at < ret, 'الالتقاط بعد الفلتر');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
