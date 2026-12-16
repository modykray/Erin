import { devs } from '../../lib/devlist.js';

/* القائمة بقت على الفوليوم: الأساس إيرين وأحمد، وأي حد يتضاف بـ .اضافه_مطور */
/* كروت جهات اتصال بس، وأرقام حقيقية بس — مفيش LID بيتعرض */
const DEV = () => devs()
  .filter((d) => /^[1-9]\d{7,12}$/.test(String(d.pn || '')))
  .map((d) => ({ name: d.name || 'مطور', num: d.pn }));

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
  await conn.sendMessage(m.chat, {
    contacts: { displayName: 'مطورين البوت 👑', contacts },
    mentions: dev.map((d) => d.num + '@s.whatsapp.net'),
  }, { quoted: m });
};

handler.usage = ['مطور'];
handler.category = 'info';
handler.command = ['مطور', 'المطور', 'المطورين', 'dev'];
export default handler;
