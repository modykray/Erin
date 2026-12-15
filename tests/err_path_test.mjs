/* ممنوع نص خطأ إنجليزي خام يوصل لشات — الرد لازم يبقى عربي، والخطأ يتسجل في الكونسول بس. */
import assert from 'node:assert';
import { politeError } from '../lib/err_reply.js';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const replies = [];
const m = { reply: (t) => replies.push(String(t)) };
const orig = console.error; let logged = 0;
console.error = () => { logged++; };
politeError(m, new Error('Command failed: ffmpeg -i x.gif'), 'TEST');
console.error = orig;

check('replies exactly once', () => assert.equal(replies.length, 1));
check('reply is Arabic', () => assert.ok(/[ء-ي]/.test(replies[0]), replies[0]));
check('reply has no English error text', () => assert.ok(!/Command failed|ffmpeg|Error|is not defined|undefined/i.test(replies[0]), replies[0]));
check('error was logged to console', () => assert.ok(logged >= 1));

/* أسماء اللوجو: الشرطة والشرطة التحتية لازم يحلّوا لنفس الأمر */
const { default: logo } = await import('../plugins/logo/textpro.js');
const cmds = logo.command;
check('logo has underscore names', () => assert.ok(cmds.includes('لوجو_ناروتو')));
check('logo has hyphen aliases', () => assert.ok(cmds.includes('لوجو-ناروتو')));
check('logo covers 21 styles', () => assert.ok(cmds.filter((c) => !c.includes('-')).length === 21, String(cmds.length)));

/* كل ملفات الأفعال ما بترمي خطأ خام */
const gifs = ['baka', 'cry', 'dance', 'highfive', 'hug', 'laugh', 'slap'];
for (const g of gifs) {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL(`../plugins/gif/${g}.js`, import.meta.url), 'utf8'));
  check(`${g}: no raw error reply`, () => assert.ok(!/reply\(\s*e\.message\s*\)/.test(src)));
}
console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
