/* .اضافة: تطبيع الأرقام، الحدود، التكرار، الفحص، والتقرير */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const P = await import('../lib/phone.js');
const H = (await import('../plugins/group/addmembers.js')).default;

/* ===== التطبيع ===== */
check('egyptian formats normalize to one intl number', () => {
  for (const x of ['01044013292', '+201044013292', '00201044013292', '201044013292', '1044013292']) {
    assert.equal(P.toIntl(x), '201044013292', x);
  }
});
check('junk is rejected', () => {
  for (const x of ['12345', 'abc', '020999', '+15551234567', '']) assert.equal(P.toIntl(x), null, x);
});
check('numbers from lines, spaces and commas', () => {
  const r = P.parseNumbers('01000000001\n01100000002, 01200000003 +201000000004');
  assert.deepEqual(r.numbers, ['201000000001', '201100000002', '201200000003', '201000000004']);
});
check('duplicates collapse', () => {
  const r = P.parseNumbers('01000000001 +201000000001 00201000000001');
  assert.equal(r.numbers.length, 1);
});

/* ===== الهاندلر ===== */
const CHAT = '120363000000000321@g.us';
const OWNER = '201044013292@s.whatsapp.net';

const mk = ({ text = '', owner = true, isGroup = true, notOnWa = [], addStatus = '200', metaFails = false, chat = CHAT } = {}) => {
  const sent = [];
  const calls = { add: [], onWa: 0 };
  const conn = {
    user: { id: '249125241332@s.whatsapp.net' },
    groupMetadata: async () => { if (metaFails) throw new Error('forbidden'); return { participants: [{ id: OWNER, admin: 'admin' }] }; },
    onWhatsApp: async (jid) => { calls.onWa++; return [{ jid, exists: !notOnWa.includes(jid.split('@')[0]) }]; },
    groupParticipantsUpdate: async (chat, jids) => { calls.add.push(jids[0]); return jids.map((j) => ({ jid: j, status: addStatus })); },
    sendMessage: async (c, p) => { sent.push(p); return { key: { id: 'A' } }; },
  };
  const m = {
    chat: isGroup ? chat : OWNER,
    sender: OWNER,
    isOwner: owner,
    text, body: '.' + text,
    key: { remoteJid: isGroup ? chat : OWNER },
    reply: async (t) => { sent.push({ text: t }); return {}; },
  };
  return { m, conn, sent, calls };
};

{
  const t = mk({ text: 'اضافة 01000000001' });
  await H(t.m, { conn: t.conn });
  check('single number is added', () => assert.deepEqual(t.calls.add, ['201000000001@s.whatsapp.net']));
  check('report says one added', () => assert.match(JSON.stringify(t.sent), /اتضاف: 1/));
}

{
  const t = mk({ text: 'اضافة 01000000001\n01100000002\n01200000003' });
  await H(t.m, { conn: t.conn });
  check('three numbers on separate lines all added', () => assert.equal(t.calls.add.length, 3));
}

{
  const t = mk({ text: 'اضافة ' + Array.from({ length: 51 }, (_, i) => '0100000' + String(1000 + i)).join(' ') });
  await H(t.m, { conn: t.conn });
  check('more than 50 is refused with the limit', () => {
    assert.equal(t.calls.add.length, 0);
    assert.match(JSON.stringify(t.sent), /الحد الأقصى 50/);
  });
}

{
  const t = mk({ text: 'اضافة 01000000001 01000000001 01000000002' });
  await H(t.m, { conn: t.conn });
  check('duplicates are dropped before adding', () => assert.equal(t.calls.add.length, 2));
}

{
  const t = mk({ text: 'اضافة 01000000001 01000000009', notOnWa: ['201000000009'] });
  await H(t.m, { conn: t.conn });
  check('number not on whatsapp is skipped and reported', () => {
    assert.equal(t.calls.add.length, 1);
    assert.match(JSON.stringify(t.sent), /مش على واتساب/);
  });
}

{
  const t = mk({ text: 'اضافة 01000000001', addStatus: '403' });
  await H(t.m, { conn: t.conn });
  check('privacy failure is explained', () => assert.match(JSON.stringify(t.sent), /الخصوصية بتمنع/));
}

{
  const t = mk({ text: 'اضافة 01000000001', owner: false, metaFails: true, chat: '120363000000000999@g.us' });
  await H(t.m, { conn: t.conn });
  check('non-owner without metadata cannot add', () => {
    assert.equal(t.calls.add.length, 0);
    assert.match(JSON.stringify(t.sent), /مش قادر أتأكد/);
  });
}

{
  const t = mk({ text: 'اضافة 01000000001', isGroup: false });
  await H(t.m, { conn: t.conn });
  check('refused in private chat', () => {
    assert.equal(t.calls.add.length, 0);
    assert.match(JSON.stringify(t.sent), /الجروبات بس/);
  });
}

check('command is registered under admin', () => {
  assert.equal(H.category, 'admin');
  assert.ok(H.command.includes('اضافة'));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
