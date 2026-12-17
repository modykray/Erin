/* طابور الموديل النصي: معدل آمن أقل من الحد، إعادة محاولة بتأخير متزايد على 429/503،
   ولوج retry/giveup. الاختبار محلي بالكامل: مفيش شبكة ولا مفاتيح. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const G = await import('../lib/gemini.js');

check('safe rate stays under the hard limit', () => {
  assert.ok(G.LLM_LIMITS.safeRpm >= 1);
  assert.ok(G.LLM_LIMITS.safeRpm <= G.LLM_LIMITS.rpm, 'safe rpm above the hard rpm');
  assert.ok(G.LLM_LIMITS.safeRpm <= 8, 'safe rpm not tightened: ' + G.LLM_LIMITS.safeRpm);
});

check('retry budget and increasing backoff', () => {
  assert.ok(G.LLM_LIMITS.retries >= 3, 'fewer than 3 retries');
  assert.ok(G.LLM_LIMITS.backoffMs.length >= 3, 'need at least 3 backoff steps');
  for (let i = 1; i < G.LLM_LIMITS.backoffMs.length; i++) {
    assert.ok(G.LLM_LIMITS.backoffMs[i] > G.LLM_LIMITS.backoffMs[i - 1], 'backoff not increasing');
  }
  assert.ok(G.LLM_LIMITS.queueWaitMs > 0, 'no queue wait');
});

check('a full window makes the next request wait, a free one does not', () => {
  const now = Date.now();
  const rpm = 4;
  const empty = G.msUntilSlot([], now, rpm);
  assert.equal(empty, 0);
  const three = [now - 3000, now - 2000, now - 1000];
  assert.equal(G.msUntilSlot(three, now, rpm), 0);
  const four = [...three, now - 500];
  const wait = G.msUntilSlot(four, now, rpm);
  assert.ok(wait > 0 && wait <= 60000, 'bad wait: ' + wait);
  /* أقدم طلب عدّى الدقيقة، فالمكان فضي تاني */
  const old = [now - 61000, now - 2000, now - 1000, now - 500];
  assert.equal(G.msUntilSlot(old, now, rpm), 0);
});

check('retry and giveup are logged with the numbers', () => {
  const src = readFileSync('lib/gemini.js', 'utf8');
  assert.ok(/\[ERIN-LLM\] retry/.test(src), 'no retry log');
  assert.ok(/\[ERIN-LLM\] giveup/.test(src), 'no giveup log');
  assert.ok(/attempt, retriesLeft, waitMs/.test(src), 'retry log misses counters');
  assert.ok(/attempts, retries:/.test(src), 'giveup log misses counters');
});

check('the queue waits instead of failing when a slot is about to free', () => {
  const src = readFileSync('lib/gemini.js', 'utf8');
  assert.ok(/const throttle = async \(tag = 'main'\) =>/.test(src));
  assert.ok(/await sleep\(waitMs\)/.test(src), 'queue does not wait');
  assert.ok(/deadline/.test(src), 'no queue deadline');
});

check('env overrides reach the limits', () => {
  const r = spawnSync(process.execPath, ['-e', "import('./lib/gemini.js').then(m=>{console.log(JSON.stringify(m.LLM_LIMITS));process.exit(0)})"], {
    env: { ...process.env, GEMINI_RPM: '30', GEMINI_SAFE_RPM: '5', GEMINI_RETRIES: '4', GEMINI_QUEUE_WAIT_MS: '3000' },
    encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const lim = JSON.parse((r.stdout || '').trim().split('\n').pop() || '{}');
  assert.equal(lim.safeRpm, 5, 'safe rpm override ignored');
  assert.equal(lim.retries, 4, 'retries override ignored');
  assert.equal(lim.queueWaitMs, 3000, 'queue wait override ignored');
});

check('owner requests bypass the queue', () => {
  const g = readFileSync('lib/gemini.js', 'utf8');
  assert.ok(/throttleBypass/.test(g), 'no bypass helper');
  assert.ok(/opts\.priority \? throttleBypass\(tag\) : await throttle\(tag\)/.test(g), 'priority not wired in the chain');
  const v = readFileSync('lib/voicebot.js', 'utf8');
  assert.ok(/priority: !!m\.isOwner/.test(v), 'voice path does not pass owner priority');
  assert.ok(/priority: !!opts\.priority/.test(v), 'answerText does not forward priority');
});

check('voice answers are capped for speed', () => {
  const v = readFileSync('lib/voicebot.js', 'utf8');
  assert.ok(/VOICE_MAX_TOKENS \|\| 120/.test(v), 'token cap not tightened');
  assert.ok(/VOICE_MODEL_TIMEOUT_MS \|\| 12000/.test(v), 'model timeout not tightened');
});

check('a 5xx key is pushed down the order', () => {
  const g = readFileSync('lib/gemini.js', 'utf8');
  assert.ok(/state\.keyBad\[tag\] = Date\.now\(\)/.test(g), 'key health not recorded');
  assert.ok(/sort\(\(a, b\) => bad\(a\.tag\) - bad\(b\.tag\)\)/.test(g), 'keys not reordered by health');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
