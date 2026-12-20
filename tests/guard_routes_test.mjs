/* حارس أوامر المطورين على كل مسار تنفيذ: المكتبة نفسها (cmdControl)، واللوحة (runCommand). */
import assert from 'node:assert';
import { Client } from 'meowsab';
import { access } from '../system/control.js';
import { runCommand, isOwnerNumber } from '../lib/panel.js';
import jarbou3 from '../plugins/tools/jarbou3cmd.js';

let pass = 0, fail = 0;
const checks = [];
const check = (n, fn) => checks.push([n, fn]);
const LINE = 'الأمر ده للمطورين بس 👑';

const mkConn = (sent) => ({
  sendMessage: async (chat, p) => { sent.push(p?.text ?? ''); return { key: { id: 'x' } }; },
  msgUrl: async () => ({}),
});

check('مسار المكتبة: cmdControl بينادي الحارس ويرفض غير المطور', async () => {
  const sent = [];
  const conn = mkConn(sent);
  const client = new Client({
    phoneNumber: '200000000000', sessionPath: '/tmp/nosess-' + Date.now(), prefix: ['.'],
    fromMe: null, owners: [], settings: {}, commandsPath: './plugins', onError: () => {},
  });
  client.onCommandAccess(access);
  const msg = { chat: '120@g.us', sender: '999@s.whatsapp.net', pushName: 'عضو', client: async () => conn };
  await client.cmdControl(msg, 'owner');
  assert.deepEqual(sent, [LINE], 'الحارس ماتناداش من مسار المكتبة');
});

check('مسار اللوحة: غير المطور بيترفض والأمر مايتنفذش', async () => {
  const sent = [];
  let ran = 0;
  const sock = { user: { id: '201554302724@s.whatsapp.net' }, sendMessage: async (c, p) => { sent.push(p?.text ?? ''); return { key: { id: '1' } }; }, groupMetadata: async () => ({ participants: [] }) };
  const client = { sock, commandSystem: { findCommand: () => ({ owner: true, execute: async () => { ran++; } }) }, config: { info: {} } };
  const r = await runCommand(client, '120@g.us', '.اضافه_مطور @x', { isOwner: false });
  assert.equal(ran, 0, 'الأمر اتنفذ من اللوحة رغم إنه للمطورين');
  assert.equal(r.denied, 'owner');
  assert.deepEqual(sent, [LINE]);
});

check('مسار اللوحة: المالك لسه بينفذ عادي', async () => {
  const sent = [];
  let ran = 0;
  const sock = { user: { id: '201044019293@s.whatsapp.net' }, sendMessage: async (c, p) => { sent.push(p?.text ?? ''); return { key: { id: '1' } }; }, groupMetadata: async () => ({ participants: [] }) };
  const client = { sock, commandSystem: { findCommand: () => ({ owner: true, execute: async () => { ran++; } }) }, config: { info: {} } };
  const r = await runCommand(client, '120@g.us', '.اضافه_مطور @x', { isOwner: true });
  assert.equal(ran, 1, 'المالك ماقدرش ينفذ');
  assert.equal(r.denied, undefined);
});

check('مسار اللوحة: أمر عادي بيشتغل لأي حد', async () => {
  const sent = [];
  let ran = 0;
  const sock = { user: { id: '201554302724@s.whatsapp.net' }, sendMessage: async (c, p) => { sent.push(p?.text ?? ''); return { key: { id: '1' } }; }, groupMetadata: async () => ({ participants: [] }) };
  const client = { sock, commandSystem: { findCommand: () => ({ execute: async () => { ran++; } }) }, config: { info: {} } };
  const r = await runCommand(client, '120@g.us', '.اوامر', { isOwner: false });
  assert.equal(ran, 1, 'الأمر العادي اتمنع');
  assert.equal(r.denied, undefined);
});

check('هوية المالك في اللوحة من قايمة المطورين', () => {
  assert.equal(isOwnerNumber('201044019293'), true);
  assert.equal(isOwnerNumber('201148093280'), true);
  assert.equal(isOwnerNumber('201554302724'), false);
  assert.equal(isOwnerNumber(''), false);
});

check('جربوع بيشتغل في الجروب (مش بيرد "في الخاص بس")', async () => {
  const sent = [];
  const conn = mkConn(sent);
  const m = {
    chat: '120@g.us', sender: '201044019293@s.whatsapp.net', isOwner: true, isGroup: true,
    text: 'جربوع', body: 'جربوع', reply: async (t) => { sent.push(String(t)); }, reply2: async (t) => { sent.push(String(t)); },
    msg: {}, key: {}, mentionedJid: [], client: async () => conn,
  };
  await jarbou3(m, { conn });
  assert.ok(!sent.some((x) => x.includes('في الخاص بس')), 'لسه بيرفض الجروبات: ' + sent.join(' | '));
});

for (const [n, fn] of checks) {
  try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
