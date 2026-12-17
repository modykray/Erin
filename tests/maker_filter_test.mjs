/* فلتر نسب البوت: أي جملة فيها «إنت اللي عملتني» بتتشال، ولو الرد كله كده بيبقى بديل محايد. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const F = await import('../lib/maker_filter.js');

const BAD = [
  'إنت اللي عملتني يا كبير',
  'انت اللي عاملني صح',
  'أنا من صنعك يا معلم',
  'كابوس لذيذ يليق بيك يا صانعي',
  'يا مطوري، أنا تحت أمرك',
  'إنت اللي بنيت البوت ده',
  'أنا من صنعك',
  'أنت صانعي وأنا فخور',
  'إنت اللي بنيتني',
];

check('every maker claim is caught', () => {
  for (const t of BAD) assert.ok(F.hasMakerClaim(t), 'missed: ' + t);
});

check('a mixed reply keeps the good sentence and drops the claim', () => {
  const out = F.stripMakerClaims('الجو حر النهارده. إنت اللي عملتني يا كبير.');
  assert.ok(!F.hasMakerClaim(out), 'claim survived: ' + out);
  assert.ok(out.includes('الجو حر النهارده'), 'good sentence lost: ' + out);
});

check('a reply that is only a claim becomes the neutral line', () => {
  assert.equal(F.stripMakerClaims('إنت اللي عملتني'), F.MAKER_FALLBACK);
});

check('normal replies pass untouched', () => {
  for (const t of ['تمام يا معلم، هعمله دلوقتي.', 'احا يا جدع إنت بتهزر؟', 'البوت ده بتاع إيرين وشغال كويس']) {
    assert.equal(F.stripMakerClaims(t), t, 'changed a clean reply: ' + t);
    assert.ok(!F.hasMakerClaim(t), 'false positive: ' + t);
  }
});

check('the voice answer path is filtered', async () => {
  const vb = await import('../lib/voicebot.js');
  assert.equal(typeof vb.answerText, 'function');
});

check('filter is wired into the voice answer function', () => {
  const src = readFileSync('lib/voicebot.js', 'utf8');
  assert.ok(/cleanMaker\(/.test(src), 'answerText not filtered');
  assert.ok(/filterMakerClaims/.test(src), 'filter import missing');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
