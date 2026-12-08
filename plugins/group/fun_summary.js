/* لخص: تلخيص رسالة طويلة (المردود عليها) بالعامية المصرية باستخدام Gemini المجاني */
import { make, say } from '../../lib/funlib.js';
import { geminiText } from '../../lib/gemini.js';
const SYS = 'أنت مساعد مصري مختصر. لخص النص اللي هيوصلك في نقاط قصيرة بالعامية المصرية، من غير رأي أو زيادة. لو النص فيه أرقام أو مواعيد أو أسعار أو أسماء، لازم تظهر في التلخيص زي ما هي. الحد الأقصى 6 نقاط، وكل نقطة سطر واحد. متكتبش مقدمات ولا خاتمة.';
const clean = (t) => String(t || '').replace(/\*\*(.+?)\*\*/g, '*$1*').trim().slice(0, 1500);
export default make('summary', 12000, async (m, { conn }) => {
  const q = m.quoted;
  const t = String(q?.text || q?.body || '').trim();
  if (!t) return m.reply('*رد على الرسالة الطويلة اللي عايز تلخصها بـ لخص 🐦*');
  if (t.length < 120) return m.reply('*الرسالة دي قصيرة أصلاً، مفيش حاجة تتلخص 😄*');
  let out = '';
  try {
    const g = await geminiText({ system: SYS, user: t.slice(0, 6000), maxTokens: 500, temperature: 0.3, timeout: 30000, apiKey: process.env.SUMMARY_GEMINI_KEY, keyTag: 'summary' });
    out = clean(g?.text);
  } catch (e) {
    console.log('[ERIN-SUM] gemini failed:', e?.message);
    return m.reply('*⚠️ التلخيص مش شغال دلوقتي، جرب تاني بعد شوية*');
  }
  if (!out) return m.reply('*⚠️ مقدرتش ألخص، جرب تاني*');
  await say(conn, m, `📝 *ملخص الرسالة*\n\n${out}\n\n_تلخيص آلي، راجع التفاصيل في الرسالة الأصلية 🐦_`);
}, ['لخص']);
