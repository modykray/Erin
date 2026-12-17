/* شخصية صوت «إيرين»: نسخة من طبع صاحب البوت، لوحده بس — مش بتتسرب لباقي الأصوات،
   ولسه بتحترم القواعد المشتركة (منع الانتحال، معرفة المطوّر، الفرق، مفتاح .اس). */
import assert from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'erin-persona-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const P = await import('../lib/persona_prompt.js');
const V = await import('../plugins/ai/char_voices.js');

const byTag = (t) => V.VOICES.find((v) => v.tag === t);
const sysOf = (t) => V.systemFor(byTag(t));

/* ١) الصوت نفسه بقى الشخصية */
check('the ERIN voice carries the persona', () => {
  assert.ok(P.ERIN_PERSONA && P.ERIN_PERSONA.length > 400, 'ERIN_PERSONA missing');
  assert.equal(byTag('ERIN').who, P.ERIN_PERSONA, 'ERIN voice not using the persona');
  assert.ok(sysOf('ERIN').includes(P.ERIN_PERSONA), 'prompt missing the persona');
});

check('the persona names his real markers', () => {
  for (const w of ['بقولك', 'يعم', 'يسطا', 'صلي على النبي', 'انا املي فيك كبير', '🐦']) {
    assert.ok(P.ERIN_PERSONA.includes(w), 'missing marker: ' + w);
  }
  assert.ok(/مثال|أمثلة/.test(P.ERIN_PERSONA), 'no few-shot examples');
});

/* ٢) مش بتسرب لباقي الأصوات */
check('no other voice gets the ERIN persona', () => {
  for (const v of V.VOICES) {
    if (v.tag === 'ERIN') continue;
    assert.ok(!V.systemFor(v).includes(P.ERIN_PERSONA), v.tag + ' got the ERIN persona');
  }
});

/* ٣) القواعد المشتركة لسه شغالة على صوت إيرين */
check('ERIN still obeys the shared rules', () => {
  const s = sysOf('ERIN');
  assert.ok(s.includes(P.STYLE_RULES), 'lost style rules');
  assert.ok(s.includes(P.IMPOSTOR_LINE), 'lost impostor line');
  assert.ok(s.includes(P.MAKER_FACT_LINE), 'lost maker knowledge');
  assert.ok(s.includes(P.NO_REPEAT_LINE), 'lost no-repeat rule');
  assert.ok(s.includes(P.PALESTINE_LINE), 'lost palestine line');
  assert.ok(s.includes('منتخب') || s.includes('فريق'), 'lost team line');
});

/* ٤) مفتاح .اس بيتحكم في السب على صوت إيرين زي أي صوت */
check('slang switch still governs the ERIN voice', () => {
  const off = P.personaSystem(P.ERIN_PERSONA, { lang: false, teamLine: 'فريقك: الأهلي.' });
  assert.ok(!off.includes(P.SLANG_LINE), 'slang leaked while off');
  assert.ok(!off.includes(P.DEV_ALLOW_LINE), 'allowance leaked while off');
  const on = P.personaSystem(P.ERIN_PERSONA, { teamLine: 'فريقك: الأهلي.' });
  assert.ok(on.includes(P.SLANG_LINE) && on.includes(P.DEV_ALLOW_LINE), 'slang missing while on');
});

/* ٥) البرومبت مش بيتضخم لدرجة تبطّئ الرد */
check('ERIN prompt stays within a sane length', () => {
  const s = sysOf('ERIN');
  assert.ok(s.length <= 2800, 'ERIN prompt too long: ' + s.length);
  for (const v of V.VOICES) {
    if (v.tag === 'ERIN') continue;
    assert.ok(V.systemFor(v).length <= 2000, v.tag + ' prompt too long: ' + V.systemFor(v).length);
  }
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
