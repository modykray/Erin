import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/* فيديو نوت دائري: الملف جوّه الريبو (مربع 480×480 h264+aac) وبيتبعت من السيرفر نفسه */
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TEST7_VIDEO = path.join(HERE, '..', '..', 'assets', 'note7.mp4');

const example = async (m, { conn }) => {
  let vid = null;
  try { vid = fs.readFileSync(TEST7_VIDEO); } catch (e) { console.error('[ERIN-ERR] test7 media', e?.message); }
  if (!vid) return m.reply('فيديو تست7 مش موجود في السيرفر');

  await conn.circular(m.chat, {
    vid,
    sec: 21,
  }, m);
};

example.usage = ["تست7"]
example.category = "example";
example.command = ["تست7"]
export default example;

/* تأكيد عند الإقلاع إن الفيديو موجود فعلاً في الصورة اللي شغالة */
try { console.log('[ERIN-TEST7] media', fs.statSync(TEST7_VIDEO).size, 'bytes'); }
catch (e) { console.log('[ERIN-TEST7] MISSING', e?.message); }
