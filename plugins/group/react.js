import { startRound, rankingText } from '../../system/tafaul.js';

const handler = async (m, { conn, args }) => {
  const a = (args || []).join(' ').trim();
  if (/ترتيب/.test(a)) return conn.sendMessage(m.chat, { text: rankingText(m.chat) }, { quoted: m });
  const r = await startRound(conn, m.chat, m);
  if (!r.ok) return conn.sendMessage(m.chat, { text: `⏳ في جولة شغالة دلوقتي — لحق رياكشن *${r.emoji}*` }, { quoted: m });
};

handler.usage = ['تفاعل'];
handler.category = 'games';
handler.command = ['تفاعل'];

export default handler;
