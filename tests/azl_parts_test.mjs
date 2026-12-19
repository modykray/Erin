/* .عزل — اختيار الملفين من ناتج البوت، والحدود. من غير شبكة. */
import assert from 'node:assert';
import { pickParts, checkLimits, LIMITS } from '../lib/voice/parts.js';

let pass = 0; const fails = [];
const check = (name, fn) => { try { fn(); pass++; } catch (e) { fails.push(name + ' — ' + e.message); } };

const f = (name, type = 'audio', bytes = 1000) => ({ name, type, bytes, buffer: Buffer.alloc(bytes) });

check('بيعرف vocals و instrumental بالاسم', () => {
  const r = pickParts([f('song_instrumental.mp3'), f('song_vocals.mp3')]);
  assert.equal(r.vocals.name, 'song_vocals.mp3');
  assert.equal(r.music.name, 'song_instrumental.mp3');
});

check('الترتيب لو الأسماء مش معروفة', () => {
  const r = pickParts([f('a.mp3'), f('b.mp3')]);
  assert.equal(r.vocals.name, 'a.mp3');
  assert.equal(r.music.name, 'b.mp3');
});

check('بيرفض الملفات الفاضية والفاشلة', () => {
  const r = pickParts([{ name: 'x_vocals.mp3', type: 'audio', error: 'boom' }, { name: 'y.mp3', type: 'audio', bytes: 0 }]);
  assert.equal(r.vocals, null);
  assert.equal(r.music, null);
});

check('مفيش ملفات = مفيش ناتج', () => {
  const r = pickParts([]);
  assert.equal(r.vocals, null);
  assert.equal(r.music, null);
});

check('حد ١٩ ميجا', () => {
  assert.equal(checkLimits({ bytes: LIMITS.bytes }).ok, true);
  assert.equal(checkLimits({ bytes: LIMITS.bytes + 1 }).why, 'big');
});

check('حد ١٠ دقايق', () => {
  assert.equal(checkLimits({ seconds: 600 }).ok, true);
  assert.equal(checkLimits({ seconds: 601 }).why, 'long');
});

check('ملف من غير مدة معروفة بيعدي', () => {
  assert.equal(checkLimits({ bytes: 1024, seconds: 0 }).ok, true);
});

if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(pass + ' passed, 0 failed');
