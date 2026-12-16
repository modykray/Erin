/* .خيانه: منشن/رد → بيقول كام مرة خانك وحبّه صادق ولا لأ.
   من غير منشن → اتنين عشوائيين وواحد خان التاني. مفيش أي ID خام ومفيش اتهام بجد. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const handler = (await import('../plugins/group/khiyana.js')).default;

const MEMBERS = [
  { id: '201111111111@s.whatsapp.net' },
  { id: '201222222222@s.whatsapp.net' },
  { id: '201333333333@s.whatsapp.net' },
  { id: '201444444444@s.whatsapp.net' },
];

const mk = ({ sender = '201111111111@s.whatsapp.net', mention, reply, members = MEMBERS, chat = '120363432113014743@g.us' } = {}) => {
  const sent = [];
  const conn = {
    user: { id: '201999999999:3@s.whatsapp.net', lid: '111222333:3@lid' },
    groupMetadata: async () => ({ participants: members }),
    sendMessage: async (c, payload, opts) => { sent.push({ chat: c, payload, opts }); return {}; },
  };
  const m = {
    chat, sender, key: { remoteJid: chat, id: 'K1' },
    text: 'خيانه', body: '.خيانه',
    mentionedJid: mention ? [mention] : [],
    quoted: reply ? { sender: reply, key: { id: 'Q1' }, message: { conversation: 'hi' } } : undefined,
    reply: async (t) => { sent.push({ chat, payload: { text: t } }); return {}; },
  };
  return { m, conn, sent };
};

/* ١) بمنشن: بيقول كام مرة + حب صادق/مش صادق، وبيمنشن الشخص بس */
{
  const { m, conn, sent } = mk({ mention: '201222222222@s.whatsapp.net', chat: '111@g.us' });
  await handler(m, { conn, text: '' });
  check('mention mode sends once', () => assert.equal(sent.length, 1));
  const p = sent[0].payload;
  check('mentions exactly the target', () => assert.deepEqual(p.mentions, ['201222222222@s.whatsapp.net']));
  check('says how many times', () => assert.ok(/خانك \*\d+\* مرة/.test(p.text)));
  check('says whether the love is sincere', () => assert.ok(/صادق/.test(p.text)));
  check('no raw jid without @ in the text', () => assert.ok(!/201222222222(?!\s)/.test(p.text.replace(/@201222222222/, ''))));
  check('calls it a joke, not an accusation', () => assert.ok(/هزار/.test(p.text)));
}

/* ٢) برد: نفس الشكل */
{
  const { m, conn, sent } = mk({ reply: '201333333333@s.whatsapp.net', chat: '222@g.us' });
  await handler(m, { conn, text: '' });
  check('reply mode sends once', () => assert.equal(sent.length, 1));
  check('reply mode mentions the quoted sender', () => assert.deepEqual(sent[0].payload.mentions, ['201333333333@s.whatsapp.net']));
  check('reply mode has the count and the verdict', () => assert.ok(/خانك/.test(sent[0].payload.text) && /مرة/.test(sent[0].payload.text)));
}

/* ٣) من غير منشن: اتنين مختلفين، واحد خان التاني، ومفيش البوت ولا اللي كتب */
{
  const { m, conn, sent } = mk({ chat: '333@g.us' });
  await handler(m, { conn, text: '' });
  check('random mode sends once', () => assert.equal(sent.length, 1));
  const p = sent[0].payload;
  check('random mode mentions two people', () => assert.equal(p.mentions.length, 2));
  check('two different people', () => assert.notEqual(p.mentions[0], p.mentions[1]));
  check('never mentions the bot', () => assert.ok(!p.mentions.some((j) => j.startsWith('201999999999'))));
  check('never mentions the command sender', () => assert.ok(!p.mentions.some((j) => j.startsWith('201111111111'))));
  check('uses خان or خانت between them', () => assert.ok(/خان |خانت /.test(p.text)));
  check('has a count and a verdict too', () => assert.ok(/\*\d+\* مرة/.test(p.text) && /صادق/.test(p.text)));
}

/* ٤) نفس الاتنين: نفس الرقم كل مرة (ثابت) */
{
  const a = mk({ mention: '201222222222@s.whatsapp.net', chat: '444@g.us' });
  const b = mk({ mention: '201222222222@s.whatsapp.net', chat: '555@g.us' });
  await handler(a.m, { conn: a.conn, text: '' });
  await handler(b.m, { conn: b.conn, text: '' });
  check('same pair gives the same count', () => {
    const n1 = a.sent[0].payload.text.match(/\*\d+\*/)[0];
    const n2 = b.sent[0].payload.text.match(/\*\d+\*/)[0];
    assert.equal(n1, n2);
  });
}

/* ٥) منشن لحد مش في الجروب: رفض عربي قصير */
{
  const { m, conn, sent } = mk({ mention: '201555555555@s.whatsapp.net', chat: '666@g.us' });
  await handler(m, { conn, text: '' });
  check('outsider mention is refused in arabic', () => assert.ok(sent.length === 1 && /مش من أعضاء الجروب/.test(sent[0].payload.text)));
}

/* ٦) جروب فيه واحد بس: رفض عربي قصير */
{
  const { m, conn, sent } = mk({ members: [{ id: '201222222222@s.whatsapp.net' }], chat: '777@g.us' });
  await handler(m, { conn, text: '' });
  check('single-member group refused', () => assert.ok(sent.length === 1 && /اتنين على الأقل/.test(sent[0].payload.text)));
}

/* ٧) منشن لنفسه: مفيش اتهام لنفسه */
{
  const { m, conn, sent } = mk({ mention: '201111111111@s.whatsapp.net', chat: '888@g.us' });
  await handler(m, { conn, text: '' });
  check('self mention refused', () => assert.ok(sent.length === 1 && /نفسك/.test(sent[0].payload.text)));
}

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
