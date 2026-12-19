/* .اعمل_بوت — أمر عام: يبعت لينك موقع التنصيب اللي أي حد يقدر يربط رقمه منه.
   مبيلمسش البوتات ولا السيشنات: بيبعت نص بس. الأمر القديم .تنصيب سايب زي ما هو. */
import { isOff } from '../../lib/install_web.js';

const SITE = String(process.env.INSTALL_SITE_URL || 'https://erin-ams-production.up.railway.app/install').trim();

const TEXT = `🛠️ *اعمل بوت إيرن لرقمك*
١) افتح اللينك واكتب رقمك بالكود الدولي (مثال: ٢٠١٠…).
٢) هتاخد كود ربط من ٨ حروف — الكود صالح مرة واحدة.
٣) في واتساب: الأجهزة المرتبطة ← ربط جهاز ← «الربط برقم الهاتف» ← دخّل الكود.
> البوت بيقوم لوحده بأوامر إيرن، وبعدها بتاخد لينك لوحة خاصة برقمك.

${SITE}`;

const run = async (m) => {
  if (isOff()) {
    return m.reply('*⏸️ التنصيب مقفول دلوقتي*\n> جرّب تاني بعد شوية.');
  }
  try { console.log('[ERIN-INSTALL-LINK] sent'); } catch {}
  return m.reply(TEXT);
};

run.usage = ['اعمل_بوت'];
run.category = 'info'; /* بتظهر في قسم «معلومات البوت» جوه .اوامر */
run.help = '*.اعمل_بوت* — يبعت لينك تنصيب بوت لرقمك (كود ربط ٨ حروف)';
run.command = ['اعمل_بوت', 'تنصيب_بوت'];
export default run;
