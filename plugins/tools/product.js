/* تعريف منتج من صورة (Gemini) أو من اسم المنتج نصياً */
import { geminiText } from '../../lib/gemini.js';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
const COOLDOWN = 15000;
const last = new Map();

const SYS = `أنت خبير في تعريف المنتجات. لو جالك منتج (صورة أو اسم)، اكتب بالعامية المصرية:
- اسم المنتج والماركة لو ظاهرة
- نوعه في سطر واحد
- أهم 3 لـ5 مواصفات أو استخدامات
- سعر تقريبي في مصر لو تعرفه، وقول إنه تقديري
لو الصورة مش واضحة أو مش منتج، قول كده بصراحة ومتخمنش.
ممنوع تخترع مواصفات مش باينة. خلي الرد أقل من 700 حرف، بدون هاشتاجات.`;

/* بيمشي على سلسلة lib/gemini.js: كل المفاتيح المجانية الموجودة، وبعدين الأرخص،
   وبعدين مزودين نصّيين مجانيين (لو الطلب مش صورة). الصورة تحتاج جيميني، فمابنبعتهاش لمزود نصي. */
const call = async (text, image) => {
  const r = await geminiText({
    system: SYS, user: text, maxTokens: 500, temperature: 0.2, timeout: 45000,
    image, models: [MODEL, 'gemini-flash-lite-latest'], geminiOnly: !!image,
  });
  return r.text;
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
      const out = await call('عرّف المنتج اللي في الصورة دي.', { mime: mime.split(';')[0], data: media.toString('base64') });
      return m.reply(`*🛍️ المنتج*\n\n${out}\n\n_تعريف بالذكاء الاصطناعي، راجع المواصفات قبل ما تشتري._`);
    }
    if (name) {
      const out = await call(`عرّف المنتج ده: ${name.slice(0, 200)}`);
      return m.reply(`*🛍️ ${name.slice(0, 80)}*\n\n${out}\n\n_تعريف بالذكاء الاصطناعي، راجع المواصفات قبل ما تشتري._`);
    }
    return m.reply('*🛍️ ابعت صورة المنتج ومعاها الأمر، أو رد على صورة واكتب .منتج*\nأو اكتب اسم المنتج: .منتج ايفون 15');
  } catch (e) {
    console.error('[ERIN-ERR] product', e?.message);
    if (String(e?.message).includes('no gemini key') || String(e?.message).includes('gemini-only')) return m.reply('*⏳ خدمة الذكاء الاصطناعي مزنوقة دلوقتي، جرب بعد شوية*');
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(String(e?.message))) return m.reply('*⏳ الحد المجاني للذكاء الاصطناعي خلص دلوقتي، جرب بعد شوية*');
    return m.reply('*❌ معرفتش أعرّف المنتج، جرب صورة أوضح أو اكتب اسمه*');
  }
};
handler.usage = ['منتج'];
handler.category = 'tools';
handler.command = ['منتج', 'المنتج', 'شنو_المنتج'];
export default handler;
