/* .بند_جروب: للمطور بس، ليستة مرقّمة بالجروبات، تأكيد نعم/لا، خروج + قائمة بند محفوظة. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'band-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const B = await import('../lib/band.js');
const H = await import('../lib/band_hook.js');

await check('nothing is banned by default, and the list survives a restart', async () => {
  assert.equal(B.isBanned('x@g.us'), false);
  B.ban('x@g.us', 'test');
  assert.equal(B.isBanned('x@g.us'), true);
  const again = await import('../lib/band.js?restart=1');
  assert.equal(again.isBanned('x@g.us'), true);
  B.unban('x@g.us');
  assert.equal(B.isBanned('x@g.us'), false);
});

await check('everything is off while the flag is closed', async () => {
  const src = fs.readFileSync('plugins/owner/band.js', 'utf8');
  assert.ok(/ERIN_BAND_ENABLED === '1'/.test(src), 'command has no flag');
  assert.ok(/أمر البند متوقف/.test(src), 'no stopped message');
  const hookSrc = fs.readFileSync('lib/band_hook.js', 'utf8');
  assert.ok(/ERIN_BAND_ENABLED !== '1'\) return false/.test(hookSrc), 'hook ignores the flag');
  delete process.env.ERIN_BAND_ENABLED;
  let leaves = 0;
  B.ban('flagged@g.us', 'test');
  H._resetLeaveTried();
  const hook = H.makeBandHook({ log: () => {} });
  const m = { chat: 'flagged@g.us', key: { remoteJid: 'flagged@g.us', id: 'MF' } };
  m.client = async () => ({ groupLeave: async () => { leaves++; } });
  assert.equal(await hook(m), false);
  assert.equal(leaves, 0, 'left a group while the feature is off');
  B.unban('flagged@g.us');
});

await check('the hook leaves a banned group once and ignores its messages', async () => {
  process.env.ERIN_BAND_ENABLED = '1';
  B.ban('banned@g.us', 'test');
  H._resetLeaveTried();
  let leaves = 0;
  const hook = H.makeBandHook({ log: () => {} });
  const m = { chat: 'banned@g.us', key: { remoteJid: 'banned@g.us', id: 'M1' } };
  m.client = async () => ({ groupLeave: async () => { leaves++; } });
  const r1 = await hook(m);
  const r2 = await hook(m);
  assert.equal(r1, true, 'message not ignored');
  assert.equal(r2, true);
  assert.equal(leaves, 1, 'leave attempted more than once');
  B.unban('banned@g.us');
  delete process.env.ERIN_BAND_ENABLED;
});

await check('a normal group is untouched', async () => {
  let leaves = 0;
  const hook = H.makeBandHook({ log: () => {} });
  const m = { chat: 'ok@g.us', key: { remoteJid: 'ok@g.us', id: 'M2' } };
  m.client = async () => ({ groupLeave: async () => { leaves++; } });
  assert.equal(await hook(m), false);
  assert.equal(leaves, 0);
});

await check('the command is owner-only with a numbered single-select list and a confirm step', () => {
  const src = fs.readFileSync('plugins/owner/band.js', 'utf8');
  assert.ok(/handler\.command = \['بند_جروب'\]/.test(src));
  assert.ok(/الأمر ده للمطور بس/.test(src), 'no owner gate');
  assert.ok(/single_select/.test(src), 'no single-select list');
  assert.ok(/button_title: 'تحديد'/.test(src), 'no select button');
  assert.ok(/\$\{i \+ 1\}\. /.test(src), 'rows are not numbered');
  assert.ok(/👥 \$\{g\.size\}/.test(src), 'member count missing');
  assert.ok(/هل تريد تبنيد هذا الجروب/.test(src), 'no confirmation text');
  assert.ok(/\.بند_جروب نعم/.test(src) && /\.بند_جروب لا/.test(src), 'no yes/no buttons');
  assert.ok(/groupLeave/.test(src), 'never leaves the group');
  assert.ok(/\[ERIN-BAND\]/.test(src), 'no band log');
});

await check('an empty group list answers clearly', () => {
  const src = fs.readFileSync('plugins/owner/band.js', 'utf8');
  assert.ok(/مفيش جروبات أنا فيها/.test(src));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
