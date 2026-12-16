/* .أنثى / .ذكر: تسجيل الجنس بالمنشن (٣–٥٠)، والتحقق إن الأصوات بتخاطب كل واحد بصيغته. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gender-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth.json');

const G = await import('../lib/gender.js');
const handlers = (await import('../plugins/group/gender.js')).default;
const dhikr = (await import('../plugins/owner/dhikr.js')).default;
const [female, male] = handlers;

const CHAT = '120363000000000009@g.us';
const OWNER = '201044013292@s.whatsapp.net';
const BOT = '249125241332@s.whatsapp.net';

const MEMBERS = [
  { id: '111111111111111@lid', phoneNumber: '201111111111@s.whatsapp.net' },
  { id: '222222222222222@lid', phoneNumber: '201222222222@s.whatsapp.net' },
  { id: '333333333333333@lid', phoneNumber: '201333333333@s.whatsapp.net' },
  { id: '201444444444@s.whatsapp.net' },
  { id: '201555555555@s.whatsapp.net' },
  { id: '201777777777@s.whatsapp.net', admin: 'admin' },
];

const mk = ({ sender = OWNER, mention = [], chat = CHAT, isAdmin = false, noGroup = false, metaFails = false } = {}) => {
  const sent = [];
  const stats = { metaCalls: 0 };
  const conn = {
    user: { id: BOT, lid: '999999999999999:3@lid' },
    groupMetadata: async () => { stats.metaCalls++; if (metaFails) { const e = new Error('rate-overlimit'); throw e; } return { participants: MEMBERS }; },
    sendMessage: async (c, payload) => { sent.push(payload); return { key: { id: 'S' + sent.length } }; },
  };
  const m = {
    chat: noGroup ? '201044013292@s.whatsapp.net' : chat,
    sender, key: { remoteJid: noGroup ? '201044013292@s.whatsapp.net' : chat, id: 'M1' },
    mentionedJid: mention, text: '', body: '',
    reply: async (t) => { sent.push({ text: t }); return {}; },
  };
  globalThis.erinIsOwnerMsg = (x) => x.sender === OWNER;
  globalThis.erinSwear = { isGroupAdmin: async () => isAdmin };
  return { m, conn, sent, stats };
};

/* ١) التسجيل والبحث بالهوية والرقم */
{
  check('records female', () => assert.equal(G.setGender(['201111111111@s.whatsapp.net'], 'f'), 1));
  check('lookup by pn', () => assert.equal(G.genderOf('201111111111@s.whatsapp.net'), 'f'));
  check('lookup by lid of the same member', () => {
    G.setGender(['111111111111111@lid'], 'f');
    assert.equal(G.genderOf('111111111111111@lid'), 'f');
  });
  check('unknown is null', () => assert.equal(G.genderOf('209999999999@s.whatsapp.net'), null));
  check('male line', () => {
    G.setGender(['201222222222@s.whatsapp.net'], 'm');
    assert.ok(G.genderLine('201222222222@s.whatsapp.net').includes('المذكر'));
  });
  check('female line', () => assert.ok(G.genderLine('201111111111@s.whatsapp.net').includes('المؤنث')));
  check('no line for unknown', () => assert.equal(G.genderLine('209999999999@s.whatsapp.net'), ''));
  check('withGender appends only when known', () => {
    assert.equal(G.withGender('SYS', '209999999999@s.whatsapp.net'), 'SYS');
    assert.ok(G.withGender('SYS', '201111111111@s.whatsapp.net').startsWith('SYS '));
  });
  check('persisted on the volume file', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'erin_gender.json'), 'utf8'));
    assert.equal(raw['201111111111@s.whatsapp.net'], 'f');
  });
}

/* ٢) الأمر: الرفض الواضح */
{
  const { m, conn, sent } = mk({ mention: [] });
  await female(m, { conn, text: '' });
  check('no mentions → usage', () => assert.ok(/منشن/.test(sent[0].text)));


  const one = mk({ mention: ['201444444444@s.whatsapp.net'] });
  await female(one.m, { conn: one.conn, text: '' });
  check('one mention succeeds', () => assert.ok(/اتسجل 1/.test(one.sent[0].text)));
  check('one mention recorded', () => assert.equal(G.genderOf('201444444444@s.whatsapp.net'), 'f'));

  const many = Array.from({ length: 51 }, (_, i) => '20100000' + String(1000 + i) + '@s.whatsapp.net');
  const big = mk({ mention: many });
  await female(big.m, { conn: big.conn, text: '' });
  check('51 mentions refused', () => assert.ok(/50/.test(big.sent[0].text)));

  const dm = mk({ noGroup: true, mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'] });
  await female(dm.m, { conn: dm.conn, text: '' });
  check('groups only', () => assert.ok(/جروبات/.test(dm.sent[0].text)));

  const notAdmin = mk({ sender: '201888888888@s.whatsapp.net', mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'] });
  await female(notAdmin.m, { conn: notAdmin.conn, text: '' });
  check('non-admin refused', () => assert.ok(/مشرفين/.test(notAdmin.sent[0].text)));
}

/* ٣) الأمر: التسجيل الفعلي (مالك) + العدّاد */
{
  const { m, conn, sent } = mk({ mention: ['111111111111111@lid', '201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net'] });
  await female(m, { conn, text: '' });
  check('recorded three', () => assert.ok(/اتسجل 3/.test(sent[0].text)));
  check('lid recorded with its phone number too', () => {
    assert.equal(G.genderOf('111111111111111@lid'), 'f');
    assert.equal(G.genderOf('201111111111@s.whatsapp.net'), 'f');
  });
  check('mentions recorded', () => {
    assert.equal(G.genderOf('201444444444@s.whatsapp.net'), 'f');
    assert.equal(G.genderOf('201555555555@s.whatsapp.net'), 'f');
  });

  const asAdmin = mk({ sender: '201777777777@s.whatsapp.net', mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'] });
  await male(asAdmin.m, { conn: asAdmin.conn, text: '' });
  check('group admin can record', () => assert.ok(/اتسجل 3/.test(asAdmin.sent[0].text)));
  check('male recorded', () => assert.equal(G.genderOf('201444444444@s.whatsapp.net'), 'm'));
  check('one metadata call only', () => assert.ok(asAdmin.stats.metaCalls <= 1, String(asAdmin.stats.metaCalls)));

  /* rate-overlimit: لازم رد عربي واضح، مش الخطأ العام */
  const rl = mk({ sender: '201777777777@s.whatsapp.net', metaFails: true, chat: '120363000000000077@g.us', mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'] });
  let threw = null;
  try { await male(rl.m, { conn: rl.conn, text: '' }); } catch (e) { threw = e; }
  check('rate-overlimit does not throw', () => assert.equal(threw, null));
  check('rate-overlimit gets a clear Arabic reply', () => assert.ok(/جرّب بعد لحظة/.test((rl.sent[0] || {}).text || '')));
}

/* ٣ب) لو الإرسال نفسه فشل: التسجيل بينجح ومفيش خطأ بيطلع للمستخدم */
{
  const rec = [];
  const conn = {
    user: { id: BOT, lid: '999999999999999:3@lid' },
    groupMetadata: async () => ({ participants: MEMBERS }),
    sendMessage: async (c, p) => { rec.push(p); return { key: { id: 'R' } }; },
  };
  const m = {
    chat: CHAT, sender: OWNER, key: { remoteJid: CHAT, id: 'M9' },
    mentionedJid: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'],
    text: '', body: '',
    reply: async () => { const e = new Error('rate-overlimit'); throw e; },
  };
  globalThis.erinIsOwnerMsg = () => true;
  let threw = null;
  try { await female(m, { conn, text: '' }); } catch (e) { threw = e; }
  check('send failure does not throw', () => assert.equal(threw, null));
  check('registration still happened', () => assert.equal(G.genderOf('201555555555@s.whatsapp.net'), 'f'));
  check('fallback send attempted without quote', () => assert.ok(rec.length >= 1 && rec[0].text));
}

/* ٤) الأمرين مسجلين بالأسماء الصح */
{
  check('female spellings covered', () => {
    for (const x of ['أنثى', 'انثى', 'انثي', 'أنثي']) assert.ok(female.command.includes(x), x);
  });
  check('male spellings covered', () => assert.ok(male.command.includes('ذكر')));
  check('dhikr keeps its own name only', () => assert.deepEqual(dhikr.command, ['دوري']));
}

/* ٤ب) البحث بكل هويات الرسالة: السجل فيه LID والرسالة شايلة الرقم أو العكس */
{
  const LID_ONLY = '73075278229548@lid';
  const PN_ONLY = '201227622527@s.whatsapp.net';
  G.setGender([LID_ONLY], 'f');
  check('single id lookup misses the other identity', () => assert.equal(G.genderOf(PN_ONLY), null));
  check('any-id lookup finds it through the lid', () => assert.equal(G.genderOfAny([PN_ONLY, LID_ONLY]), 'f'));
  const m = { sender: PN_ONLY, key: { participant: PN_ONLY, participantAlt: LID_ONLY } };
  check('idsFromMessage collects both identities', () => {
    const ids = G.idsFromMessage(m);
    assert.ok(ids.includes(PN_ONLY) && ids.includes(LID_ONLY), ids.join(','));
  });
  check('prompt gets the feminine line from a pn-only sender', () => {
    const sys = G.withGender('SYS', G.idsFromMessage(m));
    assert.ok(sys.includes('المؤنث'));
  });
  check('prompt stays clean for an unregistered sender', () => {
    const sys = G.withGender('SYS', G.idsFromMessage({ sender: '209999999999@s.whatsapp.net' }));
    assert.equal(sys, 'SYS');
  });
}

/* ٥) صوت الشخصية بياخد سطر الجنس */
{
  const vth = await import('../lib/voice_thread.js');
  const asked = [];
  const conn = { sendMessage: async () => ({ key: { id: 'A1' } }) };
  const hook = vth.makeVoiceThreadHook({
    sock: () => conn,
    asker: async (system) => { asked.push(system); return 'جواب'; },
    speaker: async () => ({ buf: Buffer.alloc(1024, 1), via: 'fish-voice' }),
    hear: async () => 'نص',
  });
  G.setGender([OWNER], 'f');
  vth.rememberSent('GEN-1', { chat: 'g@g.us', user: OWNER, tag: 'MARINETTE', voiceId: 'v', system: 'أنت مارينيت.' });
  await hook({ chat: 'g@g.us', sender: OWNER, key: { remoteJid: 'g@g.us', id: 'X' }, text: 'إزيك', body: 'إزيك', message: { extendedTextMessage: { text: 'إزيك', contextInfo: { stanzaId: 'GEN-1' } } }, quoted: { key: { id: 'GEN-1' } }, reply: async () => ({}) });
  check('persona got the female line', () => assert.ok(asked[0].includes('المؤنث')));
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
