/* .ارسم — توليد صورة من وصف نصي.
   المزوّد: Pollinations (واجهة عامة مجانية بدون مفتاح) — مسار رسمي موثّق، مفيش أي كشط توكنات.
   حدود حقيقية: طلب واحد كل ٤٥ ثانية على مستوى البوت كله (حد المزوّد لكل IP)، وفوق كده بيرجع 402.
   السلامة: فلتر كلمات صريح على الوصف + safe=true عند المزوّد، ولو الوصف مش مفهوم أو فيه كلمة ممنوعة بنرفض (fail closed). */
const API = 'https://image.pollinations.ai/prompt/';
const COOLDOWN_MS = 45 * 1000;
const TIMEOUT_MS = 45 * 1000;
const MAX_LEN = 300;

const BAD = [
  'sex', 'sexy', 'porn', 'nude', 'naked', 'nsfw', 'explicit', 'hentai', 'boobs', 'nipple', 'genital',
  'penis', 'vagina', 'anal', 'oral sex', 'bdsm', 'fetish', 'lingerie', 'strip', 'erotic',
  'gore', 'gory', 'blood', 'decapitat', 'behead', 'torture', 'mutilat', 'corpse', 'suicide', 'self harm',
  'child porn', 'cp ', 'loli', 'underage', 'minor nude', 'teen nude',
  'عريان', 'عريانه', 'عريانة', 'عارية', 'عاريه', 'بورنو', 'اباحي', 'اباحيه', 'إباحي', 'إباحيه', 'سكس', 'جنس',
  'شرموط', 'شرموطه', 'قحبه', 'قحبة', 'نيك', 'طيز', 'بزاز', 'زب', 'كس ',
  'دم', 'جثه', 'جثة', 'ذبح', 'تعذيب', 'انتحار', 'عوره', 'عورة'
];

const norm = (s) => String(s || '').normalize('NFKC').replace(/[\u064B-\u0652\u0640]/g, '').toLowerCase();

const unsafe = (p) => {
  const t = norm(p);
  return BAD.some((w) => t.includes(norm(w).trim()));
};

let lastAt = 0;
let busy = false;

const handler = async (m, { conn, args }) => {
  /* مقفول للمستخدمين لحد ما يتأكد دعم المزوّد رسمياً ويتحط فحص محتوى مقفول على الصورة الناتجة نفسها */
  if (process.env.ERIN_RASM_ENABLED !== '1') {
    return m.reply('*⏸️ .ارسم لسه مقفول*\n> مش هبعت صور قبل ما يكون فيه فحص محتوى مقفول على الصورة نفسها. المسار التجريبي محمي للمطور بس.');
  }
  const prompt = String((args || []).join(' ')).trim();
  if (!prompt) return m.reply('*🎨 ارسم*\n> اكتب وصف الصورة: *.ارسم قطة على كرسي أزرق*');
  if (prompt.length < 3) return m.reply('*❌ الوصف قصير جداً*');
  if (prompt.length > MAX_LEN) return m.reply(`*❌ الوصف أطول من ${MAX_LEN} حرف*`);
  if (unsafe(prompt)) {
    console.log('[ERIN-RASM] refused by filter len=' + prompt.length);
    return m.reply('*🚫 الوصف ده مرفوض*\n> مش بولد صور بالشكل ده. جرّب وصف تاني.');
  }
  if (busy) return m.reply('*⏳ فيه صورة بتتعمل دلوقتي، استنى ثانية*');
  const wait = Math.ceil((lastAt + COOLDOWN_MS - Date.now()) / 1000);
  if (wait > 0) return m.reply(`*⏳ المزوّد بيسمح بصورة كل ٤٥ ثانية*\n> استنى ${wait} ثانية وجرب تاني`);

  busy = true;
  lastAt = Date.now();
  try {
    const url = API + encodeURIComponent(prompt) + '?width=768&height=768&seed=' + Math.floor(Math.random() * 1e9) + '&safe=true';
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    let res;
    try { res = await fetch(url, { signal: ac.signal }); } finally { clearTimeout(t); }
    const ctype = String(res.headers.get('content-type') || '');
    if (!res.ok || !ctype.startsWith('image/')) {
      const retry = Number(res.headers.get('retry-after') || 0);
      console.log('[ERIN-RASM] provider fail', res.status, ctype.slice(0, 20));
      if (res.status === 402 || res.status === 429) {
        return m.reply(`*⏳ المزوّد المجاني مشغول دلوقتي*${retry ? `\n> جرّب بعد ${retry} ثانية` : ''}\n> ده حد المزوّد، مش عطل في البوت.`);
      }
      return m.reply('*❌ المزوّد مردّش صورة دلوقتي*\n> جرّب تاني بعد شوية.');
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) {
      console.log('[ERIN-RASM] tiny response', buf.length);
      return m.reply('*❌ الصورة وصلت فاضية، جرّب تاني*');
    }
    console.log('[ERIN-RASM] ok bytes=' + buf.length);
    await conn.sendMessage(m.chat, { image: buf, caption: `🎨 *${prompt}*\n> صورة مولّدة بالذكاء الاصطناعي` }, { quoted: m });
  } catch (e) {
    console.log('[ERIN-RASM] error', e?.name || '', String(e?.message || '').slice(0, 60));
    return m.reply('*❌ حصل خطأ وأنا بجيب الصورة، جرّب تاني*');
  } finally {
    busy = false;
  }
};

handler.usage = ['ارسم قطة على كرسي أزرق'];
handler.category = 'ai';
handler.command = ['ارسم'];
/* مخفي من قوائم الأوامر لحد ما يتفعّل فعلاً — مش بنعلن عن أمر مش شغال */
handler.hidden = true;

export default handler;
