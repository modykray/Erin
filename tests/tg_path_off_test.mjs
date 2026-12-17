/* مسار تليجرام في الأغاني مقفول: جلسته مرفوضة (AUTH_KEY_DUPLICATED) وكل محاولة كانت بتضيع وقت.
   الصوت بيمشي: ساوندكلود → يوتيوب (yt-dlp). والمكان التاني اللي كان بيستخدم الجلسة (ملفات أكبر من ١٥ ميجا) اتقفل افتراضيًا. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const song = readFileSync('plugins/download/song.js', 'utf8');
const ytdl = readFileSync('system/ytdl.js', 'utf8');

check('no telegram call left in the song command', () => {
  assert.ok(!/tgBotAudio/.test(song), 'tgBotAudio still called');
  assert.ok(!/numbers\/telegram\.js/.test(song), 'song.js still imports the telegram module');
  assert.ok(!/'audio-tg'/.test(song), 'audio-tg error path still there');
});

check('youtube path stays the fallback right after soundcloud', () => {
  const sc = song.indexOf("if (name === 'sc')");
  const yt = song.indexOf('(ب) الاحتياط: yt-dlp');
  assert.ok(sc > -1 && yt > -1, 'chain markers missing');
  assert.ok(sc < yt, 'soundcloud not before youtube');
  assert.ok(/fetchMedia\(url, 'audio'\)/.test(song), 'yt-dlp audio fetch missing');
});

check('big files no longer try telegram by default', () => {
  assert.ok(/buf\.length > 15 \* 1024 \* 1024 && process\.env\.ERIN_TG_BIG_SEND === '1'/.test(ytdl), 'telegram big-send not gated');
});

check('whatsapp document fallback still exists for big files', () => {
  assert.ok(/whatsapp document fallback/.test(ytdl), 'no fallback log');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
