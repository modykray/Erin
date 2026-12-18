/* رد على فويس شخصية لازم يشتغل من البوت الفرعي: الهوك لازم ياخد سوكت الرسالة نفسها.
   قبل كده كان sock: () => client.sock، ولما الجلسة الأساسية تبقى مسجلة خروج بيرجع no-sock. */
import fs from 'fs';
import assert from 'assert';

let pass = 0, fail = 0;
const check = async (name, fn) => { try { await fn(); pass++; console.log('  ok', name); } catch (e) { fail++; console.log('  FAIL', name, '-', e?.message); } };

const vth = fs.readFileSync(new URL('../lib/voice_thread.js', import.meta.url), 'utf8');
const dm = fs.readFileSync(new URL('../lib/voice_dm_hook.js', import.meta.url), 'utf8');
const jrb = fs.readFileSync(new URL('../lib/jarbou3_hook.js', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');

await check('voice_thread: الهوك بياخد (m, a) وبيقرا السوكت بيهم', async () => {
  assert.ok(/const hook = async \(m, a\) =>/.test(vth), 'الهوك مش بياخد a');
  assert.ok(/sock\(m, a\)/.test(vth), 'مش بينادي sock(m, a)');
  assert.ok(!/sock\(\)/.test(vth), 'لسه بينادي sock()');
});

await check('voice_dm + jarbou3: نفس الحكاية', async () => {
  assert.ok(/sock\(m, a\)/.test(dm), 'dm مش بياخد السوكت');
  assert.ok(/sock\(m, a\)/.test(jrb), 'jarbou3 مش بياخد السوكت');
});

await check('index.js بيربط التلاتة بـ sockFor', async () => {
  for (const name of ['makeVoiceDmHook', 'makeVoiceThreadHook', 'makeJarbou3Hook']) {
    const at = idx.indexOf(name + '({');
    assert.ok(at > 0, 'مفيش ' + name);
    const seg = idx.slice(at, at + 200);
    assert.ok(/sock: \(m, a\) => sockFor\(m, a\)/.test(seg), name + ' لسه بـ client.sock');
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
