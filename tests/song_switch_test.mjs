/* .لوست_اغنية: كارت تشغيل/إيقاف أمر الأغاني، الحالة على الفوليوم، والبوابة على .اغنية. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'songsw-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth.json');

const SW = await import('../lib/song_switch.js');
const card = (await import('../plugins/admins/songswitch.js')).default;
const songHandler = (await import('../plugins/download/song.js')).default;

const CHAT = '120363000000000123@g.us';
const OWNER = '201044019293@s.whatsapp.net';
const ADMIN = '201777777777@s.whatsapp.net';
const MEMBER = '201888888888@s.whatsapp.net';

const mk = ({ sender = OWNER, args = [], admin = false } = {}) => {
  const calls = [];
  const conn = {
    user: { id: '249125241332@s.whatsapp.net' },
    sendButton: async (chat, payload) => { calls.push({ kind: 'button', chat, payload }); return { key: { id: 'C1' } }; },
    sendMessage: async (chat, payload) => { calls.push({ kind: 'msg', chat, payload }); return { key: { id: 'M1' } }; },
  };
  const m = {
    chat: CHAT, sender, key: { remoteJid: CHAT, id: 'X1' }, args, text: '', body: '',
    reply: async (t) => { calls.push({ kind: 'reply', text: t }); return {}; },
  };
  globalThis.erinIsOwnerMsg = (x) => x.sender === OWNER;
  globalThis.erinSwear = { isGroupAdmin: async () => admin };
  return { m, conn, calls };
};

/* ١) الافتراضي مفعل والحالة بتتحفظ على الفوليوم */
{
  check('default is on', () => assert.equal(SW.isSongOn(CHAT), true));
  check('off persists to the volume file', () => {
    SW.setSong(CHAT, false);
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'erin_song_switch.json'), 'utf8'));
    assert.deepEqual(raw, [CHAT]);
  });
  check('isSongOn reads it back', () => assert.equal(SW.isSongOn(CHAT), false));
  check('other chats unaffected', () => assert.equal(SW.isSongOn('other@g.us'), true));
}

/* ٢) البوابة: لما يكون مقفول، .اغنية بيرد سطر واحد ومبيكملش */
{
  const sent = [];
  const m = { chat: CHAT, sender: MEMBER, key: { remoteJid: CHAT }, text: 'اغنية كذا', body: '.اغنية كذا', reply: async (t) => { sent.push(t); return {}; } };
  const conn = { sendMessage: async () => ({ key: { id: 'S1' } }) };
  let threw = null;
  try { await songHandler(m, { conn, command: 'اغنية', text: 'كذا' }); } catch (e) { threw = e; }
  check('disabled song answers without throwing', () => assert.equal(threw, null));
  check('one short line only', () => assert.equal(sent.length, 1));
  check('the line says it is disabled', () => assert.ok(/مقفول/.test(sent[0])));
  check('no download attempt happened', () => assert.ok(!sent.some((t) => /لاقي|بندور|بيحمل/.test(t))));
}

/* ٣) الكارت: زرارين بأوامر التفعيل والإيقاف + الحالة الحالية */
{
  const { m, conn, calls } = mk();
  await card(m, { conn, args: [] });
  const btn = calls.find((c) => c.kind === 'button');
  check('card sent as buttons', () => assert.ok(btn));
  const ids = btn.payload.buttons.map((b) => b.params.id);
  check('on/off ids registered', () => assert.deepEqual(ids, ['.لوست_اغنية تفعيل', '.لوست_اغنية ايقاف']));
  check('card shows the current state', () => assert.ok(/مقفول/.test(btn.payload.bodyText)));
}

/* ٤) الضغط على الزرار (نفس الأمر بوسيط) بيقلب الحالة ويحدّث الكارت */
{
  const on = mk({ args: ['تفعيل'] });
  await card(on.m, { conn: on.conn, args: ['تفعيل'] });
  check('press on turns it on', () => assert.equal(SW.isSongOn(CHAT), true));
  check('card after press shows enabled', () => assert.ok(/مفعل/.test(on.calls.find((c) => c.kind === 'button').payload.bodyText)));

  const off = mk({ args: ['ايقاف'] });
  await card(off.m, { conn: off.conn, args: ['ايقاف'] });
  check('press off turns it off', () => assert.equal(SW.isSongOn(CHAT), false));
  check('card after off shows disabled', () => assert.ok(/مقفول/.test(off.calls.find((c) => c.kind === 'button').payload.bodyText)));
  check('volume file reflects off', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'erin_song_switch.json'), 'utf8'));
    assert.ok(raw.includes(CHAT));
  });
}

/* ٥) الصلاحيات: عضو عادي مرفوض، مشرف مسموح */
{
  const member = mk({ sender: MEMBER, admin: false });
  await card(member.m, { conn: member.conn, args: ['ايقاف'] });
  check('member refused', () => assert.ok(/مشرفين/.test(member.calls[0].text)));
  check('member cannot change state', () => assert.equal(SW.isSongOn(CHAT), false)); /* زي ما كانت */

  const admin = mk({ sender: ADMIN, admin: true });
  await card(admin.m, { conn: admin.conn, args: ['تفعيل'] });
  check('admin allowed', () => assert.equal(SW.isSongOn(CHAT), true));
}

/* ٦) البقاء بعد الريلود: ملف جديد على نفس المسار */
{
  SW.setSong('persist@g.us', false);
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'erin_song_switch.json'), 'utf8'));
  check('state on disk survives', () => assert.ok(raw.includes('persist@g.us')));
  check('offCount counts chats', () => assert.ok(SW.offCount() >= 1));
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
