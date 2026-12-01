import { randomHadith, formatHadith, recentFor, remember, refillPool } from '../../lib/hadith.js';

refillPool().catch(() => {}); // نجهّز المخزن وقت التحميل
const last = new Map();
const handler = async (m, { conn }) => {
  const now = Date.now();
  if (now - (last.get(m.chat) || 0) < 4000) return; // حماية من التكرار السريع
  last.set(m.chat, now);
  const h = await randomHadith(new Set(recentFor(m.chat)));
  if (!h) return m.reply('❌ مقدرتش أجيب حديث دلوقتي، جرب كمان شوية');
  remember(m.chat, h.id);
  await conn.sendMessage(m.chat, { text: formatHadith(h) }, { quoted: m });
};

handler.usage = ['حديث'];
handler.category = 'tools';
handler.command = ['حديث'];
handler.usePrefix = false;

export default handler;
