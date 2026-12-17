/* ممنوع أي نص رسالة عضو أو تفريغ فويس أو نص رد موديل في اللوج */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const roots = ['index.js', 'lib', 'plugins'];
const files = [];
const walk = (p) => {
  const st = fs.statSync(p);
  if (st.isDirectory()) { for (const f of fs.readdirSync(p)) walk(path.join(p, f)); }
  else if (p.endsWith('.js')) files.push(p);
};
for (const r of roots) walk(r);

const BAD = [
  /console\.(?:log|error)\([^\n]*\btext:\s*(?!String\([^)]*\)\.length)/,
  /console\.(?:log|error)\([^\n]*\bbody:\s*/,
  /console\.(?:log|error)\([^\n]*\banswer:\s*/,
  /console\.(?:log|error)\([^\n]*\bquestion:\s*/,
  /console\.(?:log|error)\([^\n]*\btranscript/,
];

check('no log line carries message text, transcripts or model answers', () => {
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8').split('\n');
    src.forEach((line, i) => {
      if (!/console\.(log|error)\(/.test(line)) return;
      if (/textLen|answerLen|chars|length|shortHash|maskId|e\?\.message|err\?\.message/.test(line)) return;
      for (const re of BAD) if (re.test(line)) bad.push(f + ':' + (i + 1) + ' ' + line.trim().slice(0, 90));
    });
  }
  assert.deepEqual(bad, [], 'text logging found:\n' + bad.join('\n'));
});

check('the voice raw log is gone', () => {
  const src = fs.readFileSync('plugins/ai/char_voices.js', 'utf8');
  assert.ok(!src.includes("'[ERIN-VOICE] raw'"), 'raw voice log still present');
});

check('no duel module or duel logs remain', () => {
  assert.ok(!fs.existsSync('lib/duel.js'), 'lib/duel.js still exists');
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!src.includes('[ERIN-DUEL]'), f + ' still logs duel lines');
  }
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
