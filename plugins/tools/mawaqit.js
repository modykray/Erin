import { todayTimes, nextPrayer } from '../../system/adhan.js';

const handler = async (m, { conn }) => {
  const t = todayTimes();
  if (!t || !t.length) return m.reply('❌ مواقيت النهاردة لسه متجابتش، جرب بعد لحظة');
  const lines = t.map((p) => `🕌 ${p.ar}: *${p.hhmm}*`);
  const n = nextPrayer();
  const nxt = n ? `\n\n⏭️ الصلاة الجاية: *${n.ar}* — ${n.hhmm}` : '';
  await conn.sendMessage(m.chat, { text: `*مواقيت الصلاة — الإسكندرية*\n\n${lines.join('\n')}${nxt}\n\n> الطريقة: رابطة العالم الإسلامي` }, { quoted: m });
};

handler.usage = ['مواقيت'];
handler.category = 'tools';
handler.command = ['مواقيت', 'الاذان', 'مواقيت_الصلاه'];

export default handler;
