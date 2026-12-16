/* سطر "اللي بيكلمك ده إيرين": بيتحط للمالك بس، في الأمر وفي استكمال الفويس. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const P = await import('../lib/persona_prompt.js');
const V = await import('../plugins/ai/char_voices.js');
const O = await import('../lib/owner_ids.js');

const OWNER_PN = '201044013292@s.whatsapp.net';
const OWNER_LID = '168659775398062@lid';
const OTHER = '201284694860@s.whatsapp.net';
const CHAT = '120363000000000042@g.us';

const msg = ({ sender, chat = CHAT, key = {} }) => ({ sender, chat, key: { remoteJid: chat, ...key } });

check('owner by phone number gets the line', () => {
  const sys = P.personaSystem('سوكونا', { owner: V.senderIsOwner(msg({ sender: OWNER_PN })) });
  assert.ok(sys.includes(P.OWNER_LINE), 'missing owner line');
});

check('owner by LID gets the line', () => {
  assert.equal(V.senderIsOwner(msg({ sender: OWNER_LID })), true);
});

check('owner detected from remoteJidAlt in a DM', () => {
  assert.equal(V.senderIsOwner(msg({ sender: '999@lid', chat: '999@lid', key: { remoteJidAlt: OWNER_PN } })), true);
});

check('another member does not get the line', () => {
  const sys = P.personaSystem('سوكونا', { owner: V.senderIsOwner(msg({ sender: OTHER })) });
  assert.ok(!sys.includes(P.OWNER_LINE), 'owner line leaked to a normal member');
});

check('a group message from someone else never gets it', () => {
  assert.equal(V.senderIsOwner(msg({ sender: OTHER })), false);
});

check('every voice inherits the maker line but not the owner line', () => {
  for (const v of V.VOICES) {
    const sys = P.personaSystem(v.who, { owner: false });
    assert.ok(sys.includes('إيرين'), v.tag + ' missing maker line');
    assert.ok(!sys.includes(P.OWNER_LINE), v.tag + ' has the owner line by default');
  }
});

check('every voice refuses the impersonation claim, for anyone', () => {
  for (const v of V.VOICES) {
    const sys = P.personaSystem(v.who, { owner: false });
    assert.ok(sys.includes(P.IMPOSTOR_LINE), v.tag + ' missing impostor line');
  }
});

check('the impostor line does not make the owner line appear', () => {
  const sys = P.personaSystem('سوكونا', { owner: false });
  assert.ok(!sys.includes(P.OWNER_LINE));
});

check('the line is added once, not twice', () => {
  const once = P.withOwnerLine('X', true);
  assert.equal(P.withOwnerLine(once, true), once);
});

check('every voice has a real persona, not a generic one', () => {
  for (const v of V.VOICES) {
    assert.ok(v.who && v.who.length >= 25, v.tag + ' persona too thin: ' + v.who);
    assert.ok(v.label && v.names?.length, v.tag + ' missing label/names');
    assert.ok(v.who.trim().length >= 25, v.tag + ' persona too short');
  }
});

check('owner ids are read from env defaults', () => {
  assert.ok(O.isOwnerJid(OWNER_PN));
  assert.ok(O.isOwnerJid(OWNER_LID));
  assert.ok(!O.isOwnerJid(OTHER));
});

check('voice continuation adds the line for the owner and not for others', async () => {});
{
  const { withOwnerLine } = P;
  check('continuation path: owner speaker keeps the line', () => {
    const stored = P.personaSystem('سوكونا', { owner: false });
    assert.ok(withOwnerLine(stored, O.isOwnerJid([OWNER_PN])).includes(P.OWNER_LINE));
    assert.ok(!withOwnerLine(stored, O.isOwnerJid([OTHER])).includes(P.OWNER_LINE));
  });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
