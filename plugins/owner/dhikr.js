/* ذكر: تشغيل/إيقاف الذكر الدوري (للمالك بس، وبدون أي رد على غير المالك) */
import { isOn, setOn } from '../../system/dhikr.js';

const handler = async (m, { conn }) => {
  if (!m.isOwner) return;
  if (process.env.DHIKR_ENABLED !== '1') return conn.sendMessage(m.chat, { text: '⏸ *الذكر الدوري ملغي*' }, { quoted: m });
  const arg = String(m.text || '').trim().split(/\s+/)[0] || '';
  if (/^(وقف|قف|إيقاف|ايقاف|بطل)$/.test(arg)) {
    setOn(false);
    return conn.sendMessage(m.chat, { text: '⏸ *الذكر اتوقف*' }, { quoted: m });
  }
  if (/^(شغل|تشغيل|ابدأ|ابدا|كمل)$/.test(arg)) {
    setOn(true);
    return conn.sendMessage(m.chat, { text: '▶️ *الذكر اشتغل* كل ٣٠ دقيقة' }, { quoted: m });
  }
  return conn.sendMessage(m.chat, { text: `الذكر دلوقتي: ${isOn() ? '*شغال* ▶️' : '*واقف* ⏸'}\nللتحكم: *ذكر شغل* / *ذكر وقف*` }, { quoted: m });
};

handler.usage = ['ذكر شغل', 'ذكر وقف'];
handler.category = 'owner';
handler.command = ['ذكر'];
handler.usePrefix = false;
export default handler;
