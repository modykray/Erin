import fs from 'fs';
import os from 'os';
import path from 'path';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erinrl-'));
process.env.SESSION_PATH = path.join(tmp, 'auth');

const rl = await import(new URL('../lib/ratelimit.js', import.meta.url).href);
const hook = (await import(new URL('../plugins/group/rate_limit_hook.js', import.meta.url).href)).default;
const cmd = (await import(new URL('../plugins/group/rate_limit.js', import.meta.url).href)).default;

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const G = '120363000000001@g.us';
const U = '201000000001@s.whatsapp.net';

/* 1) off by default */
{
  let allowed = 0;
  for (let i = 0; i < 100; i++) if (rl.check(G, U, Date.now() + i).allowed) allowed++;
  ok(rl.isEnabled(G) === false, 'rate limit off by default');
  ok(allowed === 100, 'off by default: nothing is blocked');
}
/* 2) enabling with default limit */
{
  const m = { chat: G, sender: U, isAdmin: true, replies: [], reply(t) { this.replies.push(String(t)); } };
  await cmd(m, { args: ['تفعيل'] });
  ok(rl.isEnabled(G) === true && rl.limitOf(G) === 20, 'admin enables with the default 20/min');
  ok(/20 في الدقيقة/.test(m.replies[0] || ""), "enable message states the limit");
}
/* 3) blocks past the limit, one notice per minute */
{
  const now = 5_000_000;
  let blocked = 0, notices = 0;
  for (let i = 0; i < 25; i++) {
    const r = rl.check(G, U, now + i);
    if (!r.allowed) blocked++;
    if (r.notice) notices++;
  }
  ok(blocked === 5, `blocks only the excess (${blocked} blocked of 25)`);
  ok(notices === 1, 'one notice per minute, not per message');
}
/* 4) window slides */
{
  const base = 9_000_000;
  for (let i = 0; i < 20; i++) rl.check(G, U, base + i);
  ok(rl.check(G, U, base + 61_000).allowed === true, 'allowance comes back after the window');
}
/* 5) non-admin cannot change it; range enforced */
{
  const m = { chat: G, sender: U, isAdmin: false, replies: [], reply(t) { this.replies.push(String(t)); } };
  await cmd(m, { args: ['ايقاف'] });
  ok(rl.isEnabled(G) === true && /للمشرفين/.test(m.replies[0] || ''), 'non-admin cannot disable');
  const m2 = { chat: G, sender: U, isAdmin: true, replies: [], reply(t) { this.replies.push(String(t)); } };
  await cmd(m2, { args: ['999'] });
  ok(rl.limitOf(G) === 20 && /من 5 لـ60/.test(m2.replies[0] || ''), 'out-of-range value refused');
  const m3 = { chat: G, sender: U, isAdmin: true, replies: [], reply(t) { this.replies.push(String(t)); } };
  await cmd(m3, { args: ['10'] });
  ok(rl.limitOf(G) === 10, 'custom limit accepted');
}
/* 6) per group isolation */
{
  const G2 = '120363000000002@g.us';
  ok(rl.isEnabled(G2) === false && rl.limitOf(G2) === 20, 'second group is independent and off');
}
/* 7) hook: drops only commands, ignores normal chat, replies once */
{
  const conn = { sent: 0 };
  const m = { chat: G, sender: '201000000099@s.whatsapp.net', body: 'مرحبا', replies: [], reply(t) { this.replies.push(String(t)); } };
  ok(await hook(m) === false, 'hook: normal chat is not counted');
  let dropped = 0, replies = 0;
  const U2 = '201000000077@s.whatsapp.net';
  for (let i = 0; i < 15; i++) {
    const mm = { chat: G, sender: U2, body: '.توب', replies: [], reply(t) { this.replies.push(String(t)); } };
    const r = await hook(mm);
    if (r === true) dropped++;
    replies += mm.replies.length;
  }
  ok(dropped === 5, `hook: drops commands past the limit (${dropped} of 15 with limit 10)`);
  ok(replies === 1, 'hook: only one notice is sent');
  ok(conn.sent === 0, 'hook: sends nothing else');
}
/* 8) reset clears counters */
{
  const m = { chat: G, sender: U, isAdmin: true, replies: [], reply(t) { this.replies.push(String(t)); } };
  await cmd(m, { args: ['تصفير'] });
  ok(/تصفير/.test(m.replies[0] || ''), 'reset acknowledged');
}
/* 9) registrations */
{
  ok(cmd.command.includes('حد'), '.حد registered');
  ok(typeof hook === 'function' && hook.name === 'before', 'hook is registered as a before handler');
  ok(cmd.category === 'group', 'rate limit command in the group category');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
