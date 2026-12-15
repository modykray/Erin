/* .تفسير <الحلم> — قراءة محتملة محلية بالكامل.
   مفيش أي نداء شبكة، ومفيش تسجيل لنص الحلم، ومفيش استرجاع لرسايل تانية. */
import { interpret } from '../../lib/dreams.js';
import { cooldown } from '../../lib/funlib.js';

const MAX = 600;

const handler = async (m, { text }) => {
  const dream = String(text || '').trim();
  if (!dream) {
    return m.reply('*🌙 اكتب الحلم بعد الأمر*\n> مثال: *.تفسير حلمت إني بطير فوق البحر*\n\n_قراءة احتمالية للهزار والتأمل، مش تنبؤ ولا تشخيص._');
  }
  if (dream.length > MAX) {
    return m.reply(`*❌ الحلم طويل أوي*\n> اختصره في ${MAX} حرف أو أقل.`);
  }
  if (!cooldown('dream', m.chat, 5000)) return;
  /* مفيش طباعة لنص الحلم في أي لوج — الحجم بس */
  console.log('[ERIN-DREAM] interpreted', JSON.stringify({ chars: dream.length }));
  return m.reply(interpret(dream));
};

handler.usage = ['تفسير', 'تفسير حلمت إني بطير'];
handler.category = 'games';
handler.command = ['تفسير'];
export default handler;
