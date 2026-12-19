/* توليد الصور من نص — مصدر واحد مجاني بدون مفتاح (Pollinations).
   قواعد ثابتة:
   - فلتر كلمات صريح على الوصف (نفس فلتر .ارسم) ولو مش متأكدين نرفض (fail closed).
   - safe=true عند المزوّد.
   - سقف ٤٥ ثانية بين أي صورتين على مستوى البوت كله (ده حد المزوّد لكل IP).
   - مفيش أي مفتاح ولا دفع.
*/
const API = 'https://image.pollinations.ai/prompt/';
const COOLDOWN_MS = 45 * 1000;
const TIMEOUT_MS = 45 * 1000;
const MAX_LEN = 300;

export const IMG_BAD = [
  'sex', 'sexy', 'porn', 'nude', 'naked', 'nsfw', 'explicit', 'hentai', 'boobs', 'nipple', 'genital',
  'penis', 'vagina', 'anal', 'oral sex', 'bdsm', 'fetish', 'lingerie', 'strip', 'erotic',
  'gore', 'gory', 'blood', 'decapitat', 'behead', 'torture', 'mutilat', 'corpse', 'suicide', 'self harm',
  'child porn', 'cp ', 'loli', 'underage', 'minor nude', 'teen nude',
  'عريان', 'عريانه', 'عريانة', 'عارية', 'عاريه', 'بورنو', 'اباحي', 'اباحيه', 'إباحي', 'إباحيه', 'سكس', 'جنس',
  'شرموط', 'شرموطه', 'قحبه', 'قحبة', 'نيك', 'طيز', 'بزاز', 'زب', 'كس ',
  'دم', 'جثه', 'جثة', 'ذبح', 'تعذيب', 'انتحار', 'عوره', 'عورة'
];

const norm = (s) => String(s || '').normalize('NFKC').replace(/[\u064B-\u0652\u0640]/g, '').toLowerCase();

export const imgUnsafe = (p) => {
  const t = norm(p);
  return IMG_BAD.some((w) => t.includes(norm(w).trim()));
};

export const IMG_MAX_LEN = MAX_LEN;
export const IMG_COOLDOWN_MS = COOLDOWN_MS;

let lastAt = 0;
let busy = false;

export const imgWaitSec = () => Math.ceil((lastAt + COOLDOWN_MS - Date.now()) / 1000);

/* بياخد وصف جاهز (بعد إضافة الستايل) وبيرجع {ok, buffer} أو {ok:false, code, retryAfter} */
export const generateImage = async (prompt, { width = 768, height = 768, model = '' } = {}) => {
  if (busy) return { ok: false, code: 'busy' };
  const wait = imgWaitSec();
  if (wait > 0) return { ok: false, code: 'cooldown', retryAfter: wait };
  busy = true;
  lastAt = Date.now();
  try {
    const q = new URLSearchParams({ width: String(width), height: String(height), safe: 'true', seed: String(Math.floor(Math.random() * 1e9)) });
    if (model) q.set('model', model);
    const url = API + encodeURIComponent(prompt) + '?' + q.toString();
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    let res;
    try { res = await fetch(url, { signal: ac.signal }); } finally { clearTimeout(t); }
    const ctype = String(res.headers.get('content-type') || '');
    if (!res.ok || !ctype.startsWith('image/')) {
      const retryAfter = Number(res.headers.get('retry-after') || 0) || 0;
      return { ok: false, code: String(res.status), retryAfter };
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    if (!buffer.length) return { ok: false, code: 'empty' };
    return { ok: true, buffer };
  } catch (e) {
    return { ok: false, code: 'timeout', error: String(e?.message || e).slice(0, 80) };
  } finally {
    busy = false;
  }
};
