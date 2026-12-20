/* إعادة المحاولة على القطع العابر: 500 يستاهل محاولة، 401 لأ، والجلسة ماتتمسحش
   طول ما فيه محاولات باقية. */
import assert from 'node:assert';
import { isDead, shouldRetry, SessionRetry, installNukeGuard } from '../lib/session_retry.js';

let pass = 0, fail = 0;
const checks = [];
const check = (n, fn) => checks.push([n, fn]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

check('تصنيف الأكواد: 500 عابر و401 ميت', () => {
  assert.equal(shouldRetry(500, 'Stream Errored (ack)'), true);
  assert.equal(shouldRetry(428, ''), true);
  assert.equal(shouldRetry(401, ''), false);
  assert.equal(shouldRetry(403, ''), false);
  assert.equal(shouldRetry(440, ''), false);
  assert.equal(isDead(401, ''), true);
  assert.equal(isDead(500, 'Connection logged out'), true, 'رسالة logged out لازم تبقى ميتة');
  assert.equal(isDead(500, 'Stream Errored (ack)'), false);
});

check('العدّاد بيزيد وبعدين بيقف عند نهاية النافذة', () => {
  const r = new SessionRetry({ backoff: [1, 2, 3] });
  assert.deepEqual(r.plan('u').retry, true);
  assert.deepEqual(r.plan('u').retry, true);
  assert.deepEqual(r.plan('u').retry, true);
  assert.deepEqual(r.plan('u').retry, false, 'بعد 3 محاولات لازم يقف');
  assert.equal(r.attempts('u'), 4);
  r.reset('u');
  assert.equal(r.attempts('u'), 0);
});

const mkBot = (calls) => ({
  nuke: async () => { calls.nuked++; },
  restart: async () => { calls.restarted++; },
});

const runClose = async ({ code, raw, backoff = [1], attemptsBefore = 0, deleting = false }) => {
  const calls = { nuked: 0, restarted: 0 };
  const bot = mkBot(calls);
  const codes = new Map([[`u1`, code]]);
  const raws = new Map([[`u1`, raw]]);
  const retry = new SessionRetry({ backoff, log: () => {} });
  for (let i = 0; i < attemptsBefore; i++) retry.plan('u1');
  installNukeGuard({ uid: 'u1', bot, codeOf: (u) => codes.get(u), rawOf: (u) => raws.get(u), retry, log: () => {} });
  globalThis.erinDeletingUid = deleting ? 'u1' : null;
  await bot.nuke();
  await sleep(30);
  globalThis.erinDeletingUid = null;
  return { calls, retry };
};

check('500: الجلسة بتفضل وإعادة محاولة بتحصل', async () => {
  const { calls, retry } = await runClose({ code: 500, raw: 'Stream Errored (ack)', backoff: [1] });
  assert.equal(calls.nuked, 0, 'الجلسة اتمسحت على 500');
  assert.equal(calls.restarted, 1, 'مفيش إعادة محاولة');
  assert.equal(retry.attempts('u1'), 1);
});

check('401: مسح فوري بدون أي محاولة', async () => {
  const { calls } = await runClose({ code: 401, raw: 'logged out', backoff: [1] });
  assert.equal(calls.nuked, 1, '401 لازم يمسح فورًا');
  assert.equal(calls.restarted, 0, '401 ممنوع يعيد المحاولة');
});

check('500 بعد ما المحاولات خلصت: يعتبر جلسة ميتة ويتمسح', async () => {
  const { calls } = await runClose({ code: 500, raw: 'Stream Errored (ack)', backoff: [1, 1], attemptsBefore: 2 });
  assert.equal(calls.nuked, 1, 'لازم يمسح بعد نهاية المحاولات');
  assert.equal(calls.restarted, 0);
});

check('حذف متعمد من المالك بيعدي حتى لو الكود 500', async () => {
  const { calls } = await runClose({ code: 500, raw: 'Stream Errored (ack)', backoff: [1], deleting: true });
  assert.equal(calls.nuked, 1, 'الحذف اتعطل');
  assert.equal(calls.restarted, 0);
});

check('قطع مكرر بسرعة: ريستارت واحد مش اتنين', async () => {
  const calls = { nuked: 0, restarted: 0 };
  const bot = mkBot(calls);
  const retry = new SessionRetry({ backoff: [20], log: () => {} });
  installNukeGuard({ uid: 'u3', bot, codeOf: () => 500, rawOf: () => 'Stream Errored (ack)', retry, log: () => {} });
  await bot.nuke();
  await bot.nuke();
  await sleep(40);
  assert.equal(calls.restarted, 1, 'ريستار مكرر: ' + calls.restarted);
  assert.equal(calls.nuked, 0);
});

check('بعد اتصال ناجح العدّاد بيتصفّر', async () => {
  const calls = { nuked: 0, restarted: 0 };
  const bot = mkBot(calls);
  const retry = new SessionRetry({ backoff: [1, 1], log: () => {} });
  installNukeGuard({ uid: 'u2', bot, codeOf: () => 500, rawOf: () => 'Stream Errored (ack)', retry, log: () => {} });
  await bot.nuke();
  assert.equal(retry.attempts('u2'), 1);
  retry.reset('u2');  /* ده اللي بيحصل في ready */
  assert.equal(retry.attempts('u2'), 0);
});

for (const [n, fn] of checks) {
  try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
