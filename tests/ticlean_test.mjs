/* .تي: توگل لكل جروب، مسح رسايل البوتات التانية بس، ومن غير loop. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ti-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const T = await import('../lib/ticlean.js');
const H = await import('../lib/ticlean_hook.js');

const CHAT = '120363416034019756@g.us';

await check('off by default and per group', () => {
  assert.equal(T.isOn(CHAT), false);
  T.setOn(CHAT, true);
  assert.equal(T.isOn(CHAT), true);
  assert.equal(T.isOn('other@g.us'), false);
  T.setOn(CHAT, false);
});

await check('the state survives a restart', async () => {
  T.setOn(CHAT, true);
  const again = await import('../lib/ticlean.js?restart=1');
  assert.equal(again.isOn(CHAT), true);
  again.setOn(CHAT, false);
  T.setOn(CHAT, false);
});

const msg = (id, extra = {}) => ({ chat: CHAT, key: { remoteJid: CHAT, id, fromMe: false }, ...extra });

await check('another bot message is detected, ours is not', () => {
  assert.equal(H.looksLikeOtherBot(msg('3EB0ABCD1234')), true);
  assert.equal(H.looksLikeOtherBot(msg('BAE5FFFF0001')), true);
  assert.equal(H.looksLikeOtherBot(msg('3EB0ABCD1234', { key: { remoteJid: CHAT, id: '3EB0ABCD1234', fromMe: true } })), false);
  assert.equal(H.looksLikeOtherBot(msg('ABC123')), false);
  assert.equal(H.looksLikeOtherBot(msg('3EB0ABCD1234', { message: { protocolMessage: {} } })), false);
});

await check('nothing is deleted while the switch is off', async () => {
  let deleted = 0;
  const hook = H.makeTicleanHook({});
  const m = msg('3EB0OFF0001');
  m.client = async () => ({ sendMessage: async () => { deleted++; } });
  await hook(m);
  assert.equal(deleted, 0);
});

await check('with the switch on, another bot message is deleted once', async () => {
  T.setOn(CHAT, true);
  let deleted = 0;
  const hook = H.makeTicleanHook({});
  const m = msg('3EB0ON0001');
  m.client = async () => ({ sendMessage: async () => { deleted++; } });
  await hook(m);
  await hook(m);
  assert.equal(deleted, 1, 'deleted more than once (loop)');
});

await check('a failed delete is not retried', async () => {
  T.setOn(CHAT, true);
  let attempts = 0;
  const logs = [];
  const hook = H.makeTicleanHook({ log: (...a) => logs.push(a.join(' ')) });
  const m = msg('3EB0FAIL01');
  m.client = async () => ({ sendMessage: async () => { attempts++; throw new Error('forbidden'); } });
  await hook(m);
  await hook(m);
  assert.equal(attempts, 1, 'retried a failed delete');
  assert.ok(logs.some((l) => /del-fail/.test(l)), 'no failure log');
});

await check('our own messages are never deleted', async () => {
  T.setOn(CHAT, true);
  let deleted = 0;
  const hook = H.makeTicleanHook({});
  const m = msg('3EB0OURS01', { key: { remoteJid: CHAT, id: '3EB0OURS01', fromMe: true } });
  m.client = async () => ({ sendMessage: async () => { deleted++; } });
  await hook(m);
  assert.equal(deleted, 0);
});

await check('the command needs bot admin and reports the state', () => {
  const src = fs.readFileSync('plugins/admins/ticlean.js', 'utf8');
  assert.ok(/handler\.command = \['تي'\]/.test(src));
  assert.ok(/botAdminInfo\(conn, chat\)/.test(src), 'no bot-admin check');
  assert.ok(/لازم أكون أدمن/.test(src), 'no clear admin message');
  assert.ok(/حالة|حاله/.test(src), 'no status argument');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
