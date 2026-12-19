/* أوامر توليد الصور من نص — نفس المصدر المجاني (Pollinations) بنفس القواعد:
   فلتر كلمات صريح، safe=true، وسقف ٤٥ ثانية بين أي صورتين على مستوى البوت كله.

   ملاحظة صريحة: الأوامر دي توليد من نص (text→image). أوامر «حوّل الصورة دي لستايل»
   مش موجودة هنا لأن المصدر مش بيعمل img2img، و.ارسم فضل مقفول زي ما هو.
*/
import { generateImage, imgUnsafe, IMG_MAX_LEN, IMG_COOLDOWN_MS } from '../../lib/img_gen.js';

const STYLES = {
  default: '',
  anime: ', anime style, cel shaded, clean line art, vibrant colors',
  logo: ', minimal flat logo design, centered, clean background, no text',
  art: ', digital art, highly detailed, dramatic lighting',
  flux: ', photorealistic, sharp focus, natural lighting',
  paint: ', oil painting style, textured brush strokes',
};

const SPECS = [
  { key: 'takhayal', cmds: ['تخيل'], style: STYLES.default, hint: '*.تخيل* اكتب وصف الصورة، مثال: .تخيل قطة على سطح في القاهرة وقت الغروب' },
  { key: 'sura', cmds: ['صورة'], style: STYLES.flux, hint: '*.صورة* اكتب وصف الصورة' },
  { key: 'rasm_anime', cmds: ['رسم_انمي'], style: STYLES.anime, hint: '*.رسم_انمي* اكتب وصف الصورة بالأنمي' },
  { key: 'shaar', cmds: ['شعار'], style: STYLES.logo, hint: '*.شعار* اكتب اسم/فكرة الشعار، مثال: .شعار شعار مقهى اسمه نون' },
  { key: 'fan_zakiy', cmds: ['فن_ذكي'], style: STYLES.art, hint: '*.فن_ذكي* اكتب وصف اللوحة' },
  { key: 'takhayal2', cmds: ['تخيل2'], style: STYLES.paint, hint: '*.تخيل2* اكتب وصف اللوحة الزيتية' },
  { key: 'takhayal3', cmds: ['تخيل3'], style: STYLES.art, hint: '*.تخيل3* اكتب وصف الصورة' },
];

const last = new Map();
const COOLDOWN_USER_MS = 20 * 1000;

const makeHandler = (spec) => {
  const handler = async (m, { conn, text }) => {
    const chat = String(m.chat || '');
    const q = String(text || '').trim();
    if (!q) return m.reply(spec.hint);
    if (q.length < 3) return m.reply('*❌ الوصف قصير جداً*');
    if (q.length > IMG_MAX_LEN) return m.reply(`*❌ الوصف أطول من ${IMG_MAX_LEN} حرف*`);
    if (imgUnsafe(q)) {
      console.log('[ERIN-IMG] refused', JSON.stringify({ cmd: spec.key, len: q.length }));
      return m.reply('*🚫 الوصف ده مرفوض*\n> مش بولد صور بالشكل ده. جرّب وصف تاني.');
    }
    const now = Date.now();
    const prev = last.get(chat) || 0;
    if (now - prev < COOLDOWN_USER_MS) return m.reply(`⏳ استنى ${Math.ceil((COOLDOWN_USER_MS - (now - prev)) / 1000)} ثانية`);

    const prompt = q + spec.style;
    const r = await generateImage(prompt, { width: 768, height: 768 });
    if (!r.ok) {
      if (r.code === 'cooldown') return m.reply(`*⏳ المزوّد بيسمح بصورة كل ٤٥ ثانية*\n> استنى ${r.retryAfter} ثانية وجرب تاني`);
      if (r.code === 'busy') return m.reply('*⏳ فيه صورة بتتعمل دلوقتي، استنى ثانية*');
      if (r.code === '402' || r.code === '429') return m.reply(`*⏳ المزوّد المجاني مشغول دلوقتي*${r.retryAfter ? `\n> جرّب بعد ${r.retryAfter} ثانية` : ''}\n> ده حد المزوّد، مش عطل في البوت.`);
      console.log('[ERIN-IMG] fail', spec.key, String(r.code));
      return m.reply('*⚠️ مش قادر أولّد الصورة دلوقتي. جرّب تاني بعد شوية.*');
    }
    last.set(chat, Date.now());
    console.log('[ERIN-IMG] ok', JSON.stringify({ cmd: spec.key, kb: Math.round(r.buffer.length / 1024) }));
    try {
      await conn.sendMessage(chat, { image: r.buffer, caption: `🎨 *${q.slice(0, 80)}*` }, { quoted: m });
      try { m.react('✅'); } catch {}
    } catch (e) {
      console.log('[ERIN-IMG] send fail', String(e?.message || e).slice(0, 80));
      return m.reply('*⚠️ الصورة اتولدت بس مش قادر أبعتهلها. جرّب تاني.*');
    }
  };
  handler.usage = [spec.cmds[0]];
  handler.category = 'ai';
  handler.command = spec.cmds;
  handler.help = `*.${spec.cmds[0]} <وصف>* — صورة من وصف نصي (${Math.round(IMG_COOLDOWN_MS / 1000)} ثانية بين كل صورة)`;
  return handler;
};

export default SPECS.map(makeHandler);
