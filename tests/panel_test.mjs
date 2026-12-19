/* لوحة التحكم: الباسورد، الجلسة، تنفيذ الأوامر، التاج للكل، وقفل الجروبات.
   الاختبار محلي بالكامل: بوت وهمي، من غير شبكة ومن غير واتساب. */
import assert from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';

const dir = mkdtempSync(join(tmpdir(), 'erin-panel-'));
process.env.DATA_DIR = dir;
process.env.TEST_BASE = 'https://example.test';
process.env.ERIN_OWNER_NUMBER = '201044019293';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const P = await import('../lib/panel.js');

const BOT = '201012345678:12@s.whatsapp.net';
const BOT_LID = '168659775398062:12@lid';
const GROUP = '120363413125594895@g.us';

const MEMBERS = [
  { id: '201044019293@s.whatsapp.net', admin: 'superadmin' },
  { id: '201001234567@s.whatsapp.net', admin: null },
  { id: '201009876543@s.whatsapp.net', admin: 'admin' },
  { id: BOT_LID, admin: 'admin' },
];

const makeSock = () => {
  const sent = [];
  const sock = {
    user: { id: BOT, lid: BOT_LID, name: 'Erin' },
    sent,
    async sendMessage(chat, payload, opts) { sent.push({ chat, payload, opts }); return { key: { id: 'M' + sent.length } }; },
    async groupMetadata() { return { participants: MEMBERS }; },
    async groupSettingUpdate(chat, v) { sent.push({ chat, setting: v }); },
    async groupFetchAllParticipating() {
      return {
        [GROUP]: { id: GROUP, subject: 'رغي vip', participants: MEMBERS, announce: true, restrict: false },
        '120363429103611910@g.us': { id: '120363429103611910@g.us', subject: 'اجتماع طارئ', participants: MEMBERS.slice(0, 2), announce: false },
      };
    },
  };
  return sock;
};

const makeClient = (sock, commands) => ({
  sock, Api: {},
  getCommand: (n) => commands[n],
  getAllCommands: () => Object.values(commands),
  commandSystem: { findCommand: (n) => commands[n] || null },
});

const mkReq = (method, bodyObj, headers = {}) => {
  const req = new EventEmitter();
  req.method = method;
  req.headers = { host: 'example.test', ...headers };
  req.socket = { remoteAddress: '9.9.9.9' };
  req.destroy = () => {};
  process.nextTick(() => {
    if (bodyObj !== undefined) req.emit('data', Buffer.from(JSON.stringify(bodyObj)));
    req.emit('end');
  });
  return req;
};
const mkRes = () => {
  const out = { code: 0, headers: {}, body: '' };
  const res = {
    writeHead(c, h) { out.code = c; Object.assign(out.headers, h || {}); return res; },
    setHeader(k, v) { out.headers[String(k).toLowerCase()] = v; },
    end(b) { out.body = b === undefined ? '' : String(b); },
  };
  return { res, out };
};

/* ===== الباسورد والجلسة ===== */
await check('الباسورد ١٦ حرف من الحروف المسموحة', () => {
  const pw = P.makePassword();
  assert.equal(pw.length, 16);
  assert.match(pw, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{16}$/);
  assert.notEqual(pw, P.makePassword());
});

await check('الباسورد بيتحفظ على الفوليوم ويفضل زي ما هو', () => {
  const a = P.panelPassword();
  assert.equal(a, P.panelPassword());
  assert.match(a, /^[A-Z2-9]{16}$/);
});

await check('رابط اللوحة', () => {
  assert.equal(P.panelUrl(), 'https://example.test/panel');
});

await check('الجلسة بتتحقق وبتفشل لو اتعدلت', () => {
  const pw = P.panelPassword();
  const s = P.makeSession(pw);
  assert.equal(P.verifySession(s, pw), true);
  assert.equal(P.verifySession(s + 'x', pw), false);
  assert.equal(P.verifySession('', pw), false);
  const [exp] = s.split('.');
  assert.equal(P.verifySession(exp + '.deadbeef', pw), false);
});

await check('جلسة منتهية مش بتعدي', () => {
  const pw = P.panelPassword();
  const old = String(Math.floor(Date.now() / 1000) - 10);
  assert.equal(P.verifySession(old + '.' + P.signExp(old, pw), pw), false);
});

await check('باسورد جديد بيقفل الجلسات القديمة', () => {
  const before = P.panelPassword();
  const s = P.makeSession(before);
  const now = P.rotatePassword();
  assert.notEqual(now, before);
  assert.equal(P.verifySession(s, P.panelPassword()), false);
  assert.equal(P.verifySession(P.makeSession(now), now), true);
});

/* ===== تحليل الأمر ===== */
await check('تحليل الأمر بالنقطة وبمن غيرها', () => {
  assert.deepEqual(P.parseCommandInput('.اوامر'), { name: 'اوامر', args: [], text: '' });
  assert.deepEqual(P.parseCommandInput('لوحة'), { name: 'لوحة', args: [], text: '' });
  assert.deepEqual(P.parseCommandInput('.تاج يا جماعة'), { name: 'تاج', args: ['يا', 'جماعة'], text: 'يا جماعة' });
  assert.equal(P.parseCommandInput('   '), null);
  assert.equal(P.parseCommandInput('.'), null);
});

/* ===== التنفيذ ===== */
const sock = makeSock();
let ranWith = null;
const commands = {
  'اوامر': async (m, ctx) => { ranWith = { chat: m.chat, sender: m.sender, text: ctx.text, isOwner: m.isOwner }; await m.reply('قائمة الأوامر'); },
  'تاج': async (m, ctx) => { ranWith = { chat: m.chat, text: ctx.text, args: ctx.args }; await m.reply('تمام'); },
};
const client = makeClient(sock, commands);

await check('تنفيذ أمر: بيتنفذ فعلًا ويرد في الجروب', async () => {
  const r = await P.runCommand(client, GROUP, '.اوامر');
  assert.equal(r.command, 'اوامر');
  assert.equal(r.sent, 1);
  assert.equal(ranWith.chat, GROUP);
  assert.equal(ranWith.sender, '201044019293@s.whatsapp.net');
  assert.equal(ranWith.isOwner, true);
  const last = sock.sent[sock.sent.length - 1];
  assert.equal(last.chat, GROUP);
  assert.equal(last.payload.text, 'قائمة الأوامر');
});

await check('تنفيذ أمر: الأمر بالوسائط', async () => {
  const r = await P.runCommand(client, GROUP, '.تاج يا جماعة');
  assert.equal(r.command, 'تاج');
  assert.equal(ranWith.text, 'يا جماعة');
});

await check('أمر مش موجود بيترفض', async () => {
  await assert.rejects(() => P.runCommand(client, GROUP, '.حاجة_مش_موجودة'), /unknown/);
});

await check('أمر فاضي بيترفض', async () => {
  await assert.rejects(() => P.runCommand(client, GROUP, '   '), /empty/);
});

await check('بوت مش متصل بيرفض التنفيذ', async () => {
  const c2 = makeClient({ user: null }, commands);
  await assert.rejects(() => P.runCommand(c2, GROUP, '.اوامر'), /offline/);
});

/* ===== التاج للكل ===== */
await check('التاج ظاهر: الأسماء + المنشنز، والبوت مستثنى', () => {
  const p = P.buildTagPayload(MEMBERS, 'خدوا بالكم', 'visible', sock);
  assert.equal(p.count, 3);
  assert.equal(p.mentions.length, 3);
  assert.ok(p.text.includes('@201001234567'));
  assert.ok(!p.text.includes('201012345678'));
  assert.ok(!p.mentions.some((m) => String(m).includes('201012345678')));
});

await check('التاج المخفي: منشنز من غير أسماء', () => {
  const p = P.buildTagPayload(MEMBERS, 'خدوا بالكم', 'hidden', sock);
  assert.equal(p.count, 3);
  assert.equal(p.text, 'خدوا بالكم');
  assert.equal(p.mentions.length, 3);
});

await check('التاج من غير نص بياخد نص افتراضي', () => {
  const p = P.buildTagPayload(MEMBERS, '', 'hidden', sock);
  assert.ok(p.text.length > 0);
});

await check('tagAll بيبعت رسالة واحدة فيها المنشنز', async () => {
  const s = makeSock();
  const r = await P.tagAll(s, GROUP, 'اهلا', 'visible');
  assert.equal(r.tagged, 3);
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].chat, GROUP);
  assert.equal(s.sent[0].payload.mentions.length, 3);
});

/* ===== قفل/فتح ===== */
await check('قفل الجروب = announcement وفتحه = not_announcement', async () => {
  const s = makeSock();
  await P.setAnnounce(s, GROUP, 'close');
  await P.setAnnounce(s, GROUP, 'open');
  assert.deepEqual(s.sent.map((x) => x.setting), ['announcement', 'not_announcement']);
  await assert.rejects(() => P.setAnnounce(s, GROUP, 'xxx'), /bad_action/);
});

/* ===== الرسالة الجماعية ===== */
await check('الرسالة الجماعية بتبعت لكل جروب بفاصل', async () => {
  const s = makeSock();
  const r = await P.broadcast(s, [GROUP, '120363429103611910@g.us', 'مش_جروب'], 'اهلا بيكم');
  assert.equal(r.length, 2);
  assert.ok(r.every((x) => x.ok));
  assert.equal(s.sent.length, 2);
  await assert.rejects(() => P.broadcast(s, [], 'x'), /no_groups/);
  await assert.rejects(() => P.broadcast(s, [GROUP], '  '), /empty/);
});

/* ===== الراوتر ===== */
P.installPanelRoute({ getClient: () => client });
const route = global.webRoutes.find((r) => r.prefix === '/panel');
const hit = async (method, path, opts = {}) => {
  const { res, out } = mkRes();
  const url = new URL('https://example.test' + path);
  await route.handler(mkReq(method, opts.body, opts.headers || {}), res, url);
  return out;
};
const cookieOf = (out) => {
  const sc = out.headers['set-cookie'] || '';
  const m = /erin_panel=([^;]+)/.exec(sc);
  return m ? decodeURIComponent(m[1]) : '';
};

await check('صفحة اللوحة بتتسلم من غير باسورد', async () => {
  const out = await hit('GET', '/panel');
  assert.equal(out.code, 200);
  assert.match(out.headers['content-type'], /text\/html/);
  assert.ok(out.body.includes('لوحة إيرن'));
  assert.ok(out.headers['content-security-policy']);
  assert.equal(out.headers['x-frame-options'], 'DENY');
});

await check('من غير جلسة: كل الـ API بيقول 401', async () => {
  for (const p of ['/panel/api/state', '/panel/api/commands', '/panel/api/log']) {
    const out = await hit('GET', p);
    assert.equal(out.code, 401, p);
  }
  const out = await hit('POST', '/panel/api/run', { body: { chat: GROUP, input: '.اوامر' } });
  assert.equal(out.code, 401);
});

await check('باسورد غلط مبيعديش', async () => {
  const out = await hit('POST', '/panel/api/login', { body: { password: 'WRONGWRONGWRONG1' } });
  assert.equal(out.code, 401);
  assert.equal(cookieOf(out), '');
});

await check('باسورد صح بيدي كوكي شغال', async () => {
  const out = await hit('POST', '/panel/api/login', { body: { password: P.panelPassword() } });
  assert.equal(out.code, 200);
  const c = cookieOf(out);
  assert.ok(c);
  assert.match(out.headers['set-cookie'], /HttpOnly/);
  assert.match(out.headers['set-cookie'], /SameSite=Strict/);
  assert.equal(P.verifySession(c, P.panelPassword()), true);
});

await check('الـ state بيرجع البوت والجروبات والأوامر', async () => {
  const c = cookieOf(await hit('POST', '/panel/api/login', { body: { password: P.panelPassword() } }));
  const out = await hit('GET', '/panel/api/state', { headers: { cookie: 'erin_panel=' + encodeURIComponent(c) } });
  assert.equal(out.code, 200);
  const d = JSON.parse(out.body);
  assert.equal(d.bot.number, '+201012345678');
  assert.equal(d.counts.groups, 2);
  assert.equal(d.counts.admins, 1);
  assert.ok(d.counts.commands >= 2);
  assert.equal(d.groups[0].subject, 'رغي vip');
});

await check('تنفيذ أمر من الـ API', async () => {
  const c = cookieOf(await hit('POST', '/panel/api/login', { body: { password: P.panelPassword() } }));
  const out = await hit('POST', '/panel/api/run', {
    body: { chat: GROUP, input: '.اوامر' },
    headers: { cookie: 'erin_panel=' + encodeURIComponent(c), origin: 'https://example.test' },
  });
  assert.equal(out.code, 200);
  const d = JSON.parse(out.body);
  assert.equal(d.ok, true);
  assert.equal(d.command, 'اوامر');
});

await check('معرف جروب غلط بيترفض', async () => {
  const c = cookieOf(await hit('POST', '/panel/api/login', { body: { password: P.panelPassword() } }));
  const out = await hit('POST', '/panel/api/run', {
    body: { chat: 'http://evil.example/x', input: '.اوامر' },
    headers: { cookie: 'erin_panel=' + encodeURIComponent(c) },
  });
  assert.equal(out.code, 400);
});

await check('POST من أوريجين تاني بيترفض', async () => {
  const c = cookieOf(await hit('POST', '/panel/api/login', { body: { password: P.panelPassword() } }));
  const out = await hit('POST', '/panel/api/run', {
    body: { chat: GROUP, input: '.اوامر' },
    headers: { cookie: 'erin_panel=' + encodeURIComponent(c), origin: 'https://evil.example' },
  });
  assert.equal(out.code, 403);
});

await check('قفل بعد محاولات دخول كتير', async () => {
  for (let i = 0; i < 8; i++) await hit('POST', '/panel/api/login', { body: { password: 'BAD' + i } });
  const out = await hit('POST', '/panel/api/login', { body: { password: P.panelPassword() } });
  assert.equal(out.code, 429);
  const d = JSON.parse(out.body);
  assert.equal(d.error, 'locked');
  assert.ok(d.waitSec > 0);
});

/* ===== الإضافة لـ index ===== */
await check('index.js بيركّب اللوحة وأمر .لوحة موجود', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const idx = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
  assert.ok(idx.includes("import { installPanelRoute } from './lib/panel.js'"));
  assert.ok(idx.includes('installPanelRoute({ getClient: () => client })'));
  assert.ok(existsSync(new URL('../plugins/owner/panel.js', import.meta.url)));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

