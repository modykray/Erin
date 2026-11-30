const DEV = [
  { name: 'إيرن', num: '201044013292' },
  { name: 'أحمد', num: '201148093280' },
];

const vcard = (name, num) => [
  'BEGIN:VCARD',
  'VERSION:3.0',
  `FN:${name}`,
  `N:${name};;;;`,
  `TEL;type=CELL;type=VOICE;waid=${num}:+${num}`,
  'END:VCARD',
].join('\n');

const handler = async (m, { conn }) => {
  const contacts = DEV.map((d) => ({ vcard: vcard(d.name, d.num) }));
  await conn.sendMessage(m.chat, {
    contacts: { displayName: 'مطورين البوت 👑', contacts },
    mentions: DEV.map((d) => d.num + '@s.whatsapp.net'),
  }, { quoted: m });
};

handler.usage = ['مطور'];
handler.category = 'info';
handler.command = ['مطور', 'المطور', 'المطورين', 'dev'];
export default handler;
