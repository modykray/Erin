import fs from 'node:fs';
import { geminiText } from '../../lib/gemini.js';
/* برج: برج اليوم — من مصدر مجاني (ohmanda) وبعدها يتكتب بالمصري، ولو المصدر وقع Gemini بيكتبه.
   كله هزار وترفيه، ومكتوب في الرد إنه مش حقيقي */
const COOLDOWN = 12000;
const last = new Map();
const cache = new Map(); /* sign|day -> { t, text } */

const SIGNS = [
  ['الحمل', 'الحمل', ['حمل', 'الجمل', 'aries']],
  ['الثور', 'الثور', ['ثور', 'تور', 'taurus']],
  ['الجوزاء', 'الجوزاء', ['جوزاء', 'الجوزا', 'gemini']],
  ['السرطان', 'السرطان', ['سرطان', 'السرطان', 'cancer']],
  ['الأسد', 'الأسد', ['اسد', 'الاسد', 'leo']],
  ['العذراء', 'العذراء', ['عذراء', 'العزراء', 'virgo']],
  ['الميزان', 'الميزان', ['ميزان', 'libra']],
  ['العقرب', 'العقرب', ['عقرب', 'scorpio']],
  ['القوس', 'القوس', ['قوس', 'sagittarius']],
  ['الجدي', 'الجدي', ['جدي', 'الجدي', 'capricorn']],
  ['الدلو', 'الدلو', ['دلو', 'aquarius']],
  ['الحوت', 'الحوت', ['حوت', 'pisces']],
];

const normAr = (x) => (x || '')
  .normalize('NFKC')
  .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const findSign = (raw) => {
  const t = normAr(raw);
  if (!t) return null;
  for (const [label, , keys] of SIGNS) {
    if (keys.some((k) => t === normAr(k) || t.includes(normAr(k)))) return label;
  }
  return null;
};

const SYS_REWRITE = `أنت عرّاف مصري دمه خفيف. هيجيلك توقعات برج النهاردة بالإنجليزي من مصدر معروف.
حوّلها للمصري في 3 أو 4 سطور قصيرة بنفس المعنى بالظبط: ممنوع تزوّد أي توقع من عندك وممنوع تشيل حاجة مهمة.
هزار خفيف في الآخر سطر واحد بس.
قواعد صارمة: ده ترفيه بس مش تنبؤ حقيقي. متهددش حد ومتتكلمش في الموت أو المرض أو الدين أو السياسة أو الفلوس الجدية (قروض، خسارة، استقالة). متقولش نصايح طبية أو قانونية. مفيش هاشتاجات، وأقل من 500 حرف.`;

/* مصدر مجاني من غير مفتاح: ohmanda، ولو وقع نجرب اللي بعده */
const SOURCES = [
  (en) => `https://ohmanda.com/api/horoscope/${en}/`,
  (en) => `https://horoscope-app-api.vercel.app/api/v1/get-horoscope/daily?sign=${en}&day=TODAY`,
];

const fetchReal = async (sign) => {
  const row = SIGNS.find((x) => x[0] === sign);
  const en = (row?.[2] || []).find((k) => /^[a-z]+$/.test(k)) || '';
  if (!en) return null;
  for (const make of SOURCES) {
    const url = make(en);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'ErinBot/1.0 (WhatsApp bot)' } });
      if (!r.ok) continue;
      const d = await r.json();
      const txt = String(d?.horoscope || d?.data?.horoscope || '').trim();
      const date = String(d?.date || d?.data?.date || '').trim();
      if (txt) return { txt, date, src: new URL(url).hostname.replace(/^www\./, '') };
    } catch (e) { console.log('[ERIN-HORO]', url.slice(8, 40), e?.message?.slice(0, 80)); }
  }
  return null;
};

const SYS = `أنت عرّاف مصري دمه خفيف بيكتب برج اليوم بالعامية المصرية، هزار وضحك مش جد.
اكتب في 4 سطور قصيرة:
- توقع اليوم في سطر (حب / شغل / فلوس / مزاج)
- نصيحة عملية ساخرة
- حاجة هتحصل بالليل
قواعد صارمة: ده هزار وترفيه بس، مش تنبؤ حقيقي ومش علم. متهددش حد ومتتكلمش في الموت أو المرض أو الدين أو السياسة أو الفلوس الجدية (قروض، خسارة، استقالة). متقولش نصايح طبية أو قانونية. مفيش هاشتاجات، وأقل من 500 حرف.`;

const MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
import { SIGNS as ZSIGNS, byIndex, pageText, listText, allSignsText, isPageCmd, parsePage, traitsText } from '../../lib/zodiac.js';
import { setPending, getPending, clearPending } from '../../lib/zodiac_pick.js';

const FALLBACK = 'gemini-flash-lite-latest';

/* نفس سلسلة lib/gemini.js: مفاتيح متعددة وموديلات ومزودين مجانيين قبل ما نسكت */
const call = async (text, system) => {
  const r = await geminiText({ system: system || SYS, user: text, maxTokens: 400, temperature: 1.0, timeout: 18000, models: [MODEL, FALLBACK] });
  return r.text;
};

const normArg = (x) => String(x || '').normalize('NFKC').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').trim();

/* كارت بأزرار quick_reply: الـid نفسه أمر، فالمكتبة بترجّع الاختيار كرسالة عادية
   واللورد بيوجّهه للأمر على طول — مفيش أي هوك جديد ولا أي حاجة خاصة. */
/* صورة إيرن نفسها اللي في المنيو والترحيب — من الأصول المحلية، مش أي صورة من نت */
const CARD_IMG = (() => {
  try { return fs.readFileSync(new URL('../../assets/erin-bot.jpg', import.meta.url)); }
  catch (e) { console.error('[ERIN-ERR] borg image', e?.message); return null; }
})();
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const btn = (text, id) => ({ name: 'quick_reply', params: { display_text: text, id } });

/* نفس ميكانيزم قائمة الأوامر (.اوامر): زرار واحد single_select، وجواه الـ١٢ صفوف.
   أي صف بيدوس عليه بيبعت الـid بتاعه كرسالة (‎.برجي 5‎) فاللورد يوجّهه للأمر على طول. */
const OPEN_LIST = () => ({
  name: 'single_select',
  params: {
    title: '🔮 ~ الأبـراج ~ ♈️',
    sections: [{
      title: '♈️ ~ اختار برجك ~ 🔮',
      rows: ZSIGNS.map((s) => ({
        title: `${s.i} ~ ${s.name} ${s.emoji}`,
        description: s.dates,
        id: `.برجي ${s.i}`,
      })),
    }],
  },
});

const sendCard = async (conn, m, { caption, buttons, footer }) => {
  const base = { caption, footer, buttons, media: CARD_IMG || PIXEL, mediaType: 'image' };
  try {
    return await conn.sendButtonNormal(m.chat, base, m);
  } catch (e) {
    console.log('[ERIN-BORGI] card-media-fallback', String(e?.message || e).slice(0, 80));
    return conn.sendButtonNormal(m.chat, { ...base, media: PIXEL }, m);
  }
};

/* الكارت: صورة إيرن + زرار واحد "الأبراج". لو الأزرار وقعت، بنبعت نفس الرسالة كنص عادي
   وفيها الـ١٢ كلهم — فالعضو يقدر يختار برضه. */
const INTRO = '*🔮 برجي*\nاختار برجك من القائمة اللي تحت (زرار *الأبراج*)، وهتلاقي صفاته على طول.\n\n> ده ترفيه بس.';
const showCard = async (conn, m) => {
  try {
    if (!conn?.sendButtonNormal) throw new Error('no-button-sender');
    await sendCard(conn, m, { caption: INTRO, footer: 'ترفيه بس — مش وصف حقيقي لشخصية حد', buttons: [OPEN_LIST()] });
    console.log('[ERIN-BORGI] card sent', JSON.stringify({ image: CARD_IMG?.length || 0, buttons: 1 }));
  } catch (e) {
    console.log('[ERIN-BORGI] card-fail', String(e?.message || e).slice(0, 80));
    await m.reply(allSignsText());
  }
};

const handler = async (m, { text, conn }) => {
  const arg = (text || '').trim();
  const flat = normArg(arg);

  /* ===== اختيار البرج بالقائمة والصفات (ترفيه) — من غير أي نداء شبكة ===== */
  if (!arg) return showCard(conn, m);
  /* الزرار: رسالة واحدة فيها الـ١٢ كلهم مرقّمين */
  if (/^(قائم[هة]|قائم|الابراج|الابراج كلها|كلها|الابراج ال١٢)$/.test(flat)) {
    console.log('[ERIN-BORGI] list', JSON.stringify({ chat: String(m.chat || '').slice(-6) }));
    return m.reply(allSignsText());
  }
  if (isPageCmd(arg)) return m.reply(allSignsText());
  if (flat === 'تحديد') {
    const sign = getPending(m);
    if (!sign) return m.reply('*مفيش اختيار محفوظ*\n> اكتب *.برجي* واختار رقم برجك الأول.');
    clearPending(m);
    return m.reply(traitsText(sign));
  }
  /* اختيار بالرقم: الصفات على طول في رسالة واحدة (من غير أي خطوة زيادة) */
  if (/^\d{1,2}$/.test(flat)) {
    const sign = byIndex(flat);
    if (!sign) return m.reply('*❌ الرقم لازم يكون من ١ لـ١٢*\n> اكتب *.برجي* وبعدها الزرار تشوف القائمة.');
    setPending(m, sign);
    console.log('[ERIN-BORGI] pick-number', JSON.stringify({ n: sign.i }));
    return m.reply(traitsText(sign));
  }

  const now = Date.now();
  if (now - (last.get(m.sender) || 0) < COOLDOWN) return;
  const sign = findSign(arg);
  if (!sign) {
    return m.reply('*❓ مش عارف البرج ده*\nجرب: .برج السرطان\nالابراج: الحمل، الثور، الجوزاء، السرطان، الأسد، العذراء، الميزان، العقرب، القوس، الجدي، الدلو، الحوت');
  }
  last.set(m.sender, now);
  const hint = setTimeout(() => { Promise.resolve(m.reply('⏳ ثانية بجيب برجك...')).catch(() => {}); }, 3500);
  const day = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' });
  let real = null;
  try {
    const dayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
    const ck = `${sign}|${dayKey}`;
    const hit = cache.get(ck);
    let out = hit && Date.now() - hit.t < 20 * 3600e3 ? hit.text : '';
    if (!out) {
      real = await fetchReal(sign);
      if (real) {
        try { out = await call(`برج ${sign} النهاردة (${day}):\n\n${real.txt}`, SYS_REWRITE); }
        catch (e) { console.error('[ERIN-ERR] borg rewrite', e?.message); }
      }
      if (!out) out = await call(`اكتب برج ${sign} النهاردة (${day}).`);
      if (out) cache.set(ck, { t: Date.now(), text: out });
    }
    const src = real ? `\n\n_مصدر التوقعات: ${real.src}_` : '';
    return m.reply(`*🔮 برج ${sign} النهاردة — ${day}*\n\n${out}${src}\n\n_ده هزار وترفيه بس، متاخدهوش جد ومبني على أي حاجة حقيقية._`);
  } catch (e) {
    console.error('[ERIN-ERR] borg', e?.message);
    if (real) return m.reply(`*🔮 برج ${sign} النهاردة — ${day}*\n\n${real.txt}\n\n_التوقعات دي بالإنجليزي من ${real.src} — الترجمة للمصري مش متاحة دلوقتي_\n\n_ده هزار وترفيه بس، متاخدهوش جد._`);
    if (String(e?.message).includes('no gemini key')) return m.reply('*⚙️ أمر البرج مش متظبط لسه (مفتاح Gemini ناقص)*');
    if (/quota|429|RESOURCE_EXHAUSTED|high demand/i.test(String(e?.message))) return m.reply('*⏳ خدمة البرج مزنوقة دلوقتي، جرب بعد شوية*');
    return m.reply('*❌ معرفتش أطلّع برجك دلوقتي، جرب تاني*');
  } finally { clearTimeout(hint); }
};
handler.usage = ['برج', 'برجي', 'ابراج'];
handler.category = 'games';
handler.command = ['برج', 'البرج', 'برجي', 'ابراج', 'الابراج', 'حظ_برج'];
export default handler;

export const __test = { fetchReal, findSign };
