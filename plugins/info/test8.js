/* تست8: فيديو إيدت ٢٢ ثانية + كابشن ثابت — من غير نقطة قبل الأمر */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TEST8_VIDEO = path.join(HERE, '..', '..', 'assets', 'test8.mp4');

/* الكابشن محفوظ في الكود نفسه، مش معتمد على الملف */
export const TEST8_CAPTION = 'كل حاجة في الدنيا كانت ضدك، وأنا الوحيد اللي كنت معاك... وبرضه سبتني. 💔';

let BUF = null;
const load = () => {
  if (BUF) return BUF;
  try { BUF = fs.readFileSync(TEST8_VIDEO); } catch (e) { console.error('[ERIN-ERR] test8 media', e?.message); }
  return BUF;
};

const handler = async (m, { conn }) => {
  const vid = load();
  if (!vid) return m.reply('فيديو تست8 مش موجود في السيرفر');
  try { m.react('⏳'); } catch {}
  try {
    await conn.sendMessage(m.chat, { video: vid, mimetype: 'video/mp4', caption: TEST8_CAPTION }, { quoted: m });
    console.log('[ERIN-TEST8]', `sent kb=${Math.round(vid.length / 1024)} chat=…${String(m.chat || '').slice(-6)}`);
    try { m.react('✅'); } catch {}
  } catch (e) {
    console.log('[ERIN-TEST8]', `fail ${String(e?.message || e).slice(0, 120)}`);
    try { m.react('❌'); } catch {}
  }
};

handler.usage = ['تست8'];
handler.category = 'info';
handler.command = ['تست8'];
handler.usePrefix = false;
export default handler;

try { console.log('[ERIN-TEST8] media', fs.statSync(TEST8_VIDEO).size, 'bytes'); }
catch (e) { console.log('[ERIN-TEST8] MISSING', e?.message); }
