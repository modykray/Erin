/* الهوكس لازم ترد بسوكت الرسالة نفسها (البوت الفرعي)، مش بـ client.sock.
   client.sock بيبقى null لما الجلسة الأساسية مسجلة خروج، والرد كان بيقع:
   Cannot read properties of null (reading 'sendMessage'). */
import fs from 'fs';
import assert from 'assert';

let pass = 0, fail = 0;
const check = async (name, fn) => { try { await fn(); pass++; console.log('  ok', name); } catch (e) { fail++; console.log('  FAIL', name, '-', e?.message); } };

const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');
const bodyOf = (name) => {
  const at = idx.indexOf('const ' + name + ' = async (m');
  assert.ok(at > 0, 'مفيش هوك ' + name);
  const end = idx.indexOf('\n};', at);
  return idx.slice(at, end);
};

await check('sockFor موجود وبيقدّم سوكت الرسالة', async () => {
  const at = idx.indexOf('const sockFor = (m, a) =>');
  assert.ok(at > 0, 'مفيش sockFor');
  const seg = idx.slice(at, at + 400);
  assert.ok(/a\.conn/.test(seg), 'مش بيقرا a.conn');
  assert.ok(/erinSock|client\.sock/.test(seg), 'مفيش fallback');
});

for (const hook of ['botHook', 'pvtHook', 'stickerHook', 'nomentionHook', 'khazHook', 'nickHook', 'tafaulHook']) {
  await check(hook + ' بيرد بسوكت الرسالة', async () => {
    const b = bodyOf(hook);
    assert.ok(/sockFor\(m, a\)/.test(b), 'مش بيستخدم sockFor');
    assert.ok(!/client\.sock/.test(b), 'لسه بيستخدم client.sock');
  });
}

await check('liveSock: الفحص الإداري مش بيقرا client.sock على طول', async () => {
  const at = idx.indexOf('const isGroupAdminMsg = async (m) => {');
  const end = idx.indexOf('\n};', at);
  const body = idx.slice(at, end);
  assert.ok(/liveSock\(\)/.test(body), 'لسه client.sock');
  assert.ok(!/client\.sock/.test(body), 'لسه بيستخدم client.sock');
});

await check('sub.js: بيسجّل آخر سوكت فرعي', async () => {
  const sub = fs.readFileSync(new URL('../sub.js', import.meta.url), 'utf8');
  const at = sub.indexOf("global.subBots.on('message'");
  assert.ok(at > 0);
  assert.ok(/globalThis\.erinSock = b\.sock/.test(sub.slice(at, at + 400)), 'مش بيسجل السوكت');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
