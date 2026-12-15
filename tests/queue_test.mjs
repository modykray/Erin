let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const Q = await import(new URL('../lib/cmd_queue.js', import.meta.url).href);

/* ===== التزامن والحدود ===== */
{
  const q = Q.createQueue({ maxConcurrent: 2, maxQueue: 1, timeoutMs: 200, perChatConcurrent: 1 });
  let running = 0; let peak = 0;
  const job = () => async () => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 30)); running--; return 'ok'; };
  const res = [q.push('g1', job()), q.push('g1', job())];
  ok(res.every((r) => r.ok), 'jobs accepted under the queue cap');
  const rejected = q.push('g2', job());
  ok(rejected.ok === false && rejected.reason === 'busy', 'queue cap rejects with busy instead of growing memory');
  await Promise.all(res.map((r) => r.promise));
  ok(peak <= 2, `concurrency never exceeded the cap (peak ${peak})`);
}
{
  /* نفس الجروب: شغل واحد بس في نفس الوقت */
  const q = Q.createQueue({ maxConcurrent: 4, maxQueue: 8, timeoutMs: 500, perChatConcurrent: 1 });
  let running = 0; let peak = 0;
  const job = async () => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 20)); running--; };
  await Promise.all([q.push('same', job).promise, q.push('same', job).promise, q.push('same', job).promise]);
  ok(peak === 1, `one heavy job per chat at a time (peak ${peak})`);
}
{
  /* عدالة: جروب زحمان ميزحلقش جروب مستني */
  const q = Q.createQueue({ maxConcurrent: 1, maxQueue: 10, timeoutMs: 500, perChatConcurrent: 1 });
  const order = [];
  const mk = (tag) => async () => { order.push(tag); await new Promise((r) => setTimeout(r, 10)); };
  const a1 = q.push('A', mk('A1'));
  const a2 = q.push('A', mk('A2'));
  const b1 = q.push('B', mk('B1'));
  await Promise.all([a1.promise, a2.promise, b1.promise]);
  ok(order.indexOf('B1') < order.indexOf('A2'), `fair between chats (order ${order.join(',')})`);
}
{
  /* مهلة: شغل بيعلّق بيتقطع */
  const q = Q.createQueue({ maxConcurrent: 1, maxQueue: 4, timeoutMs: 50, perChatConcurrent: 1 });
  const hang = () => new Promise(() => {});
  const r = q.push('T', hang);
  let err = null;
  try { await r.promise; } catch (e) { err = e; }
  ok(err?.code === 'ETIMEOUT', 'a stuck job times out');
  ok(q.snapshot().timedOut === 1, 'timeout counted in stats');
}
{
  /* الفشل مبيوقفش الطابور */
  const q = Q.createQueue({ maxConcurrent: 1, maxQueue: 4, timeoutMs: 300, perChatConcurrent: 1 });
  const bad = q.push('F', async () => { throw new Error('boom'); });
  const good = q.push('F', async () => 'fine');
  let failed = false;
  try { await bad.promise; } catch { failed = true; }
  ok(failed, 'failing job rejects');
  ok((await good.promise) === 'fine', 'queue keeps working after a failure');
  const s = q.snapshot();
  ok(s.failed === 1 && s.done === 1, 'stats separate failures from completions');
}

/* ===== القياس ===== */
{
  Q.resetTiming();
  Q.recordTiming('ثقيل', 6000);
  Q.recordTiming('ثقيل', 7000);
  Q.recordTiming('خفيف', 20);
  const snap = Q.timingSnapshot();
  const heavy = snap.find((x) => x.cmd === 'ثقيل');
  ok(heavy && heavy.n === 2 && heavy.over5s === 2, 'timing aggregates per command');
  ok(snap[0].cmd === 'ثقيل', 'sorted by total time so the real heavy ones surface first');
  ok(Q.timingSnapshot({ min: 3 }).length === 0, 'min-samples filter works');
}
{
  ok(Q.HEAVY_DEFAULT.size > 0 && Q.HEAVY_DEFAULT.has('ارسم'), 'default heavy list is a small explicit set, not whole categories');
}

/* ===== المفاتيح ===== */
{
  global.db = { groups: {} };
  const F = await import(new URL('../lib/flags.js', import.meta.url).href);
  process.env.ERIN_AUDIT_FILE = '/tmp/audit_test.jsonl';
  ok(F.isOn('g@x', 'dream') === false, 'flags default to off');
  ok(F.isOn('g@x', 'not_a_flag') === false, 'unknown flag is off');
  ok(F.setFlag('g@x', 'dream', true, 'owner').ok === true, 'owner can turn a known flag on');
  ok(F.isOn('g@x', 'dream') === true, 'flag reads back on for that chat only');
  ok(F.isOn('other@x', 'dream') === false, 'flag is scoped per chat');
  F.setFlag('g@x', 'dream', false, 'owner');
  ok(F.isOn('g@x', 'dream') === false, 'flag can be turned off again');
  ok(F.setFlag('g@x', 'nope', true).ok === false, 'unknown flag cannot be set');
}
console.log(`\n${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
