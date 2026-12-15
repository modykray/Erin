/* .جروك — مساعد نصي على Groq (مزوّد رسمي، خطة مجانية). الاسم اللي إيرين اختاره للمزوّد ده.
   مفيش تنفيذ أوامر، ومفيش تخزين رسايل. لو المفتاح مش موجود الأمر بيقول كده بصراحة. */
import { groqChat, groqReady } from '../../lib/groq.js';

const MAX_Q = 800;
const COOLDOWN_MS = 10 * 1000;
const SYS = 'أنت مساعد بوت واتساب مصري. ردودك قصيرة ومباشرة بالعربي المصري، من غير مقدمات ولا حشو، وبحد أقصى ٦ أسطر إلا لو المستخدم طلب تفصيل. متستخدمش جداول ولا أكواد. لو مش عارف قول مش عارف.';

const cool = new Map();

const handler = async (m, { args }) => {
  const q = String((args || []).join(' ')).trim();
  if (!q) return m.reply('*🧠 جروك (Groq)*\n> اكتب سؤالك بعد الأمر: *.جروك اشرح لي كده*');
  if (q.length > MAX_Q) return m.reply(`*❌ السؤال طويل، خليه أقل من ${MAX_Q} حرف*`);
  if (!groqReady()) return m.reply('*⛔ .جروك مش مفعّل* — مفيش مفتاح Groq متسجل على البوت.');
  const who = m.sender || 'anon';
  const wait = Math.ceil((COOLDOWN_MS - (Date.now() - (cool.get(who) || 0))) / 1000);
  if (wait > 0) return m.reply(`*⏳ استنى ${wait} ثانية*`);
  cool.set(who, Date.now());
  try {
    const r = await groqChat({ system: SYS, user: q, maxTokens: 400, temperature: 0.5, timeout: 25000 });
    if (!r.text) throw new Error('empty');
    console.log('[ERIN-GROQ-CMD] ok model=' + r.model + ' chars=' + r.text.length);
    return m.reply(r.text);
  } catch (e) {
    console.log('[ERIN-GROQ-CMD] fail status=' + (e?.status || '?') + ' msg=' + String(e?.message || e).slice(0, 60));
    return m.reply('*❌ جروك مش قادر يرد دلوقتي، جرب بعد شوية*');
  }
};

handler.usage = ['جروك اشرح لي كده'];
handler.category = 'ai';
handler.command = ['جروك', 'groq'];
handler.hidden = true; /* يظهر بس بعد ما المفتاح يتسجل والاختبار ينجح */

export default handler;
