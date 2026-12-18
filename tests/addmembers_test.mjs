/* .اضافة: تطبيع الأرقام، الحدود، التكرار، الفحص، الكولداون، والتقرير */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const P = await import('../lib/phone.js');
const H = (await import('../plugins/group/addmembers.js')).default;

/* ===== التطبيع ===== */
check('egyptian formats normalize to one intl number', () => {
  for (const x of ['01044019293', '+201044019293', '00201044019293', '201044019293', '1044019293']) {
    assert.equal(P.toIntl(x), '201044019293', x);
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
  assert.equal(P.parseNumbers('01000000001 +201000000001 00201000000001').numbers.length, 1);
});
check('limit is 10 per command', () => assert.equal(P.MAX_ADD, 10));

/* ===== الهاندلر ===== */
const OWNER = '201044019293@s.whatsapp.net';
let n = 0;
const nextChat = () => '1203630000000' + (700 + (++n)) + '@g.us';

const mk = ({ text = '', owner = true, isGroup = true, notOnWa = [], addStatus = '200', chat = null } = {}) => {
  const c = chat || nextChat();
  const sent = [];
  const calls = { add: [] };
  const conn = {
    user: { id: '249125241332@s.whatsapp.net' },
    groupMetadata: async () => ({ participants: [{ id: OWNER, admin: 'admin' }] }),
    onWhatsApp: async (jid) => [{ jid, exists: !notOnWa.includes(jid.split('@')[0]) }],
    groupParticipantsUpdate: async (chatId, jids) => { calls.add.push(jids[0]); return jids.map((j) => ({ jid: j, status: addStatus })); },
    sendMessage: async (x, p) => { sent.push(p); return { key: { id: 'A' } }; },
  };
  const m = {
    chat: isGroup ? c : OWNER,
    sender: OWNER,
    isOwner: owner,
    text, body: '.' + text,
    key: { remoteJid: isGroup ? c : OWNER },
    reply: async (t) => { sent.push({ text: t }); return {}; },
  };
  return { m, conn, sent, calls, chat: c };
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
  const t = mk({ text: 'اضافة ' + Array.from({ length: 11 }, (_, i) => '0100000' + String(1000 + i)).join(' ') });
  await H(t.m, { conn: t.conn });
  check('more than 10 is refused with the limit', () => {
    assert.equal(t.calls.add.length, 0);
    assert.match(JSON.stringify(t.sent), /الحد الأقصى 10/);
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
  const t = mk({ text: 'اضافة 01000000001', owner: false });
  await H(t.m, { conn: t.conn });
  check('non-owner is refused', () => {
    assert.equal(t.calls.add.length, 0);
    assert.match(JSON.stringify(t.sent), /للمالك بس/);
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

{
  const chat = nextChat();
  const t1 = mk({ text: 'اضافة 01000000021', chat });
  await H(t1.m, { conn: t1.conn });
  const t2 = mk({ text: 'اضافة 01000000022', chat });
  await H(t2.m, { conn: t2.conn });
  check('second run in the same group inside 10 minutes is blocked', () => {
    assert.equal(t1.calls.add.length, 1);
    assert.equal(t2.calls.add.length, 0);
    assert.match(JSON.stringify(t2.sent), /استنى/);
  });
}

check('command is registered under admin', () => {
  assert.equal(H.category, 'admin');
  assert.ok(H.command.includes('اضافة'));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
