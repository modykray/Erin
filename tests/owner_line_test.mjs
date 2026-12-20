/* الهوية بتيجي من الرقم مش من الاسم:
   - برومبت أي عضو عادي مافيهوش اسم صاحب البوت خالص (الاسم كان بينزل لكل الأصوات
     فالموديل كان بيخمّن ويقول لعضو «يا إيرين»).
   - سطر المالك بيتحققن بس لما اللي بيكلمك رقمه هو رقم إيرين (أو الـLID بتاعه).
   - رقمه لو مذكور في الرسالة، الصوت يعرف إن الرقم ده إيرين، من غير ما يعتبر الكاتب هو. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const P = await import('../lib/persona_prompt.js');
const V = await import('../plugins/ai/char_voices.js');
const O = await import('../lib/owner_ids.js');

const NAME = /إيرين|ايرين|ايرن/;
const OWNER_PN = '201044019293@s.whatsapp.net';
const OTHER = '201284694860@s.whatsapp.net';
const CHAT = '120363000000000042@g.us';
const msg = ({ sender, key = {} }) => ({ sender, chat: CHAT, key: { remoteJid: CHAT, ...key } });
const sys = (v, extra = {}) => P.personaSystem(v.who, { teamLine: 'فريقك المفضل: الأهلي.', ...extra });

/* ١) عضو عادي: مفيش اسم في البرومبت لأي صوت (صوت إيرين نفسه هو الشخصية، فاسمه فيه طبيعي) */
check('member prompt carries no owner name for any voice', () => {
  for (const v of V.VOICES) {
    if (v.tag === 'ERIN') continue;
    const s = sys(v);
    assert.ok(!NAME.test(s), 'الاسم اتسرّب في ' + v.tag);
    assert.ok(s.includes(P.NEUTRAL_MAKER_LINE), v.tag + ' missing the neutral maker line');
    assert.ok(!s.includes(P.MAKER_FACT_LINE), v.tag + ' got the maker fact line');
    assert.ok(!s.includes(P.PEOPLE_LINE), v.tag + ' got the friends list');
    assert.ok(!s.includes(P.OWNER_HERE_LINE), v.tag + ' got the owner line');
    assert.ok(!s.includes(P.IMPOSTOR_LINE), v.tag + ' got the impostor line (it carries the name)');
  }
});

/* ٢) اللي بيكلمك رقمه هو رقم إيرين: كل صوت يعرفه ويعامله كصاحب البوت */
check('owner prompt carries the owner identity for every voice', () => {
  for (const v of V.VOICES) {
    const s = sys(v, { fromOwner: true });
    assert.ok(s.includes(P.OWNER_HERE_LINE), v.tag + ' missing the owner line');
    assert.ok(s.includes(P.MAKER_FACT_LINE), v.tag + ' missing the maker fact');
    assert.ok(!s.includes(P.NEUTRAL_MAKER_LINE), v.tag + ' kept the neutral line for the owner');
  }
});

/* ٣) رقمه مذكور في الرسالة: الصوت يعرف إن الرقم ده إيرين، ومش بيعتبر الكاتب هو */
check('owner number mentioned: knows the number, does not crown the writer', () => {
  for (const v of V.VOICES) {
    const s = sys(v, { ownerMention: true });
    assert.ok(s.includes(P.OWNER_MENTION_LINE), v.tag + ' missing the mention line');
    assert.ok(!s.includes(P.OWNER_HERE_LINE), v.tag + ' treated the writer as the owner');
  }
  assert.ok(O.mentionsOwnerNum('شوف 201044019293 ده فين'));
  assert.ok(O.mentionsOwnerNum('@201044019293'));
  assert.ok(!O.mentionsOwnerNum('شوف 201284694860 ده فين'), 'a member number counted as the owner');
  assert.ok(!O.mentionsOwnerNum('كلام عادي من غير أرقام'));
});

/* ٤) فحص المالك من الرقم زي ما هو */
check('senderIsOwner reads the number, not the words', () => {
  assert.equal(V.senderIsOwner(msg({ sender: OWNER_PN })), true);
  assert.equal(V.senderIsOwner(msg({ sender: OTHER })), false);
  assert.equal(V.senderIsOwner(msg({ sender: 'أنا إيرين' })), false, 'a claim of identity counted as the owner');
  /* قايمة المطوّرين (m.isOwner) مش هوية: صاحب من أصحابه مايتعاملش كإنه إيرين */
  assert.equal(V.senderIsOwner({ ...msg({ sender: OTHER }), isOwner: true }), false, 'dev flag counted as the owner');
});

/* ٥) الحارس في الكود: الهوية من الرقم، ومفيش استثناء لصوت معيّن */
check('handler wires identity to the number for all voices', () => {
  const src = readFileSync('plugins/ai/char_voices.js', 'utf8');
  assert.ok(/fromOwner = senderIsOwner\(m\) \|\| toErin/.test(src), 'owner not read from the number');
  assert.ok(/ownerMention = !fromOwner && mentionsOwnerNum/.test(src), 'number mention not wired');
  assert.ok(/systemFor\(v, \{ fromOwner, ownerMention/.test(src), 'identity not passed to the prompt');
  assert.ok(!/ownerAware: v\.tag === 'SUKUNA'/.test(src), 'سوكونا لسه ليها استثناء');
  assert.ok(!/fromOwner \|\| isOwnerJid\(\[\]\)/.test(src));
});

/* ٦) التكرار ممنوع في الحالتين */
check('no-repeat rule is in every prompt', () => {
  assert.ok(P.NO_REPEAT_LINE && P.NO_REPEAT_LINE.length > 60);
  for (const v of V.VOICES) {
    assert.ok(sys(v).includes(P.NO_REPEAT_LINE), v.tag + ' (member) missing no-repeat');
    assert.ok(sys(v, { fromOwner: true }).includes(P.NO_REPEAT_LINE), v.tag + ' (owner) missing no-repeat');
  }
});

/* ٧) الصيغ القديمة اتشالت */
check('old owner/maker helpers are gone', () => {
  assert.equal(P.MAKER_LINE, undefined);
  assert.equal(P.OWNER_LINE, undefined);
  assert.equal(P.withOwnerLine, undefined);
  for (const v of V.VOICES) {
    assert.ok(!/ممكن تعترفله/.test(sys(v)), v.tag + ' still told to acknowledge every time');
  }
});

/* ٨) صوت إيرين نفسه لسه هو الشخصية (اسمه في برومبته طبيعي) */
check('the ERIN voice keeps its own persona', () => {
  assert.ok(P.ERIN_PERSONA.includes('إيرين'));
  assert.ok(V.systemFor(V.VOICES.find((v) => v.tag === 'ERIN')).includes(P.ERIN_PERSONA));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
