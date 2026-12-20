/* مفتاح .bb: احترام سوكونا لإيرين لوحده، وحالة على الفوليوم بتفضل بعد الريستارت. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const B = await import('../lib/bb_mode.js');
const P = await import('../lib/persona_prompt.js');

await check('default is off', () => assert.equal(B.isBBOn(), false));

await check('turning it on writes the file on the volume', () => {
  B.setBB(true);
  assert.equal(B.isBBOn(), true);
  const j = JSON.parse(fs.readFileSync(B.bbFile(), 'utf8'));
  assert.equal(j.on, true);
});

await check('the state survives a restart', async () => {
  const again = await import('../lib/bb_mode.js?restart=1');
  assert.equal(again.isBBOn(), true);
});

await check('respect only applies to Erin when the switch is on', () => {
  assert.equal(B.respectFor(true, true), true);
  assert.equal(B.respectFor(true, false), false);
  assert.equal(B.respectFor(false, true), false);
  B.setBB(false);
  assert.equal(B.respectFor(true, true), false);
});

await check('respect prompt has no slang and no threat, and wins over .اس', () => {
  /* الاحترام بيتحط لصاحب البوت بس — عشان كده fromOwner معاه */
  const sys = P.personaSystem('سوكونا', { respect: true, lang: true, fromOwner: true });
  assert.ok(sys.includes(P.RESPECT_LINE), 'respect line missing');
  assert.ok(!/احا|احي|احو/.test(sys), 'slang leaked');
  assert.ok(!sys.includes(P.DEV_ALLOW_LINE), 'allow line leaked');
  assert.ok(!sys.includes(P.SLANG_LINE), 'slang rule leaked');
});

await check('normal prompt is unchanged for everyone else', () => {
  const sys = P.personaSystem('سوكونا', { lang: true });
  assert.ok(!sys.includes(P.RESPECT_LINE));
  assert.ok(sys.includes(P.SLANG_LINE));
});

await check('the command is owner-only with two buttons and a persisted state', () => {
  const src = fs.readFileSync('plugins/owner/bb.js', 'utf8');
  assert.ok(/handler\.command = \['bb'\]/.test(src));
  assert.ok(/onId: '\.bb تشغيل'/.test(src) && /offId: '\.bb ايقاف'/.test(src));
  assert.ok(/الأمر ده للمالك بس/.test(src));
});

await check('Sukuna carries the flag and other voices do not', async () => {
  const mod = await import('../plugins/ai/char_voices.js');
  const rows = mod.VOICES;
  assert.equal(rows.find((v) => v.tag === 'SUKUNA').respectWithBB, true);
  assert.ok(!rows.find((v) => v.tag === 'GUMBALL').respectWithBB);
});


await check('owner message carries the owner line instead of the impostor line', () => {
  const sys = P.personaSystem('سوكونا', { lang: true, fromOwner: true });
  assert.ok(sys.includes(P.OWNER_HERE_LINE), 'owner line missing');
  assert.ok(!sys.includes(P.IMPOSTOR_LINE), 'impostor line still there for the owner');
  assert.ok(/الحقيقي/.test(sys) === false || /ممنوع تمامًا تقول إنك/.test(sys), 'owner line wording');
});

await check('everyone else gets the neutral line and no owner line', () => {
  const sys = P.personaSystem('سوكونا', { lang: true });
  assert.ok(sys.includes(P.NEUTRAL_MAKER_LINE));
  assert.ok(!sys.includes(P.OWNER_HERE_LINE));
  assert.ok(!/إيرين/.test(sys), 'الاسم رجع لبرومبت عضو عادي');
});

await check('.bb on: respect for the owner only, others stay normal', () => {
  B.setBB(true);
  const ownerSys = P.personaSystem('سوكونا', { lang: true, fromOwner: true, respect: B.respectFor(true, true) });
  const otherSys = P.personaSystem('سوكونا', { lang: true, fromOwner: false, respect: B.respectFor(true, false) });
  assert.ok(ownerSys.includes(P.RESPECT_LINE), 'owner must get respect');
  assert.ok(!otherSys.includes(P.RESPECT_LINE), 'others must not get respect');
  assert.ok(otherSys.includes(P.SLANG_LINE), 'others keep normal tone');
  B.setBB(false);
});

await check('all voices read the owner identity from the number', () => {
  const src = fs.readFileSync('plugins/ai/char_voices.js', 'utf8');
  assert.ok(/fromOwner = senderIsOwner\(m\) \|\| toErin/.test(src), 'owner detection not wired');
  assert.ok(/const toErin = isErin\(m\)/.test(src), 'identity not read from the number');
  assert.ok(/systemFor\(v, \{ fromOwner/.test(src), 'owner line not passed to the prompt');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
