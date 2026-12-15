/* .قص — يقص الصورة المردود عليها بشكل دايري. محلي بالكامل. */
import { quotedImage, circleCrop } from '../../lib/media_tools.js';
import { cooldown } from '../../lib/funlib.js';

const handler = async (m, { conn }) => {
  if (!cooldown('circle', m.chat, 5000)) return;
  let buf = null;
  try {
    buf = await quotedImage(m);
  } catch (e) {
    console.log('[ERIN-CIRCLE] download-fail', String(e?.message || e).slice(0, 120));
  }
  if (!buf) return m.reply('*رد على صورة وأنا أقصها دايري* ⭕');
  try {
    const out = await circleCrop(buf);
    await conn.sendMessage(m.chat, { image: out, caption: '⭕ *قص دايرة*' }, { quoted: m });
    console.log('[ERIN-CIRCLE] ok', out.length);
  } catch (e) {
    console.log('[ERIN-CIRCLE] fail', String(e?.message || e).slice(0, 120));
    await m.reply('*مقدرتش أقص الصورة دي. جرّب صورة تانية*');
  }
};

handler.usage = ['قص'];
handler.category = 'tools';
handler.command = ['قص', 'دايري', 'دائري'];

export default handler;
