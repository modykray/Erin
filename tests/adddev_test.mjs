/* .اضافه_مطور / .حذف_مطور: الرد بيوصل للرقم الحقيقي عبر بيانات الجروب، والأساس محمي. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'devs-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth.json');

const D = await import('../lib/devlist.js');
const addH = (await import('../plugins/owner/adddev.js')).default;
const rmH = (await import('../plugins/owner/rmdev.js')).default;

const CHAT = '120363000000000042@g.us';
const OWNER = '201044019293@s.whatsapp.net';
const AHMED_LID = '168659775398062@lid';
const AHMED_PN = '201284694860@s.whatsapp.net';

const MEMBERS = [
  { id: AHMED_LID, phoneNumber: AHMED_PN },
  { id: OWNER },
];

const mk = ({ fromMe = false, isOwner = true, quoted = null, mention = [], metaFails = false } = {}) => {
  const replies = [];
  const stats = { meta: 0 };
  const conn = {
    groupMetadata: async () => { stats.meta++; if (metaFails) throw new Error('rate-overlimit'); return { participants: MEMBERS }; },
    sendMessage: async (c, p) => { replies.push(p?.text ?? p); return { key: { id: 'S' } }; },
  };
  const m = {
    chat: CHAT,
    key: { remoteJid: CHAT, fromMe },
    sender: OWNER,
    isOwner,
    mentionedJid: mention,
    quoted,
    msg: quoted ? { contextInfo: { participant: quoted.sender } } : {},
    reply: async (t) => { replies.push(t); return { key: { id: 'R' } }; },
  };
  return { m, conn, replies, stats };
};

/* الرد على رسالة أحمد: الرد شايل LID بس */
const quotedLidOnly = { sender: AHMED_LID, pushName: 'أحمد' };

{
  const t = mk({ quoted: quotedLidOnly });
  await addH(t.m, { conn: t.conn });
  check('reply resolves LID to real number from group metadata', () => {
    assert.ok(D.devNums().includes('201284694860'), 'PN not stored; got ' + JSON.stringify(D.devs()));
    assert.match(t.replies.join(' '), /اتضاف/);
  });
  check('metadata was consulted exactly once', () => assert.equal(t.stats.meta, 1));
}

{
  const t = mk({ quoted: quotedLidOnly });
  await addH(t.m, { conn: t.conn });
  check('adding the same person twice says already a dev', () => {
    assert.match(t.replies.join(' '), /بالفعل/);
  });
}

{
  const t = mk({ isOwner: false, quoted: quotedLidOnly });
  await addH(t.m, { conn: t.conn });
  check('non-owner is refused', () => assert.match(t.replies.join(' '), /للمطور بس/));
}

{
  const t = mk({ quoted: { sender: '555555555555555@lid', pushName: 'حد تاني' }, metaFails: true });
  await addH(t.m, { conn: t.conn });
  check('when nothing yields a real number, the reply names the identities seen', () => {
    const r = t.replies.join(' ');
    assert.match(r, /مش لاقي رقم/);
    assert.match(r, /lid:555555555555555/);
  });
}

{
  const t = mk({ quoted: quotedLidOnly });
  await rmH(t.m, { conn: t.conn });
  check('remove by reply works', () => {
    assert.match(t.replies.join(' '), /اتشال/);
    assert.ok(!D.devNums().includes('201284694860'));
  });
}

{
  const t = mk({ mention: [OWNER + ''] });
  await rmH(t.m, { conn: t.conn });
  check('base number is protected', () => assert.match(t.replies.join(' '), /مش ممكن أشيل الأساس/));
  check('base still there', () => assert.ok(D.devNums().includes('201044019293')));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
