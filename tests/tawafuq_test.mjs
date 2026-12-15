import handler, { isMentionJid, mentionPool } from '../plugins/group/tawafuq.js';
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };

const BOT = '249125241332:3@s.whatsapp.net';
const ME = '201044013292@s.whatsapp.net';
let n = 0;
const G = () => `1203630000000${(n++).toString().padStart(5, '0')}@g.us`;
const people = [
  { id: BOT },
  { id: ME },
  { id: '70502727086094@lid' },
  { id: '17747375317147@lid' },
  { id: '11111111111111@lid', phoneNumber: '201000000011@s.whatsapp.net' },
];
const mk = ({ chat = null, sender = ME, mentionedJid = [], quoted = null } = {}) => ({
  chat: chat || G(), sender, mentionedJid, quoted,
  replies: [], reply(t) { this.replies.push(String(t)); return { ok: true }; },
});
const conn = (parts = people) => ({
  user: { id: BOT, lid: '94520066719890:3@lid' }, sent: [],
  groupMetadata: async () => ({ participants: parts }),
  sendMessage(chat, payload) { this.sent.push({ chat, payload }); return { ok: true }; },
});

/* helpers */
ok(isMentionJid('70502727086094@lid') && isMentionJid('201000000011@s.whatsapp.net'), 'JID validator accepts lid and pn');
ok(!isMentionJid('70502727086094') && !isMentionJid('@70502727086094'), 'JID validator rejects bare numbers');
{
  const pool = mentionPool(conn(), { sender: ME }, people);
  ok(pool.length === 3 && pool.every((p) => isMentionJid(p.jid)), 'pool only holds full JIDs');
  ok(!pool.some((p) => p.key === '201044013292'), 'pool excludes the caller');
  ok(!pool.some((p) => p.key === '249125241332'), 'pool excludes the bot');
}

/* 1) bare: two distinct real JID mentions */
{
  const c = conn(); const m = mk();
  await handler(m, { conn: c });
  ok(c.sent.length === 1, 'bare: one message');
  const { payload } = c.sent[0];
  ok(payload.mentions.length === 2 && payload.mentions.every(isMentionJid), 'bare: mentions are full JIDs (not raw ids)');
  ok(payload.mentions[0] !== payload.mentions[1], 'bare: two distinct people');
  ok(payload.mentions.every((j) => payload.text.includes('@' + String(j).split('@')[0])), 'bare: text has @number matching each mention');
  ok(!/@\d{6,}\s*$/.test(payload.text.split('\n')[0]), 'bare: no bare-number line');
  ok(/نسبة التوافق/.test(payload.text) && /%/.test(payload.text), 'bare: shows the percentage');
}

/* 2) mention flow */
{
  const c = conn(); const m = mk({ mentionedJid: ['17747375317147@lid'] });
  await handler(m, { conn: c });
  const p = c.sent[0].payload;
  ok(p.mentions.length === 2 && p.mentions.every(isMentionJid), 'mention: both mentions are full JIDs');
  const keys = p.mentions.map((j) => String(j).split('@')[0]).sort();
  ok(keys.includes('201044013292') && keys.includes('17747375317147'), 'mention: caller + target');
}

/* 3) reply flow */
{
  const c = conn(); const m = mk({ quoted: { sender: '11111111111111@lid' } });
  await handler(m, { conn: c });
  const keys = c.sent[0].payload.mentions.map((j) => String(j).split('@')[0]).sort();
  ok(keys.includes('201044013292') && keys.includes('11111111111111'), 'reply: caller + quoted sender');
}

/* 4) fail closed when the group data has no JIDs */
{
  const c = conn([{ id: '111' }, { id: '222' }, { id: '333' }]);
  const m = mk();
  await handler(m, { conn: c });
  ok(c.sent.length === 0 && /اتنين على الأقل/.test(m.replies[0] || ''), 'no JIDs available: nothing is sent');
}
{
  const c = conn([{ id: '111' }, { id: '222@lid' }, { id: '333@lid' }]);
  const m = mk({ mentionedJid: ['222@lid'] });
  await handler(m, { conn: c });
  const sent = c.sent[0]?.payload;
  ok(!sent || sent.mentions.every(isMentionJid), 'never emits a bare id in mentions');
}

/* 5) guards */
{
  const c = conn(); const m = mk({ mentionedJid: [ME] });
  await handler(m, { conn: c });
  ok(c.sent.length === 0 && /مع نفسك/.test(m.replies[0] || ''), 'self mention refused');
  const c2 = conn(); const m2 = mk({ mentionedJid: ['99999999999@lid'] });
  await handler(m2, { conn: c2 });
  ok(c2.sent.length === 0 && /مش من أعضاء الجروب/.test(m2.replies[0] || ''), 'outsider refused');
  const c3 = { user: { id: BOT }, sent: [], groupMetadata: async () => { throw new Error('boom'); }, sendMessage() { this.sent.push(1); } };
  const m3 = mk();
  await handler(m3, { conn: c3 });
  ok(c3.sent.length === 0 && /مش قادر/.test(m3.replies[0] || ''), 'metadata failure handled without sending');
}

/* 6) stable percentage for the same pair (different groups avoid the cooldown) */
{
  const read = async (jid) => { const c = conn(); const m = mk({ mentionedJid: [jid] }); await handler(m, { conn: c }); return (c.sent[0]?.payload.text.match(/\*(\d+)%\*/) || [])[1]; };
  const a = await read('17747375317147@lid');
  const b = await read('17747375317147@lid');
  ok(a && a === b, `stable percentage for the same pair (${a})`);
  const c = await read('11111111111111@lid');
  ok(c !== undefined, 'percentage computed for another pair too');
}

/* 7) no raw-id payload ever (property check over 40 runs) */
{
  let allGood = true;
  for (let i = 0; i < 40; i++) {
    const c = conn(); const m = mk();
    await handler(m, { conn: c });
    const p = c.sent[0]?.payload;
    if (!p || !p.mentions.every(isMentionJid)) allGood = false;
    if (p && /@\d{6,}\n@\d{6,}/.test(p.text) && p.mentions.some((j) => !isMentionJid(j))) allGood = false;
  }
  ok(allGood, '40 runs: every mention payload carries full JIDs');
}

console.log(`\n${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
