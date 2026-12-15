/* .ملصقات: للمالك بس، والتسليم في الخاص بتاعه فقط — الجروب اللي اتكتب فيه الأمر مبيستقبلش ولا رسالة. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const GROUP = '120363400000000000@g.us';
const OWNER = '201044013292@s.whatsapp.net';

const mkM = (o = {}) => ({ chat: GROUP, sender: OWNER, text: '', reply: () => {}, react: () => {}, ...o });
const mkConn = () => { const sent = []; return { sent, sendMessage: async (jid, payload) => { sent.push({ jid, payload }); } }; };

globalThis.erinIsOwnerMsg = (m) => m.isOwner === true || (typeof m.sender === 'string' && m.sender === OWNER);

const { default: handler } = await import('../plugins/tools/stickers.js');

/* مالك في جروب، من غير كلمة بحث: كل الردود في الخاص */
{
  const m = mkM({ isOwner: true });
  const conn = mkConn();
  await handler(m, { conn, text: '' });
  check('owner: sends something', () => assert.ok(conn.sent.length >= 1));
  check('owner: every message goes to his DM', () => assert.ok(conn.sent.every((x) => x.jid === OWNER), JSON.stringify(conn.sent.map((x) => x.jid))));
  check('owner: nothing at all to the group', () => assert.equal(conn.sent.filter((x) => x.jid === GROUP).length, 0));
}

/* مالك بيبعت من جروب والرسالة جاية بـLID (زي الواقع): لازم يتحل للرقم ويوصل للخاص */
{
  const { learnLidPn } = await import('../lib/member.js');
  learnLidPn('168659775398062@lid', OWNER);
  const m = mkM({ isOwner: false, sender: '168659775398062@lid', key: { participant: '168659775398062@lid', remoteJid: GROUP } });
  const conn = mkConn();
  await handler(m, { conn, text: '' });
  check('lid owner: resolved to PN dm', () => assert.ok(conn.sent.every((x) => x.jid === OWNER)));
  check('lid owner: group still empty', () => assert.equal(conn.sent.filter((x) => x.jid === GROUP).length, 0));
}

/* مالك من غير أي jid قابل للتحديد: مفيش إرسال خالص (ممنوع fallback للجروب) */
{
  const m = mkM({ isOwner: true, sender: '999999999999999@lid' });
  const conn = mkConn();
  await handler(m, { conn, text: 'ضحك' });
  check('no dm resolvable: zero sends', () => assert.equal(conn.sent.length, 0));
}

/* غير المالك: صفر إرسال في أي مكان */
for (const [name, m] of [
  ['admin', mkM({ isAdmin: true, sender: '201111111111@s.whatsapp.net' })],
  ['developer', mkM({ isDeveloper: true, sender: '201111111111@s.whatsapp.net' })],
  ['member', mkM({ sender: '201111111111@s.whatsapp.net' })],
]) {
  const conn = mkConn();
  await handler(m, { conn, text: 'ضحك' });
  check(`${name}: zero sends anywhere`, () => assert.equal(conn.sent.length, 0));
}

/* المالك بيكتب من الخاص بتاعه (PN) — التسليم في نفس الشات */
{
  const m = { chat: OWNER, sender: OWNER, text: '', reply: () => {}, react: () => {}, key: {} };
  const conn = mkConn();
  await handler(m, { conn, text: '' });
  check('owner DM (PN): replies into the same DM', () => assert.ok(conn.sent.length >= 1 && conn.sent.every((x) => x.jid === OWNER)));
}

/* المالك بيكتب من الخاص والرسالة بـLID — لازم يبعت في الخاص برضه، مش جروب */
{
  const LID = '168659775398062@lid';
  const m = { chat: LID, sender: LID, text: '', reply: () => {}, react: () => {}, key: { remoteJid: LID } };
  const conn = mkConn();
  await handler(m, { conn, text: '' });
  check('owner DM (LID): sends into a private chat', () => assert.ok(conn.sent.length >= 1 && conn.sent.every((x) => !String(x.jid).endsWith('@g.us')), JSON.stringify(conn.sent.map((x) => x.jid))));
}

/* غير المالك في الخاص: صفر إرسال */
{
  const STRANGER = '201111111111@s.whatsapp.net';
  const m = { chat: STRANGER, sender: STRANGER, text: 'ضحك', reply: () => {}, react: () => {}, key: {} };
  const conn = mkConn();
  await handler(m, { conn, text: 'ضحك' });
  check('non-owner in DM: zero sends', () => assert.equal(conn.sent.length, 0));
}

/* مفيش مسار إرسال للجروب في الكود أصلاً */
{
  const src = (await import('node:fs')).readFileSync(new URL('../plugins/tools/stickers.js', import.meta.url), 'utf8');
  check('no send to m.chat anywhere', () => assert.ok(!/sendMessage\(\s*m\.chat/.test(src)));
  check('no m.reply to the group', () => assert.ok(!/m\.reply\(/.test(src)));
}

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
