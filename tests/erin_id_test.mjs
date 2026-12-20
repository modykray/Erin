/* هوية إيرين في مفتاح .bb: رقمه أو الـLID بتاعه بس، ومفيش أي fallback لملكية عامة. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eid-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const E = await import('../lib/erin_id.js');
const B = await import('../lib/bb_mode.js');
const P = await import('../lib/persona_prompt.js');

const msg = (ids, extra = {}) => ({ chat: '120363413125594895@g.us', sender: ids.sender, key: { ...ids, remoteJid: '120363413125594895@g.us' }, ...extra });

await check('Erin by his number', () => assert.equal(E.isErin(msg({ sender: '201044019293@s.whatsapp.net' })), true));

await check('Erin by his number with a device suffix', () => assert.equal(E.isErin(msg({ sender: '201044019293:12@s.whatsapp.net' })), true));

await check('Erin by his LID only (after the pair is learned)', async () => {
  const M = await import('../lib/member.js');
  const lid = '168659775398062@lid';
  assert.equal(E.isErin(msg({ sender: lid })), false, 'LID مجهول اتعرف من غير تعلم');
  M.learnLidPn(lid, '201044019293@s.whatsapp.net');
  assert.equal(E.isErin(msg({ sender: lid })), true);
});

await check('Erin as a group participant field', () => assert.equal(E.isErin(msg({ sender: '999@s.whatsapp.net', participant: '201044019293@s.whatsapp.net' })), true));

await check('a similar number is not Erin', () => {
  assert.equal(E.isErin(msg({ sender: '201044013293@s.whatsapp.net' })), false);
  assert.equal(E.isErin(msg({ sender: '2010440192931@s.whatsapp.net' })), false);
  assert.equal(E.isErin(msg({ sender: '20104401929@s.whatsapp.net' })), false);
});

await check('a normal member is not Erin', () => assert.equal(E.isErin(msg({ sender: '201012345678@s.whatsapp.net' })), false));

await check('a group jid never counts as a person', () => {
  assert.equal(E.isErin({ chat: '120363413125594895@g.us', key: { remoteJid: '120363413125594895@g.us' } }), false);
});

await check('being flagged owner is not enough: no fallback', () => {
  const m = msg({ sender: '201012345678@s.whatsapp.net' }, { isOwner: true });
  assert.equal(E.isErin(m), false);
});

await check('respect applies to Erin only when .bb is on', () => {
  B.setBB(true);
  const erin = msg({ sender: '201044019293@s.whatsapp.net' });
  const other = msg({ sender: '201012345678@s.whatsapp.net' });
  assert.equal(B.respectFor(true, E.isErin(erin)), true);
  assert.equal(B.respectFor(true, E.isErin(other)), false);
});

await check('the respectful prompt goes to Erin and the normal one to everyone else', () => {
  const erinSys = P.personaSystem('سوكونا', { respect: true, lang: true, fromOwner: true });
  const otherSys = P.personaSystem('سوكونا', { respect: false, lang: true });
  assert.ok(erinSys.includes(P.RESPECT_LINE));
  assert.ok(!otherSys.includes(P.RESPECT_LINE), 'respect leaked to a normal member');
});


await check('all three of his numbers count as the owner', () => {
  for (const n of ['201044019293', '201554302724', '201044013292']) {
    assert.equal(E.isErin(msg({ sender: n + '@s.whatsapp.net' })), true, n + ' مش متعرف');
  }
  assert.equal(E.isErin(msg({ sender: '201118967793@s.whatsapp.net' })), false, 'عضو عادي اتعرف كمالك');
});

await check('the voice handler decides respect with isErin, not the general owner flag', () => {
  const src = fs.readFileSync('plugins/ai/char_voices.js', 'utf8');
  assert.ok(/respect = !!v\.respectWithBB && isBBOn\(\) && toErin/.test(src), 'respect not gated on isErin');
  assert.ok(/const toErin = isErin\(m\)/.test(src), 'no explicit identity check');
  assert.ok(!/respect = .*senderIsOwner/.test(src), 'still using the general owner helper for respect');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
