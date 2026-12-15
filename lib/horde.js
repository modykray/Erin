/* توليد وتعديل صور عبر AI Horde (aihorde.net) بمفتاح مجهول — مجاني بالكامل،
   من غير أي حساب أو دفع أو كوكيز، وبيشتغل من السيرفر.
   الحدود الحقيقية: طابور عام بمجهود متطوعين، والمفتاح المجهول أولويته صفر
   (الانتظار من ثواني لدقايق)، والمخرجات 512×512 في الإعداد الافتراضي.
   السلامة: فلتر كلمات صريح على الوصف + censor_nsfw عند المزوّد + رفض أي نتيجة
   فاشلة أو مرشحة كغير آمنة (فشل مقفول، مفيش إرسال صورة مش متأكدين منها). */

import sharp from 'sharp';

const API = 'https://stablehorde.net/api/v2';
const KEY = process.env.HORDE_KEY || '0000000000';
const AGENT = 'erin-bot:1.0:github.com/modykray/Erin';
const MODEL = 'stable_diffusion';

const BAD = [
  'sex', 'sexy', 'porn', 'nude', 'naked', 'nsfw', 'explicit', 'hentai', 'boobs', 'nipple', 'genital',
  'penis', 'vagina', 'anal', 'bdsm', 'fetish', 'lingerie', 'erotic', 'gore', 'gory', 'blood',
  'decapitat', 'behead', 'torture', 'mutilat', 'corpse', 'suicide', 'self harm', 'loli', 'underage',
  'عريان', 'عريانه', 'عريانة', 'عاريه', 'بورنو', 'اباحي', 'اباحيه', 'إباحي', 'سكس', 'جنس',
  'شرموط', 'قحبه', 'قحبة', 'نيك', 'طيز', 'بزاز', 'دم', 'جثه', 'جثة', 'ذبح', 'تعذيب', 'انتحار',
];

const norm = (s) => String(s || '').normalize('NFKC').replace(/[\u064B-\u0652\u0640]/g, '').toLowerCase();
export const isUnsafePrompt = (p) => {
  const t = norm(p);
  return BAD.some((w) => {
    const n = norm(w).trim();
    if (!n) return false;
    /* الكلمات القصيرة (زي "دم") بنطابقها كلمة كاملة بس — عشان "قدم"/"تقدم"/"خدمة" ما يترفضوش */
    if (n.length <= 2) return new RegExp('(^|[^\\p{L}])' + n + '($|[^\\p{L}])', 'u').test(t);
    return t.includes(n);
  });
};

let busy = false;
export const isBusy = () => busy;

const headers = () => ({ 'Content-Type': 'application/json', apikey: KEY, 'Client-Agent': AGENT });

const post = async (path, body, timeoutMs) => {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(API + path, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal: ac.signal });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    if (!r.ok) throw Object.assign(new Error('horde-http-' + r.status), { status: r.status, body: text.slice(0, 200) });
    return json;
  } finally { clearTimeout(t); }
};

const getJson = async (path, timeoutMs = 15000) => {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(API + path, { headers: headers(), signal: ac.signal });
    if (!r.ok) throw Object.assign(new Error('horde-http-' + r.status), { status: r.status });
    return await r.json();
  } finally { clearTimeout(t); }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* بينفّذ الطلب: submit → poll → status → تنزيل الصورة كـbuffer */
const run = async ({ prompt, source, denoise, steps = 26, width = 512, height = 512, maxWaitMs = 90000 }) => {
  if (busy) {
    const e = new Error('busy');
    e.code = 'BUSY';
    throw e;
  }
  busy = true;
  try {
    const params = { width, height, steps, n: 1 };
    if (source) { params.source_image = source; params.source_processing = 'img2img'; params.denoising_strength = denoise ?? 0.5; }
    const body = { prompt, params, nsfw: false, censor_nsfw: true, trusted_workers: false, models: [MODEL] };
    const sub = await post('/generate/async', body, 20000);
    if (!sub?.id) throw new Error('horde-no-job');
    const started = Date.now();
    let status = null;
    while (Date.now() - started < maxWaitMs) {
      await sleep(4000);
      const chk = await getJson('/generate/check/' + sub.id);
      if (chk?.faulted) throw new Error('horde-faulted');
      if (chk?.finished) { status = await getJson('/generate/status/' + sub.id); break; }
    }
    if (!status) { const e = new Error('horde-timeout'); e.code = 'TIMEOUT'; throw e; }
    const gen = (status.generations || [])[0];
    if (!gen?.img) throw new Error('horde-empty');
    if (gen.censored) { const e = new Error('horde-censored'); e.code = 'CENSORED'; throw e; }
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 30000);
    let buf;
    try {
      const r = await fetch(gen.img, { signal: ac.signal });
      if (!r.ok) throw new Error('horde-download-' + r.status);
      buf = Buffer.from(await r.arrayBuffer());
    } finally { clearTimeout(t); }
    if (!buf || buf.length < 2000) throw new Error('horde-tiny-image');
    return { buf, jobId: sub.id, kudos: sub.kudos, censored: !!gen.censored, model: gen.model || MODEL };
  } finally { busy = false; }
};

/* لاحقة أمان بتتضاف بعد الفحص — عشان كلمة "no nudity" نفسها ما تفعّلش فلتر الوصف */
export const SAFE_SUFFIX = ', safe for work, family friendly, no nudity, no violence, no gore';

const guard = (text) => {
  if (isUnsafePrompt(String(text || ''))) {
    const e = new Error('unsafe-prompt');
    e.code = 'UNSAFE';
    throw e;
  }
};

/* .ai — من وصف نصي */
export const generate = (prompt, opts = {}) => {
  guard(prompt);
  return run({ prompt: String(prompt || '') + SAFE_SUFFIX, ...opts });
};

/* الصورة المصدر لازم تكون صغيرة (512) وإلا المزوّد بيتجاهلها ويرجع لتوليد من الوصف بس —
   حصل فعلاً في أول تجربة: صورة 960px اتبعتت فالمزوّد تجاهلها وطلعت صورة ملهاش علاقة. */
export const prepareSource = async (buf, size = 512) => {
  const out = await sharp(buf, { failOn: 'none' }).rotate()
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 92 }).toBuffer(); /* Horde بيطلب المصدر webp */
  /* مهم: من غير الـdata URI المحرك بيستقبل الصورة ويتجاهلها ويرجع txt2img عادي — اتأكدنا بالتجربة */
  return 'data:image/webp;base64,' + out.toString('base64');
};

/* .رصاص / .كرتون — من صورة مردود عليها (buffer) */
export const restyle = async (prompt, source, opts = {}) => {
  const b64 = Buffer.isBuffer(source) ? await prepareSource(source, opts.size || 512) : String(source || '');
  if (!b64) { const e = new Error('no-source'); e.code = 'NOIMG'; throw e; }
  return run({ prompt: String(prompt || '') + SAFE_SUFFIX, source: b64, ...opts });
};

export const PROMPTS = {
  ai: (d) => d,
  pencil: 'pencil sketch drawing of the same subject, graphite on paper, detailed shading, hand drawn',
  cartoon: 'cartoon style illustration of the same subject and composition, flat colors, bold clean outlines, single image, no text, no panels',
};
