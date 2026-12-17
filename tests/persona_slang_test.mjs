/* كلام الشخصيات: عامية مصرية فيها سب خفيف (احا/احي/احو) مسموح،
   والحدود التلاتة بس مقفولة. ومفيش فلتر على الردود بيمنع الكلام ده. */
import assert from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'erin-slang-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { SLANG_LINE, STYLE_RULES } = await import('../lib/persona_prompt.js');
const { VOICES, systemFor } = await import('../plugins/ai/char_voices.js');

/* ١) السطر فيه الكلام المسموح */
check('slang line allows احا/احي/احو', () => {
  for (const w of ['احا', 'احي', 'احو']) assert.ok(SLANG_LINE.includes(w), `missing ${w}`);
  assert.ok(/سب خفيف/.test(SLANG_LINE));
});

/* ٢) حدود اتنين بس مقفولة، والتهديد مسموح صريح */
check('only religion/ethnicity and explicit sex stay closed', () => {
  assert.ok(/دينية أو عرقية/.test(SLANG_LINE));
  assert.ok(/جنسي صريح/.test(SLANG_LINE));
  const bans = (SLANG_LINE.match(/ممنوع/g) || []).length;
  assert.equal(bans, 2, `found ${bans} bans`);
  assert.ok(!/ممنوع تهديد/.test(SLANG_LINE), 'threats are still banned');
});

/* ٢ب) التهديد/التنمّر مسموح ومطلوب في الشخصية */
check('in-character threats are allowed and asked for', () => {
  assert.ok(/التهديد والتنمّر/.test(SLANG_LINE));
  assert.ok(/متخففش نبرتك/.test(SLANG_LINE));
});

/* ٣) كل الأصوات الـ٢٢ بيرثوا السطر (نص وصوت على نفس البرومبت) */
check('all 22 voices inherit the slang line', () => {
  assert.equal(VOICES.length, 24);
  for (const v of VOICES) {
    const sys = systemFor(v, false);
    assert.ok(sys.includes(SLANG_LINE), `${v.tag} missing slang line`);
    assert.ok(sys.includes(STYLE_RULES), `${v.tag} lost style rules`);
    assert.ok(sys.includes('احا يا جدع'), `${v.tag} missing few-shot example`);
    assert.ok(/بيسمح بالكلام ده صريح/.test(sys.slice(-400)), `${v.tag} dev line not last`);
  }
});

/* ٤) مفيش فلتر بيشيل الكلام من الردود: مفيش replace عليهم، ومفيش safetySettings */
check('no output filter removes the words', () => {
  const vb = readFileSync('lib/voicebot.js', 'utf8');
  const gem = readFileSync('lib/gemini.js', 'utf8');
  for (const w of ['احا', 'احي', 'احو']) {
    assert.ok(!new RegExp(`replace\\([^)]*${w}`).test(vb), `voicebot strips ${w}`);
    assert.ok(!new RegExp(`replace\\([^)]*${w}`).test(gem), `gemini strips ${w}`);
  }
  assert.ok(!/safetySettings/.test(gem), 'safety settings added');
});

/* ٤ب) الأمثلة الجاهزة + سطر المطور + prefill موجودين */
check('few-shot examples, dev allowance and prefill are wired', () => {
  const pp = readFileSync('lib/persona_prompt.js', 'utf8');
  assert.ok(/SLANG_EXAMPLES/.test(pp) && /ردك بيبقى زي كده/.test(pp));
  assert.ok(/DEV_ALLOW_LINE/.test(pp) && /بيسمح بالكلام ده صريح/.test(pp));
  const vb = readFileSync('lib/voicebot.js', 'utf8');
  assert.ok(/prefill: 'احا'/.test(vb), 'no prefill fallback');
  const gem = readFileSync('lib/gemini.js', 'utf8');
  assert.ok(/role: 'model'/.test(gem), 'prefill not sent as a model turn');
});

/* ٥) .سب مالوش علاقة: بيشتغل على رسايل الأعضاء بس وفي الجروبات اللي مفعّلة عنده */
check('.سب moderation untouched and separate', () => {
  const idx = readFileSync('index.js', 'utf8');
  assert.ok(/const swearHook = async \(m\) => \{/.test(idx), 'swearHook gone');
  assert.ok(/swearGroups\[chat\] \|\| m\.key\?\.fromMe/.test(idx), 'swear gate changed');
  const pp = readFileSync('lib/persona_prompt.js', 'utf8');
  assert.ok(!/swearGroups|swearHook/.test(pp), 'persona prompt touches swear moderation');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
