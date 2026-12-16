import { devs } from '../../lib/devlist.js';

/* القائمة بقت على الفوليوم: الأساس إيرين وأحمد، وأي حد يتضاف بـ .اضافه_مطور */
const DEV = () => devs()
  .map((d) => ({ name: d.name || 'مطور', num: d.pn || d.lid }))
  .filter((d) => d.num);

const vcard = (name, num) => [
  'BEGIN:VCARD',
  'VERSION:3.0',
  `FN:${name}`,
  `N:${name};;;;`,
  `TEL;type=CELL;type=VOICE;waid=${num}:+${num}`,
  'END:VCARD',
].join('\n');

const handler = async (m, { conn }) => {
  const dev = DEV();
  const contacts = dev.map((d) => ({ vcard: vcard(d.name, d.num) }));
  /* الأرقام مكتوبة كمان في رسالة، عشان اللي يسأل عن مطور يشوفهم كلهم على طول */
  const list = dev.map((d, i) => `${i + 1}. ${d.name} — +${d.num}`).join('\n');
  await m.reply(`*👑 مطورين البوت*\n${list}`);
  await conn.sendMessage(m.chat, {
    contacts: { displayName: 'مطورين البوت 👑', contacts },
    mentions: dev.map((d) => d.num + '@s.whatsapp.net'),
  }, { quoted: m });
};

handler.usage = ['مطور'];
handler.category = 'info';
handler.command = ['مطور', 'المطور', 'المطورين', 'dev'];
export default handler;
