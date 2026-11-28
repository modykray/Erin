import { publicBase } from '../../lib/web.js';
const handler = async (m) => {
  const b = publicBase();
  if (!b) return m.reply('الموقع لسه مش جاهز، جرب كمان شوية 🐦');
  return m.reply(`💄 *Glam Girl* لعبة ميكب وتلبيس\n\n${b}/makeup\n\nافتح الرابط من الموبايل والعب 🐦`);
};
handler.command = ['ميكب', 'makeup'];
handler.usage = ['ميكب'];
handler.category = 'games';
export default handler;
