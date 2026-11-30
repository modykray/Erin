import { todayTimes, nextPrayer } from '../../system/adhan.js';

const handler = async (m, { conn }) => {
  const t = todayTimes();
  if (!t || !t.length) return m.reply('❌ مواقيت النهاردة لسه متجابتش، جرب بعد لحظة');
  const head = '🕌 *' + t.map((c) => c.ar).join(' / ') + '*';
  const table = t[0].times.map((p, i) => {
    const cells = t.map((c) => `${c.times[i].hhmm}`).join(' | ');
    return `${p.ar}: ${cells}`;
  });
  const n = nextPrayer();
  const nxt = n ? `\n\n⏭️ الصلاة الجاية: *${n.ar}* — ${n.hhmm} (الإسكندرية)` : '';
  await conn.sendMessage(m.chat, { text: `${head}\n\n${table.join('\n')}${nxt}\n\n> الطريقة: رابطة العالم الإسلامي — الترتيب: ${t.map((c) => c.ar).join(' / ')}` }, { quoted: m });
};

handler.usage = ['مواقيت'];
handler.category = 'tools';
handler.command = ['مواقيت', 'الاذان', 'مواقيت_الصلاه'];

export default handler;
