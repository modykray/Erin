/* .انمي: بحث وتفاصيل من AniList المجاني، من غير تحميل ولا روابط مشاهدة. */
import assert from 'node:assert';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };
const src = fs.readFileSync('plugins/tools/anime_info.js', 'utf8');

check('الأمر اسمه انمي', () => assert.ok(/command = \['انمي'\]/.test(src)));
check('المصدر مجاني بدون مفتاح', () => {
  assert.ok(/graphql\.anilist\.co/.test(src));
  assert.ok(!/process\.env\.[A-Z_]*KEY/.test(src));
});
check('بيجيب القصة والحلقات والتقييم والغلاف', () => {
  for (const k of ['description', 'episodes', 'averageScore', 'coverImage', 'nextAiringEpisode']) assert.ok(src.includes(k), 'ناقص ' + k);
});
check('مفيش تحميل ولا رابط مشاهدة', () => {
  assert.ok(!/\.mp4|download|streaming|watch\?/i.test(src));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
