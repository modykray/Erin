/* حدود .سونو: حصة المستخدم + سقف البوت كله + الكولداون + رسالة الإصلاح في .صنع. */
import assert from 'node:assert';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suno-'));
process.env.SESSION_PATH = path.join(dir, 'session.json');
const L = await import('../lib/song/suno_limit.js');
const make = (await import('../plugins/ai/song_make.js')).default;

let pass = 0; const fails = [];
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fails.push(n + ' — ' + e.message); } };

const NOW = Date.now();
const env = { SUNO_USER_DAILY: '2', SUNO_GLOBAL_DAILY: '3' };

await check('حصة المستخدم بتقفل عند الحد', () => {
  L._reset();
  assert.equal(L.takeBoth('u1', NOW, env).ok, true);
  assert.equal(L.takeBoth('u1', NOW, env).ok, true);
  const third = L.takeBoth('u1', NOW, env);
  assert.equal(third.ok, false);
  assert.equal(third.reason, 'user');
});

await check('السقف العام بيقفل قبل ما الكريدت يخلص', () => {
  L._reset();
  assert.equal(L.takeBoth('a', NOW, env).ok, true);
  assert.equal(L.takeBoth('b', NOW, env).ok, true);
  assert.equal(L.takeBoth('c', NOW, env).ok, true);
  const fourth = L.takeBoth('d', NOW, env);
  assert.equal(fourth.ok, false);
  assert.equal(fourth.reason, 'global');
  assert.equal(L.globalRemaining(NOW, env), 0);
});

await check('refundBoth بيرجّع الحصة والسقف', () => {
  L._reset();
  L.takeBoth('x', NOW, env);
  assert.equal(L.totalUsed(NOW), 1);
  L.refundBoth('x', NOW);
  assert.equal(L.totalUsed(NOW), 0);
  assert.equal(L.remaining('x', NOW, env), 2);
});

await check('markUsed/lastUsedAt بيتحفظوا', () => {
  L._reset();
  L.markUsed('z', NOW);
  assert.equal(L.lastUsedAt('z', NOW), NOW);
  assert.equal(L.lastUsedAt('other', NOW), 0);
});

await check('.صنع بيرد برسالة الإصلاح من غير أي محاولة توليد', async () => {
  const replies = [];
  const m = { chat: 'g@g.us', sender: '201000000000@s.whatsapp.net', reply: async (t) => { replies.push(t); }, key: {} };
  const conn = { sendMessage: async () => { throw new Error('ممنوع أي إرسال في وضع الإصلاح'); } };
  await make(m, { conn, text: '' });
  assert.equal(replies.length, 1, 'عدد الردود: ' + replies.length);
  assert.ok(/تحت الإصلاح/.test(replies[0]), 'الرسالة مش واضحة: ' + replies[0]);
  assert.ok(/سونو/.test(replies[0]), 'مش بيقول البديل');
});

if (fails.length) { console.error('FAILURES\n' + fails.join('\n')); process.exit(1); }
console.log('ALL PASS — ' + pass + ' passed, 0 failed');
