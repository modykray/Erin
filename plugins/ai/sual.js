/* سوال: حل مسائل (كيمياء، فيزياء، رياضة...) خطوة بخطوة.
   الباك إند بقى نفس سلسلة lib/gemini.js: جيميني، ولو مشغول/خلص حدّه بيروح
   على pollinations وبعده zeroai — بدل ما كان يستنى جيميني مرتين ويعلّق. */
import { geminiText } from '../../lib/gemini.js';

const SYS = 'أنت مدرس علوم ورياضيات مصري شاطر. اكتب الحل بالعربي المصري المبسط وبالتفصيل خطوة بخطوة: المعطيات، المطلوب، القانون أو القاعدة، التعويض والحساب في كل خطوة، وبعدين الناتج النهائي بوحدته. لو السؤال مش واضح أو ناقص بيانات قول إيه الناقص. متحطش جداول معقدة. استخدم نجمة واحدة للعناوين الغامقة بس (*هكذا*) ومتستخدمش markdown تاني أو LaTeX، اكتب المعادلات نص عادي.';
const busy = new Map();
const MAX_Q = 1500;
const BUDGET_MS = 60000;   /* أقصى وقت معقول للرد قبل ما نقول للمستخدم إننا مش قادرين */

const clean = (t) => String(t || '').replace(/\*\*(.+?)\*\*/g, '*$1*').replace(/^#{1,6}\s*/gm, '').replace(/\\\(|\\\)|\\\[|\\\]/g, '').trim();
const chunks = (t, n = 3500) => {
  const out = []; let cur = '';
  for (const p of String(t).split('\n')) {
    if ((cur + '\n' + p).length > n && cur) { out.push(cur); cur = p; } else cur = cur ? cur + '\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
};

/* نفس الدالة اللي الأمر بيستخدمها — بتتنادى من المسار المؤقت في الاختبار */
export const askSual = async (q) => {
  const t0 = Date.now();
  /* مفتاح .سوال لوحده (SUAL_GEMINI_KEY) عشان مايزاحمش باقي الأوامر على حصة مفتاح البوت،
     ولو خلص حدّه السلسلة المشتركة بتكمل بمفتاح البوت وبرّه جوجل */
  const r = await geminiText({
    system: SYS, user: String(q || ''), maxTokens: 2000, temperature: 0.3, timeout: 40000,
    apiKey: process.env.SUAL_GEMINI_KEY, keyTag: 'sual',
  });
  const text = clean(r?.text);
  if (!text) throw new Error('empty answer');
  return { text, via: r?.model || '?', key: r?.key || '?', ms: Date.now() - t0 };
};

const handler = async (m, { conn, text }) => {
  const q = (text || '').trim();
  if (!q) return m.reply('*اكتب السؤال جنب الأمر، مثال:*\n.سوال احسب عدد مولات 5.6 لتر أكسجين في الظروف القياسية 🐦');
  if (q.length > MAX_Q) return m.reply('*السؤال طويل قوي، اختصره شوية*');
  const key = (m.sender || m.chat) + '';
  if (busy.has(key) && Date.now() - busy.get(key) < 60000) return m.reply('*استنى لما أخلص السؤال اللي قبله*');
  busy.set(key, Date.now());
  try { m.react('⏳'); } catch {}
  let ans = null;
  try {
    const r = await Promise.race([
      askSual(q),
      new Promise((_, rej) => setTimeout(() => rej(new Error('budget exceeded')), BUDGET_MS)),
    ]);
    ans = r;
  } catch (e) {
    console.log('[ERIN-SUAL]', `fail ${String(e?.message || e).slice(0, 120)}`);
  } finally { busy.delete(key); }
  if (!ans) {
    try { m.react('❌'); } catch {}
    return m.reply('❌ مش قادر أحل السؤال دلوقتي (الذكاء الاصطناعي مش متاح). جرّب تاني بعد دقيقة.');
  }
  console.log('[ERIN-SUAL]', `ok via=${ans.via} key=${ans.key} ms=${ans.ms} chars=${ans.text.length}`);
  for (const part of chunks(ans.text)) await conn.sendMessage(m.chat, { text: part }, { quoted: m });
  try { m.react('✅'); } catch {}
};
handler.usage = ['سوال'];
handler.category = 'ai';
handler.command = ['سوال', 'سؤال', 'حل'];
export default handler;
