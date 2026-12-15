/* .pdf — يحوّل الصورة المردود عليها لملف PDF.
   الشغل كله محلي (sharp + مولّد PDF صغير)، مفيش أي رفع لأي خدمة. */
import { quotedImage, imageToPdf } from '../../lib/media_tools.js';
import { cooldown } from '../../lib/funlib.js';

const handler = async (m, { conn }) => {
  if (!cooldown('pdf', m.chat, 5000)) return;
  let buf = null;
  try {
    buf = await quotedImage(m);
  } catch (e) {
    console.log('[ERIN-PDF] download-fail', String(e?.message || e).slice(0, 120));
  }
  if (!buf) return m.reply('*رد على صورة وأنا أحوّلها PDF* 📄');
  try {
    const pdf = await imageToPdf(buf);
    await conn.sendMessage(
      m.chat,
      {
        document: pdf,
        mimetype: 'application/pdf',
        fileName: `erin-${Date.now()}.pdf`,
        caption: '📄 *اتحوّلت PDF*',
      },
      { quoted: m }
    );
    console.log('[ERIN-PDF] ok', pdf.length);
  } catch (e) {
    console.log('[ERIN-PDF] fail', String(e?.message || e).slice(0, 120));
    await m.reply('*مقدرتش أحوّل الصورة دي. جرّب صورة تانية*');
  }
};

handler.usage = ['pdf'];
handler.category = 'other';
handler.command = ['pdf', 'بي_دي_اف'];

export default handler;
