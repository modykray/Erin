/* الكلمات: لازم تدور بطبقات بالترتيب (LRCLIB get → LRCLIB search بالاسم والفنان →
   LRCLIB بالاسم لوحده → lyrics.ovh → Genius)، ولو كله فشل الرسالة تذكر الأغنية والفنان. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const src = readFileSync('plugins/download/song.js', 'utf8');

check('lrclib get with artist_name and track_name', () => {
  assert.ok(/lrclib\.net\/api\/get\?artist_name=/.test(src));
  assert.ok(/track_name=\$\{encodeURIComponent\(song\)\}/.test(src));
});

check('lrclib search uses track_name and artist_name', () => {
  assert.ok(/api\/search\?track_name=\$\{encodeURIComponent\(song\)\}&artist_name=/.test(src));
});

check('falls back to track_name only', () => {
  assert.ok(/api\/search\?track_name=\$\{encodeURIComponent\(song\)\}`/.test(src));
});

check('lyrics.ovh and genius are used', () => {
  assert.ok(/api\.lyrics\.ovh\/v1\//.test(src));
  assert.ok(/genius\.com\/api\/search\/multi/.test(src));
});

check('genius gets a browser user-agent', () => {
  assert.ok(/LYR_BROWSER_UA/.test(src));
  assert.ok(/search\/multi\?q=\$\{encodeURIComponent\(q\)\}`, 10000, LYR_BROWSER_UA\)/.test(src));
});

check('title cleanup strips official/lyrics/remix', () => {
  assert.ok(/const lyrCleanTitle/.test(src));
  assert.ok(/official\\s\+\(music\\s\+\)\?video/.test(src) || /official/.test(src));
});

check('failure message names the song and artist', () => {
  assert.ok(/مش لاقي كلمات \*\$\{triedWith\}\*/.test(src), 'message does not include title+artist');
  assert.ok(/const triedWith = \[title, rec\?\.artist\]/.test(src));
});

check('video description layer with block filter', () => {
  assert.ok(/const lyrBlockOk/.test(src));
  assert.ok(/lyrBlockFromDescription/.test(src));
  assert.ok(/yt-desc/.test(src));
  assert.ok(src.includes('اشترك') && src.includes('subscribe') && src.includes('جميع الحقوق'), 'block filter words missing');
});

check('arabic lyrics search runs on youtube descriptions', () => {
  assert.ok(/const lyrWebSearch/.test(src));
  assert.ok(/\['كلمات', title, artist\]/.test(src));
  assert.ok(/searchYTV\(q, 5\)/.test(src));
  assert.ok(/ytDescription\(v\.url\)/.test(src));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
