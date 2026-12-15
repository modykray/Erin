/* .توافق_ابراج — توافق برج مع باقي الأبراج، ترفيه بس.
   من غير اسم: قائمة الأبراج (صفحتين). برقم أو باسم: نتيجة التوافق. */
import { byIndex, findSign, pageText, isPageCmd, parsePage, compatText } from '../../lib/zodiac.js';
import { cooldown } from '../../lib/funlib.js';

const handler = async (m, { text }) => {
  const arg = (text || '').trim();
  if (!arg) return m.reply(pageText('🔮 توافق الأبراج — اختار برجك', 1));
  if (isPageCmd(arg)) return m.reply(pageText('🔮 توافق الأبراج — اختار برجك', parsePage(arg)));
  if (!cooldown('zcompat', m.chat, 3000)) return;

  const flat = arg.normalize('NFKC').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').trim();
  const sign = /^\d{1,2}$/.test(flat) ? byIndex(flat) : findSign(flat);
  if (!sign) {
    return m.reply('*❓ مش عارف البرج ده*\n> اكتب *.توافق_ابراج* واختار رقم برجك من القائمة، أو *.توافق_ابراج الميزان*');
  }
  return m.reply(compatText(sign));
};

handler.usage = ['توافق_ابراج', 'توافق_ابراج الميزان'];
handler.category = 'games';
handler.command = ['توافق_ابراج'];
export default handler;
