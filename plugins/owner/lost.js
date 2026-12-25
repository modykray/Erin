/* لوست: صاحب البوت بس — البوت يسكت عن الكل ما عدا إيرن، ونفس الأمر بيقفلها */
import { toggleLost } from '../../lib/lost.js';
const owner = (m) => !!(m.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));
const handler = async (m, { conn }) => {
  if (!owner(m)) return m.reply('*الأمر ده لصاحب البوت بس 🐦*');
  const now = toggleLost(conn);
  if (now) return m.reply('🔒 *وضع لوست اتشغل*\n\nمش هرد على حد غير صاحب البوت — لا أوامر ولا ردود تلقائية. اكتب *.لوست* تاني عشان ترجع.');
  return m.reply('🔓 *وضع لوست اتقفل*\n\nرجعت أرد على الكل عادي.');
};
handler.command = ['لوست', 'lost'];
handler.usage = ['لوست'];
handler.category = 'owner';
export default handler;
