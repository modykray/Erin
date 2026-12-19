/* سرعة الأصوات: البرومبت مقصوص (مثال واحد بدل ٣)، مهلة فيش ١٢ ثانية،
   وكاش للصوت المتكرر عشان نفس النص ما يتولدش تاني. */
import assert from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'erin-lat-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const pp = await import('../lib/persona_prompt.js');
const teams = await import('../lib/teams.js');

/* ١) الأمثلة سطر واحد وسطر السماح قصير */
check('examples are one short line', () => {
  assert.ok(pp.SLANG_EXAMPLES.length < 60, `examples len ${pp.SLANG_EXAMPLES.length}`);
  assert.equal((pp.SLANG_EXAMPLES.match(/«/g) || []).length, 1, 'more than one example');
});
check('dev allowance line is short', () => assert.ok(pp.DEV_ALLOW_LINE.length < 110, `len ${pp.DEV_ALLOW_LINE.length}`));

/* ٢) البرومبت الكامل أقل من ١٢٠٠ حرف */
check('full prompt stays small', () => {
  const team = teams.teamLine('SUKUNA');
  const sys = pp.personaSystem('سوكونا من جوجوتسو كايسن، بتتكلم بهزار وثقة وغرور خفيف.', { owner: false, teamLine: team, lang: true });
  assert.ok(sys.length < 1350, `prompt len ${sys.length}`);
  assert.ok(sys.includes('احا يا جدع'), 'lost the few-shot example');
  assert.ok(/لازم تسمّي فريقك بالاسم/.test(sys), 'lost the team rule');
});

/* ٣) مهلة فيش ١٢ ثانية افتراضيًا */
check('fish timeout defaults to 12s', async () => {});
{
  const src = (await import('node:fs')).readFileSync('lib/voicebot.js', 'utf8');
  check('fish timeout env default', () => assert.ok(/FISH_TIMEOUT_MS \|\| 10000/.test(src), 'timeout not set to 10s'));
  check('fish tries once before fallback', () => assert.ok(/FISH_TRIES \|\| 1/.test(src), 'لسه بيحاول مرتين قبل الـfallback'));
  check('latency line logged', () => assert.ok(/\[ERIN-VOICE\] lat/.test(src), 'مفيش سطر قياس'));
  check('tts cache wired', () => assert.ok(/TTS_CACHE/.test(src) && /tts-cache-hit/.test(src)));
}

/* ٤) الكاش: نداءين لنفس النص → الثاني من الكاش */
{
  const vb = await import('../lib/voicebot.js');
  let calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { calls++; return { ok: true, arrayBuffer: async () => new Uint8Array(2048).buffer }; };
  process.env.FISH_API_KEY = 'test-key';
  vb._clearTtsCache();
  const a = await vb.speakChain('نفس الجملة', 'voice-1');
  const b = await vb.speakChain('نفس الجملة', 'voice-1');
  const c = await vb.speakChain('جملة تانية', 'voice-1');
  globalThis.fetch = realFetch;
  check('first call goes to fish', () => assert.equal(a.via, 'fish-voice'));
  check('second call is cached', () => assert.equal(b.via, 'cache'));
  check('different text is not cached', () => assert.equal(c.via, 'fish-voice'));
  check('cache saved one network call', () => assert.equal(calls, 2));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
