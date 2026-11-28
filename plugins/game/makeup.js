import { publicBase } from '../../lib/web.js';
const handler = async (m, { command } = {}) => {
  const b = publicBase();
  if (!b) return m.reply('الموقع لسه مش جاهز، جرب كمان شوية 🐦');
  if (command === 'تلبيس') return m.reply(`👗 لعبة تلبيس بنات\n\nhttps://poki.com/ar/g/dress-designer#fullscreen 🐦`);
  return m.reply(`💄 *Glam Girl* لعبة ميكب وتلبيس\n\n${b}/makeup\n\nافتح الرابط من الموبايل والعب 🐦`);
};
handler.command = ['ميكب', 'makeup', 'تلبيس'];
handler.usage = ['ميكب'];
handler.category = 'games';
export default handler;
