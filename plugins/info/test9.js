import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomInt } from 'crypto';

/* فيديو نوت دائري زي تست7 بالظبط، بس بفيديو من اتنين.
   الاتنين جوّه الريبو (مربع 480×480 h264+aac) وبيتبعتوا من السيرفر نفسه،
   والاختيار بيتعمل من جديد مع كل استخدام. */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = path.join(HERE, '..', '..', 'assets', 'test9.mp4');
const B = path.join(HERE, '..', '..', 'assets', 'test9b.mp4');

export const TEST9_CLIPS = [
  { file: A, sec: 32 },
  { file: B, sec: 20 },
];

const load = (file) => {
  try { return fs.readFileSync(file); } catch (e) { console.error('[ERIN-ERR] test9 media', e?.message); return null; }
};

const example = async (m, { conn }) => {
  /* اختيار عشوائي جديد مع كل استخدام — مش محفوظ ولا متكرر بنمط */
  const clip = TEST9_CLIPS[randomInt(TEST9_CLIPS.length)];
  let vid = load(clip.file);
  let use = clip;
  if (!vid) {
    /* لو واحد منهم مش موجود في الصورة، بنبعت التاني بدل ما الأمر يفشل */
    const alt = TEST9_CLIPS.find((c) => c.file !== clip.file);
    const buf = alt ? load(alt.file) : null;
    if (!buf) return m.reply('فيديو تست9 مش موجود في السيرفر');
    vid = buf; use = alt;
  }

  await conn.circular(m.chat, {
    vid,
    sec: use.sec,
  }, m);

  console.log('[ERIN-TEST9]', `send clip=${path.basename(use.file)} kb=${Math.round(vid.length / 1024)}`);
};

example.usage = ["تست9"]
example.category = "info";
example.command = ["تست9"]
export default example;

/* تأكيد عند الإقلاع إن الفيديوهات موجودة فعلاً في الصورة اللي شغالة */
for (const c of TEST9_CLIPS) {
  try { console.log('[ERIN-TEST9] media', path.basename(c.file), fs.statSync(c.file).size, 'bytes'); }
  catch (e) { console.log('[ERIN-TEST9] MISSING', path.basename(c.file), e?.message); }
}
