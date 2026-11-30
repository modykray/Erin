const DEV = [
  { name: 'إيرن', num: '201044013292' },
  { name: 'أحمد', num: '201148093280' },
];

const handler = async (m, { conn }) => {
  const text = '👑 *مطورين البوت*\n\n' + DEV.map((d) => `• ${d.name}: https://wa.me/${d.num}`).join('\n');
  await conn.sendMessage(m.chat, { text, mentions: DEV.map((d) => d.num + '@s.whatsapp.net') }, { quoted: m });
};

handler.usage = ['مطور'];
handler.category = 'info';
handler.command = ['مطور', 'المطور', 'المطورين', 'dev'];
export default handler;
