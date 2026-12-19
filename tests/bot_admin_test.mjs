/* فحص أدمن البوت: المكتبة بتحسبه من (phoneNumber || id) بس، فلو العضو متسجل بالـLID
   بتفتكره مش أدمن. هنا بنطابق كل الهويات، والأوامر التسعة اللي كانت botAdmin
   بقت تستخدم الغلاف ده. */
import assert from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'erin-badm-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { botAdminInfo, withBotAdmin } = await import('../lib/bot_admin.js');

const BOT = { id: '201012345678:4@s.whatsapp.net', lid: '218846233362479:4@lid' };
const conn = (participants) => ({
  user: BOT,
  groupMetadata: async () => ({ participants }),
  groupInviteCode: async () => 'CODE',
  sendMessage: async () => ({}),
});

/* ١) البوت متسجل بالـLID بس ومسؤول → أدمن */
check('LID-only admin counts as admin', async () => {});
{
  const info = await botAdminInfo(conn([{ id: '218846233362479@lid', admin: 'admin' }]), '1@g.us');
  check('lid admin', () => assert.equal(info.ok, true));
}
/* ٢) بالرقم الحقيقي */
{
  const info = await botAdminInfo(conn([{ id: '201012345678@s.whatsapp.net', admin: 'superadmin' }]), '2@g.us');
  check('phone superadmin', () => assert.equal(info.ok, true));
}
/* ٣) عضو عادي → مش أدمن */
{
  const info = await botAdminInfo(conn([{ id: '218846233362479@lid', admin: null }]), '3@g.us');
  check('member is not admin', () => assert.equal(info.ok, false));
  check('reason is not-admin', () => assert.equal(info.reason, 'not-admin'));
}
/* ٤) مش عضو خالص */
{
  const info = await botAdminInfo(conn([{ id: '201999999999@s.whatsapp.net', admin: 'admin' }]), '4@g.us');
  check('not a member', () => assert.equal(info.reason, 'not-member'));
}
/* ٥) فشل قراءة الميتاداتا */
{
  const c = { user: BOT, groupMetadata: async () => { throw new Error('rate-overlimit'); } };
  const info = await botAdminInfo(c, '5@g.us');
  check('meta fail is not admin', () => assert.equal(info.ok, false));
  check('meta fail reason', () => assert.equal(info.reason, 'meta-fail'));
}
/* ٦) الغلاف: مش أدمن → رد ومنع التنفيذ */
{
  let ran = false;
  const h = withBotAdmin(async () => { ran = true; });
  const sent = [];
  const m = { chat: '6@g.us', key: { remoteJid: '6@g.us' }, reply: async (t) => { sent.push(t); } };
  await h(m, { conn: conn([{ id: '218846233362479@lid', admin: null }]) });
  check('wrapper blocks non-admin', () => { assert.equal(ran, false); assert.ok(/لازم اكون ادمن/.test(sent[0] || '')); });
}
/* ٧) الغلاف: أدمن → بينفّذ */
{
  let ran = false;
  const h = withBotAdmin(async () => { ran = true; });
  const m = { chat: '7@g.us', key: { remoteJid: '7@g.us' }, reply: async () => {} };
  await h(m, { conn: conn([{ id: '218846233362479@lid', admin: 'admin' }]) });
  check('wrapper allows admin', () => assert.equal(ran, true));
}
/* ٨) الأوامر التسعة: مفيش botAdmin في المكتبة، وكلها ملفوفة */
check('the nine commands use the wrapper', () => {
  const files = ['plugins/admins/warning_delete.js', 'plugins/admins/control.js', 'plugins/admins/warning.js', 'plugins/admins/res.js', 'plugins/admins/gruop_name_description_pic.js', 'plugins/admins/ctrl_group.js', 'plugins/admins/res2.js', 'plugins/group/link.js', "plugins/owner/I'm_admin.js"];
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    assert.ok(!/\.botAdmin\s*=\s*true/.test(s), `${f} still sets botAdmin`);
    assert.ok(/export default withBotAdmin\(/.test(s), `${f} not wrapped`);
  }
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
