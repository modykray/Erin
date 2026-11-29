/* تعريف منتج من صورة (Gemini) أو من اسم المنتج نصياً */
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const COOLDOWN = 15000;
const last = new Map();

const SYS = `أنت خبير في تعريف المنتجات. لو جالك منتج (صورة أو اسم)، اكتب بالعامية المصرية:
- اسم المنتج والماركة لو ظاهرة
- نوعه في سطر واحد
- أهم 3 لـ5 مواصفات أو استخدامات
- سعر تقريبي في مصر لو تعرفه، وقول إنه تقديري
لو الصورة مش واضحة أو مش منتج، قول كده بصراحة ومتخمنش.
ممنوع تخترع مواصفات مش باينة. خلي الرد أقل من 700 حرف، بدون هاشتاجات.`;

const call = async (parts) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no gemini key');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`;
  const send = () => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYS }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 500 },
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
  last.set(m.sender, now);

  const q = m.quoted || m;
  const mime = (q.msg || q).mimetype || '';
  const name = (text || '').trim();

  try {
    if (/^image\//i.test(mime)) {
      const media = await q.download();
      if (!media || media.length > 6 * 1024 * 1024) return m.reply('*❌ الصورة كبيرة أو مش مقروءة، جرب صورة أصغر*');
      await m.reply('*🔎 ثانية بشوف الصورة...*');
      const out = await call([
        { text: 'عرّف المنتج اللي في الصورة دي.' },
        { inline_data: { mime_type: mime.split(';')[0], data: media.toString('base64') } },
      ]);
      return m.reply(`*🛍️ المنتج*\n\n${out}\n\n_تعريف بالذكاء الاصطناعي، راجع المواصفات قبل ما تشتري._`);
    }
    if (name) {
      const out = await call([{ text: `عرّف المنتج ده: ${name.slice(0, 200)}` }]);
      return m.reply(`*🛍️ ${name.slice(0, 80)}*\n\n${out}\n\n_تعريف بالذكاء الاصطناعي، راجع المواصفات قبل ما تشتري._`);
    }
    return m.reply('*🛍️ ابعت صورة المنتج ومعاها الأمر، أو رد على صورة واكتب .منتج*\nأو اكتب اسم المنتج: .منتج ايفون 15');
  } catch (e) {
    console.error('[ERIN-ERR] product', e?.message);
    if (String(e?.message).includes('no gemini key')) return m.reply('*⚙️ أمر المنتج مش متظبط لسه (مفتاح Gemini ناقص)*');
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(String(e?.message))) return m.reply('*⏳ الحد المجاني للذكاء الاصطناعي خلص دلوقتي، جرب بعد شوية*');
    return m.reply('*❌ معرفتش أعرّف المنتج، جرب صورة أوضح أو اكتب اسمه*');
  }
};
handler.usage = ['منتج'];
handler.category = 'tools';
handler.command = ['منتج', 'المنتج', 'شنو_المنتج'];
export default handler;
