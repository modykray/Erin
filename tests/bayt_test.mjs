/* .بيت: التقرير بيوصف الاتصالات والجروبات الحقيقية، ومبيسرّبش أي jid خام،
   وغير المالك مش بياخد أي رد. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const B = await import('../lib/bayt.js');

/* ١) فحص الأدمن */
check('detects admin', () => assert.ok(B.isBotAdmin({ participants: [{ id: '1@s.whatsapp.net', admin: 'admin' }] }, ['1:2@s.whatsapp.net'])));
check('detects superadmin', () => assert.ok(B.isBotAdmin({ participants: [{ id: '1@s.whatsapp.net', admin: 'superadmin' }] }, ['1@s.whatsapp.net'])));
check('member is not admin', () => assert.ok(!B.isBotAdmin({ participants: [{ id: '1@s.whatsapp.net' }, { id: '2@s.whatsapp.net', admin: 'admin' }] }, ['1@s.whatsapp.net'])));
check('unknown self is not admin', () => assert.ok(!B.isBotAdmin({ participants: [{ id: '2@s.whatsapp.net', admin: 'admin' }] }, [])));

/* ٢) تجميع من اتصال: لينك للأدمن، وملاحظة واضحة لغير الأدمن */
const sock = {
  user: { id: '201044013292:5@s.whatsapp.net' },
  groupFetchAllParticipating: async () => ({
    '111@g.us': { subject: 'جروب الأدمن', participants: [{ id: '201044013292@s.whatsapp.net', admin: 'admin' }, { id: '2@s.whatsapp.net' }] },
    '222@g.us': { subject: 'جروب عادي', participants: [{ id: '201044013292@s.whatsapp.net' }, { id: '3@s.whatsapp.net' }] },
    '333@g.us': { subject: 'جروب بيفشل', participants: [{ id: '201044013292@s.whatsapp.net', admin: 'admin' }] },
  }),
  groupInviteCode: async (jid) => { if (jid === '333@g.us') throw new Error('forbidden'); return 'CODE123'; },
};
const inst = await B.collectFrom({ sock, label: 'الاتصال الأساسي' });
check('three groups collected', () => assert.equal(inst.groups.length, 3));
check('admin group got a real invite url', () => {
  const g = inst.groups.find((x) => x.name === 'جروب الأدمن');
  assert.equal(g.link, 'https://chat.whatsapp.com/CODE123');
});
check('non-admin group marked, not failed', () => {
  const g = inst.groups.find((x) => x.name === 'جروب عادي');
  assert.equal(g.link, null);
  assert.ok(/مش أدمن/.test(g.note));
});
check('failing invite is a note not a crash', () => {
  const g = inst.groups.find((x) => x.name === 'جروب بيفشل');
  assert.equal(g.link, null);
  assert.ok(/مش متاح/.test(g.note));
});
check('groups with links sort first', () => assert.ok(inst.groups[0].link));

/* ٣) التقرير مقروء ومفيهوش أي jid خام */
const text = B.formatReport([inst], { subTotal: 0, subConnected: 0 });
check('report names the main connection', () => assert.ok(/الاتصال الأساسي/.test(text) && /201044013292/.test(text)));
check('report shows group names', () => assert.ok(/جروب الأدمن/.test(text) && /جروب عادي/.test(text)));
check('report has no raw group jid', () => assert.ok(!/@g\.us/.test(text)));
check('report has no raw phone jid', () => assert.ok(!/@s\.whatsapp\.net/.test(text)));
check('report has a summary line', () => assert.ok(/المجموع: 1 اتصال/.test(text)));
check('report says there are no sub-bots', () => assert.ok(/مفيش بوتات فرعية مثبتة/.test(text)));
check('report is not a wall of ids', () => assert.ok(text.length < 1500));

/* ٤) البوتات الفرعية: العدد والحالة */
{
  const fake = {
    list: () => [{ id: 'a', phone: '111', connected: true, messages: 5 }, { id: 'b', phone: '222', connected: false }],
    get: (id) => (id === 'a' ? { sock: { user: { id: '111@s.whatsapp.net' } } } : null),
  };
  const s = B.subInstances(fake);
  check('sub bots counted', () => assert.equal(s.total, 2) && assert.equal(s.connected, 1));
  check('only connected sub bot is queried', () => assert.equal(s.live.length, 1) && !!s.live[0].sock);
  check('missing subBots is safe', () => assert.equal(B.subInstances(undefined).total, 0));
}

/* ٥) الأمر نفسه: غير المالك مفيش رد، جروب مفيش بيانات، خاص فيه تقرير */
{
  const plugin = (await import('../plugins/owner/bayt.js')).default;
  const sent = [];
  const conn = { ...sock, sendMessage: async (chat, payload) => { sent.push({ chat, payload }); return {}; } };
  const mk = (chat, owner) => ({
    chat, sender: owner ? '201044013292@s.whatsapp.net' : '201000000000@s.whatsapp.net',
    isOwner: owner, text: 'بيت', body: '.بيت', key: { remoteJid: chat, id: 'B1' },
    message: { extendedTextMessage: { text: '.بيت' } },
    reply: async (t) => { sent.push({ chat, payload: { text: t } }); return {}; },
  });
  await plugin(mk('201000000000@s.whatsapp.net', false), { conn });
  check('non-owner gets nothing at all', () => assert.equal(sent.length, 0));

  sent.length = 0;
  await plugin(mk('120363432113014743@g.us', true), { conn });
  check('owner in a group gets a short refusal, no data', () => {
    assert.equal(sent.length, 1);
    assert.ok(/الخاص/.test(sent[0].payload.text));
    assert.ok(!/@g\.us|chat\.whatsapp\.com/.test(sent[0].payload.text));
  });

  sent.length = 0;
  await plugin(mk('201044013292@s.whatsapp.net', true), { conn });
  check('owner in DM gets one report', () => assert.equal(sent.length, 1));
  check('the DM report has no raw jids and no links leak', () => {
    const t = sent[0].payload.text;
    assert.ok(!/@g\.us|@s\.whatsapp\.net/.test(t));
    assert.ok(/بيت إيرن/.test(t));
  });
}

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
