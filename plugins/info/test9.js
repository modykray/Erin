import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/* فيديو نوت دائري زي تست7 بالظبط، بس بفيديو تاني.
   الملف جوّه الريبو (مربع 480×480 h264+aac، ٣٢ ثانية) وبيتبعت من السيرفر نفسه. */
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TEST9_VIDEO = path.join(HERE, '..', '..', 'assets', 'test9.mp4');
export const TEST9_SEC = 32;

const example = async (m, { conn }) => {
  let vid = null;
  try { vid = fs.readFileSync(TEST9_VIDEO); } catch (e) { console.error('[ERIN-ERR] test9 media', e?.message); }
  if (!vid) return m.reply('فيديو تست9 مش موجود في السيرفر');

  await conn.circular(m.chat, {
    vid,
    sec: TEST9_SEC,
  }, m);
};

example.usage = ["تست9"]
example.category = "info";
example.command = ["تست9"]
export default example;

/* تأكيد عند الإقلاع إن الفيديو موجود فعلاً في الصورة اللي شغالة */
try { console.log('[ERIN-TEST9] media', fs.statSync(TEST9_VIDEO).size, 'bytes'); }
catch (e) { console.log('[ERIN-TEST9] MISSING', e?.message); }
