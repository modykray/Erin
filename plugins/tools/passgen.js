/* .باسورد — مش بيولّد أي كلمة سر هنا.
   البوت بيبعت لينك لصفحة توليد شغالة جوّه متصفح المستخدم بس، ومفيش أي قيمة
   بتوصل للسيرفر ولا بتتسجل ولا بتتحفظ. */
import { publicBase } from '../../lib/web.js';

const handler = async (m) => {
  const link = `${publicBase()}/passgen`;
  const text = `🔐 *كلمة سر قوية*\n\nالتوليد بيحصل جوّه متصفحك انت، مش على السيرفر — البوت مش بيشوف ولا بيسجّل أي كلمة سر.\n\n${link}\n\n> افتح اللينك، اختار الطول والأنواع، وانسخ من هناك.`;
  return m.reply(text);
};

handler.usage = ['باسورد'];
handler.category = 'other';
handler.command = ['باسورد', 'password'];

export default handler;
