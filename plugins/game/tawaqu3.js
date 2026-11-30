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

const call = async (text) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no gemini key');
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: SYS }] },
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: { temperature: 0.9, maxOutputTokens: 500 },
  });
  const attempt = async (model) => {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(18000),
    });
    const d = await r.json().catch(() => null);
    return { r, d, model };
  };
  let res = null;
  for (const model of [MODEL, MODEL, FALLBACK]) {
    try { res = await attempt(model); } catch (e) { console.log('[ERIN-GEM]', model, 'failed', e?.name, e?.message); res = null; continue; }
    if (res.r.ok) break;
    const msg = JSON.stringify(res.d || {});
    console.log('[ERIN-GEM]', model, 'status', res.r.status, msg.slice(0, 160));
    if (!/high demand|overload|try again|503|429|UNAVAILABLE/i.test(msg)) break;
    await new Promise((ok) => setTimeout(ok, 700));
  }
  if (!res) throw new Error('gemini timeout');
  if (!res.r.ok) throw new Error(res.d?.error?.message || 'gemini ' + res.r.status);
  const out = (res.d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!out) throw new Error('empty answer');
  return out;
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
