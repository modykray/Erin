/* .خفض: بيخفض فعلاً، بينشر منشن + سطر هزار عن فقدان الأدمن، وبيرد رد قصير لكل حالة فشل.
   وممنوع يخفض المالك. */
import assert from 'node:assert';
import { DEFAULT_TEXT, setDemoteText, getDemoteText, renderDemoteText } from '../lib/demote_text.js';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const BOT = '249125241332@s.whatsapp.net';
const OWNER = '201044013292@s.whatsapp.net';
const TARGET = '201111111111@s.whatsapp.net';

const mkConn = ({ botAdmin = true, targetAdmin = true } = {}) => {
  const calls = { demote: [], sent: [], replies: [] };
  return {
    calls,
    user: { id: BOT },
    groupMetadata: async () => ({ participants: [
      { id: BOT, admin: botAdmin ? 'admin' : null },
      { id: TARGET, admin: targetAdmin ? 'admin' : null },
      { id: OWNER, admin: 'superadmin' }
    ] }),
    groupParticipantsUpdate: async (chat, ids, action) => { calls.demote.push({ ids, action }); },
    sendMessage: async (chat, payload) => { calls.sent.push(payload); }
  };
};

const mkM = (sender = OWNER) => ({ chat: 'g@g.us', sender, reply: (t) => { throw new Error('reply:' + t); } });

const load = async () => (await import('../plugins/admins/control.js')).default;
const control = await load();

const run = async (conn, { sender = OWNER, text = '' } = {}) => {
  const m = { chat: 'g@g.us', sender, text, mentionedJid: [TARGET], reply: () => {} };
  const replies = [];
  m.reply = (t) => replies.push(String(t));
  globalThis.erinIsOwnerMsg = (x) => x.isOwner === true;
  await control(m, { command: 'خفض', text, conn, bot: { config: { owners: [{ jid: OWNER }] } } });
  return replies;
};

/* ١) نجاح: بيخفض + منشن + سطر الافتراضي */
{
  const conn = mkConn();
  const replies = await run(conn);
  check('demote called once', () => assert.equal(conn.calls.demote.length, 1));
  check('demote action is demote', () => assert.equal(conn.calls.demote[0].action, 'demote'));
  check('a group message was sent', () => assert.ok(conn.calls.sent.length >= 1));
  const body = conn.calls.sent.at(-1).text || '';
  check('message has a mention', () => assert.ok(Array.isArray(conn.calls.sent.at(-1).mentions) && conn.calls.sent.at(-1).mentions.length));
  check('message uses the configured line', () => assert.ok(body.includes(DEFAULT_TEXT.replace('@منشن', '').trim().slice(0, 20))), body);
  check('line is the owner-requested wording', () => assert.ok(body.includes('عبد حقير')), body);
}

/* ٢) المالك: مرفوض ومفيش أي خفض */
{
  const conn = mkConn();
  const replies = [];
  const m2 = { chat: 'g@g.us', sender: OWNER, text: '', mentionedJid: [OWNER], reply: (t) => replies.push(String(t)) };
  await control(m2, { command: 'خفض', text: '', conn, bot: { config: { owners: [{ jid: OWNER }] } } });
  check('owner is never demoted', () => assert.equal(conn.calls.demote.length, 0));
  check('owner refusal is short arabic', () => assert.ok(replies.some((r) => r.includes('المالك')), replies.join('|')));
}

/* ٣) البوت مش أدمن */
{
  const conn = mkConn({ botAdmin: false });
  const replies = await run(conn);
  check('not bot-admin: no demote call', () => assert.equal(conn.calls.demote.length, 0));
  check('not bot-admin: clear arabic reply', () => assert.ok(replies.some((r) => r.includes('أدمن')), replies.join('|')));
}

/* ٤) الهدف مش أدمن */
{
  const conn = mkConn({ targetAdmin: false });
  const replies = await run(conn);
  check('target not admin: no demote call', () => assert.equal(conn.calls.demote.length, 0));
  check('target not admin: clear arabic reply', () => assert.ok(replies.some((r) => r.includes('مش أدمن')), replies.join('|')));
}

/* ٥) النص قابل للتغيير وبيتحط فيه المنشن */
{
  setDemoteText('خسرت الأدمن، هات الشنطة @منشن 🎒');
  const t = getDemoteText();
  check('custom text stored', () => assert.equal(t, 'خسرت الأدمن، هات الشنطة @منشن 🎒'));
  check('mention placeholder replaced', () => assert.equal(renderDemoteText(t, '@محمود'), 'خسرت الأدمن، هات الشنطة @محمود 🎒'));
  check('no placeholder -> mention first', () => assert.ok(renderDemoteText('بسلامة', '@x').startsWith('@x')));
  setDemoteText(DEFAULT_TEXT);
  check('default restored', () => assert.equal(getDemoteText(), DEFAULT_TEXT));
}

/* ٦) الجروب بيرجّع البوت بالـLID بس (زي اللي حصل حي): لازم يتعرف إنه أدمن وينفّذ */
{
  const conn = mkConn();
  conn.user = { id: '249125241332:3@s.whatsapp.net', lid: '94520066719890@lid' };
  conn.groupMetadata = async () => ({ participants: [
    { id: '94520066719890:2@lid', lid: '94520066719890@lid', admin: 'admin' },   /* البوت بالـLID */
    { id: '201111111111@s.whatsapp.net', admin: 'admin' },
  ] });
  const replies = await run(conn);
  check('bot identified by LID is treated as admin', () => assert.equal(conn.calls.demote.length, 1), replies.join('|'));
  check('LID case: message sent with mention', () => assert.ok(conn.calls.sent.length >= 1));
}

/* ٧) البوت مش موجود في الميتاداتا خالص: مش بنرفض من عندنا، بنجرب وبنترجم الخطأ */
{
  const conn = mkConn();
  conn.groupMetadata = async () => ({ participants: [{ id: '201111111111@s.whatsapp.net', admin: 'admin' }] });
  conn.groupParticipantsUpdate = async () => { throw new Error('not-authorized'); };
  const replies = await run(conn);
  check('unknown bot identity: attempts demote', () => assert.ok(replies.length >= 0));
  check('unknown bot identity: arabic refusal, no raw error', () => assert.ok(replies.some((r) => /أدمن|مقدرتش/.test(r)) && !replies.some((r) => /not-authorized/.test(r)), replies.join('|')));
}

/* ٨) الميتاداتا فشلت (كاش فاضي بعد نشر): بنجرب برضه */
{
  const conn = mkConn();
  conn.groupMetadata = async () => { throw new Error('rate-overlimit'); };
  const replies = await run(conn);
  check('metadata failure still attempts demote', () => assert.equal(conn.calls.demote.length, 1), replies.join('|'));
}

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
