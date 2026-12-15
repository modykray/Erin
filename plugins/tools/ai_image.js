/* .ai <وصف> — توليد صورة، و.رصاص / .كرتون — تحويل الصورة المردود عليها.
   المزوّد: AI Horde بمفتاح مجهول — مجاني بدون أي حساب أو دفع، وبيشتغل من السيرفر.
   مفيش أي مفتاح من حساب المستخدم ومفيش أي كوكيز. */
import { generate, restyle, isUnsafePrompt, isBusy, PROMPTS } from '../../lib/horde.js';
import { quotedImage } from '../../lib/media_tools.js';
import { cooldown } from '../../lib/funlib.js';

const MAX = 300;
const LIMITS = '\n\n> مزوّد مجاني بمجهود متطوعين: ممكن يستغرق من ثواني لدقيقة، ومقاس الصورة 512.';

const fail = (m, e) => {
  const code = e?.code || '';
  if (code === 'NOIMG') return m.reply('*رد على صورة واكتب الأمر*\n> مثال: رد على صورة واكتب *.كرتون*');
  if (code === 'UNSAFE') return m.reply('*🚫 الوصف ده مرفوض*\n> مش بولد صور بالشكل ده. جرّب وصف تاني.');
  if (code === 'BUSY') return m.reply('*⏳ فيه صورة بتتعمل دلوقتي*\n> استنى ثانية وجرب تاني.');
  if (code === 'TIMEOUT') return m.reply('*⏳ المزوّد اتأخر*' + LIMITS);
  if (code === 'CENSORED') return m.reply('*🚫 المزوّد رفض يطلّع الصورة دي*');
  return m.reply('*❌ التوليد فشل دلوقتي. جرّب تاني بعد شوية.*');
};

const build = (tag, label, run) => {
  const handler = async (m, { conn, text }) => {
    const desc = String(text || '').trim();
    if (tag === 'ai') {
      if (!desc) return m.reply('*🎨 .ai*\n> اكتب وصف الصورة: *.ai قطة رائد فضاء على القمر*');
      if (desc.length < 3) return m.reply('*❌ الوصف قصير جداً*');
      if (desc.length > MAX) return m.reply(`*❌ الوصف أطول من ${MAX} حرف*`);
    }
    if (!cooldown('ai_' + tag, m.chat, 8000)) return;
    if (isUnsafePrompt(desc)) return fail(m, { code: 'UNSAFE' });
    if (isBusy()) return fail(m, { code: 'BUSY' });
    /* المزوّد المجاني ممكن ياخد من ثواني لدقيقة — بنقول للمستخدم بدل ما يفضل ساكت */
    try { await m.reply('*⏳ الصورة بتتعمل…*\n> المزوّد المجاني ممكن ياخد من ١٠ ثواني لدقيقة.'); } catch {}
    try {
      const out = await run(m, desc);
      await conn.sendMessage(m.chat, { image: out.buf, caption: `${label}\n\n_صورة متولّدة بالذكاء الاصطناعي — مجاني، مش من حسابك._` }, { quoted: m });
      console.log(`[ERIN-AI:${tag}] ok`, JSON.stringify({ bytes: out.buf.length, kudos: out.kudos }));
    } catch (e) {
      console.log(`[ERIN-AI:${tag}] fail`, String(e?.code || e?.message || '').slice(0, 60));
      await fail(m, e);
    }
  };
  handler.category = 'media';
  return handler;
};

const ai = build('ai', '🎨 *صورة بالذكاء الاصطناعي*', (m, desc) => generate(PROMPTS.ai(desc)));

const pencil = build('pencil', '✏️ *رصاص* (تحويل بالذكاء الاصطناعي)', async (m) => {
  const buf = await quotedImage(m);
  if (!buf) { const e = new Error('no-image'); e.code = 'NOIMG'; throw e; }
  return restyle(PROMPTS.pencil, buf, { denoise: 0.4 });
});

const cartoon = build('cartoon', '🖍️ *كرتون* (تحويل بالذكاء الاصطناعي)', async (m) => {
  const buf = await quotedImage(m);
  if (!buf) { const e = new Error('no-image'); e.code = 'NOIMG'; throw e; }
  return restyle(PROMPTS.cartoon, buf, { denoise: 0.45 });
});

ai.command = ['ai'];
ai.usage = ['ai', 'ai قطة رائد فضاء'];
pencil.command = ['رصاص'];
pencil.usage = ['رصاص'];
cartoon.command = ['كرتون'];
cartoon.usage = ['كرتون'];

/* .رصاص و.كرتون مش منشورين: محرك AI Horde بيراعي الصورة المصدر أحيانًا ويرجع صورة تانية
   خالص أحيانًا تانية (اتأكدنا من السيرفر الحي)، وده مش مقبول على صورة حد في جروب عام.
   الكود موجود ومستني محرك بيحترم الصورة المصدر بثبات. */
export default [ai];
