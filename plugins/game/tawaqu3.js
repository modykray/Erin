/* توقع ماتش للهزار: Gemini يدّي توقع كوميدي، من غير نقاط ومن غير ادعاء بنتيجة حقيقية */
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const COOLDOWN = 12000;
const last = new Map();

const SYS = `أنت محلل كورة مصري دمه خفيف. بتاخد اسمين فرقين وبتدي توقع ماتش للهزار بالعامية المصرية.
اكتب:
- مين هيكسب أو تعادل
- سكور متوقع
- سبب مضحك للتوقع في سطر
- لاعب يستاهل تتابعه (لو تعرفه) أو "حد يشد عينك"
قواعد صارمة: ده توقع ترفيهي، مش نتيجة حقيقية، ومبني على رأي مش على بيانات لايف أو نتايج. متقولش إنك شفت مباريات حديثة أو نتايج، ومتدّعيش معلومة حقيقية عن الفريقين. متتكلمش في الدين أو السياسة أو تشتم حد. الرد أقل من 600 حرف، بدون هاشتاجات.`;

const call = async (text) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no gemini key');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`;
  const send = () => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYS }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { temperature: 0.9, maxOutputTokens: 500 },
    }),
    signal: AbortSignal.timeout(45000),
  });
  let r = await send();
  let d = await r.json();
  if (!r.ok && /high demand|overload|try again|503|429/i.test(JSON.stringify(d))) {
    await new Promise((res) => setTimeout(res, 1500));
    r = await send();
    d = await r.json();
  }
  if (!r.ok) throw new Error(d?.error?.message || 'gemini ' + r.status);
  const out = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!out) throw new Error('empty answer');
  return out;
};

const handler = async (m, { text }) => {
  const now = Date.now();
  if (now - (last.get(m.sender) || 0) < COOLDOWN) return;
  const arg = (text || '').trim();
  if (!arg) return m.reply('*🔮 اكتب الفريقين*\nمثال: .توقع ليفربول تشيلسي');
  last.set(m.sender, now);
  try {
    const out = await call(`توقع ماتش بين: ${arg.slice(0, 120)}`);
    return m.reply(`*🔮 توقع: ${arg.slice(0, 60)}*\n\n${out}\n\n_توقع هزار بالذكاء الاصطناعي، مش نتيجة حقيقية ومش مبني على بيانات لايف._`);
  } catch (e) {
    console.error('[ERIN-ERR] tawaqu3', e?.message);
    if (String(e?.message).includes('no gemini key')) return m.reply('*⚙️ أمر التوقع مش متظبط لسه (مفتاح Gemini ناقص)*');
    if (/quota|429|RESOURCE_EXHAUSTED|high demand/i.test(String(e?.message))) return m.reply('*⏳ خدمة التوقع مزنوقة دلوقتي، جرب بعد شوية*');
    return m.reply('*❌ معرفتش أطلّع توقع دلوقتي، جرب تاني*');
  }
};
handler.usage = ['توقع'];
handler.category = 'games';
handler.command = ['توقع', 'التوقع'];
export default handler;
