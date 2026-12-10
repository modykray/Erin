import { geminiText } from '../../lib/gemini.js';
/* توقع ماتش للهزار: Gemini يدّي توقع كوميدي، من غير نقاط ومن غير ادعاء بنتيجة حقيقية */
const COOLDOWN = 12000;
const last = new Map();

const SYS = `أنت محلل كورة مصري دمه خفيف. بتاخد اسمين فرقين وبتدي توقع ماتش للهزار بالعامية المصرية.
اكتب:
- مين هيكسب أو تعادل
- سكور متوقع
- سبب مضحك للتوقع في سطر
- لاعب يستاهل تتابعه (لو تعرفه) أو "حد يشد عينك"
قواعد صارمة: ده توقع ترفيهي، مش نتيجة حقيقية، ومبني على رأي مش على بيانات لايف أو نتايج. متقولش إنك شفت مباريات حديثة أو نتايج، ومتدّعيش معلومة حقيقية عن الفريقين. متتكلمش في الدين أو السياسة أو تشتم حد. الرد أقل من 600 حرف، بدون هاشتاجات.`;

const MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
const FALLBACK = 'gemini-flash-lite-latest';

/* بيمشي على سلسلة lib/gemini.js: مفتاح الأمر ثم مفتاح البوت ثم باقي المفاتيح المجانية،
   وبعدين الأرخص، وبعدين مزودين مجانيين تانيين. يعني حصة مفتاح خلصت مش بتسكّت الأمر. */
const call = async (text) => {
  const r = await geminiText({ system: SYS, user: text, maxTokens: 500, temperature: 0.9, timeout: 18000, models: [MODEL, FALLBACK] });
  return r.text;
};

const handler = async (m, { text }) => {
  const now = Date.now();
  if (now - (last.get(m.sender) || 0) < COOLDOWN) return;
  const arg = (text || '').trim();
  if (!arg) return m.reply('*🔮 اكتب الفريقين*\nمثال: .توقع ليفربول تشيلسي');
  last.set(m.sender, now);
  const hint = setTimeout(() => { Promise.resolve(m.reply('⏳ ثانية بجيب التوقع...')).catch(() => {}); }, 3500);
  try {
    const out = await call(`توقع ماتش بين: ${arg.slice(0, 120)}`);
    return m.reply(`*🔮 توقع: ${arg.slice(0, 60)}*\n\n${out}\n\n_توقع هزار بالذكاء الاصطناعي، مش نتيجة حقيقية ومش مبني على بيانات لايف._`);
  } catch (e) {
    console.error('[ERIN-ERR] tawaqu3', e?.message);
    if (String(e?.message).includes('no gemini key')) return m.reply('*⚙️ أمر التوقع مش متظبط لسه (مفتاح Gemini ناقص)*');
    if (/quota|429|RESOURCE_EXHAUSTED|high demand/i.test(String(e?.message))) return m.reply('*⏳ خدمة التوقع مزنوقة دلوقتي، جرب بعد شوية*');
    return m.reply('*❌ معرفتش أطلّع توقع دلوقتي، جرب تاني*');
  } finally { clearTimeout(hint); }
};
handler.usage = ['توقع'];
handler.category = 'games';
handler.command = ['توقع', 'التوقع'];
export default handler;
