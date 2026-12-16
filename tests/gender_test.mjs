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
];

const mk = ({ sender = OWNER, mention = [], chat = CHAT, isAdmin = false, noGroup = false } = {}) => {
  const sent = [];
  const conn = {
    user: { id: BOT, lid: '999999999999999:3@lid' },
    groupMetadata: async () => ({ participants: MEMBERS }),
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
  return { m, conn, sent };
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

  /* .ذكر من غير منشن لازم يفضل أمر الذكر الدوري (مش يخطفه تسجيل الجنس) */
  const d0 = mk({ mention: [] });
  d0.m.text = 'ذكر'; d0.m.body = 'ذكر';
  await male(d0.m, { conn: d0.conn, text: 'ذكر' });
  check('male with no mentions does not register anything', () => assert.equal(G.genderOf('201444444444@s.whatsapp.net'), null));
  check('male with no mentions does not show gender usage', () => assert.ok(!/اتسجل/.test((d0.sent[0] || {}).text || '')));

  const two = mk({ mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net'] });
  await female(two.m, { conn: two.conn, text: '' });
  check('two mentions refused', () => assert.ok(/3 منشن/.test(two.sent[0].text)));

  const many = Array.from({ length: 51 }, (_, i) => '20100000' + String(1000 + i) + '@s.whatsapp.net');
  const big = mk({ mention: many });
  await female(big.m, { conn: big.conn, text: '' });
  check('51 mentions refused', () => assert.ok(/50/.test(big.sent[0].text)));

  const dm = mk({ noGroup: true, mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'] });
  await female(dm.m, { conn: dm.conn, text: '' });
  check('groups only', () => assert.ok(/جروبات/.test(dm.sent[0].text)));

  const notAdmin = mk({ sender: '201777777777@s.whatsapp.net', mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'] });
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

  const asAdmin = mk({ sender: '201777777777@s.whatsapp.net', isAdmin: true, mention: ['201444444444@s.whatsapp.net', '201555555555@s.whatsapp.net', '201111111111@s.whatsapp.net'] });
  await male(asAdmin.m, { conn: asAdmin.conn, text: '' });
  check('group admin can record', () => assert.ok(/اتسجل 3/.test(asAdmin.sent[0].text)));
  check('male recorded', () => assert.equal(G.genderOf('201444444444@s.whatsapp.net'), 'm'));
}

/* ٤) الأمرين مسجلين بالأسماء الصح */
{
  check('commands registered', () => {
    assert.deepEqual(female.command, ['أنثى', 'انثى']);
    assert.deepEqual(male.command, ['ذكر']);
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
