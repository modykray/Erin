/* حديث عشوائي: صحيح البخاري + صحيح مسلم (متن كلام النبي ﷺ المعلَّم بعلامات التنصيص في النص العربي)
   + شرح مختصر موثّق: فتح الباري لابن حجر (البخاري) والمنهاج شرح النووي (مسلم).
   المصادر مجانية بدون مفتاح: نصوص الأحاديث من fawazahmed0/hadith-api عبر jsDelivr،
   والشروح من مستودع mishkat-data (مستخرجة من المكتبة الشاملة) ومضغوطة معنا في lib/sharh.json.gz. */
import fs from 'fs';
import zlib from 'zlib';

const CDN = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions';

/* خريطة الشروح: { bukhari: { "1": "..." }, muslim: { "8": "..." } } بمفتاح رقم الحديث */
const SHARH = (() => {
  try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('./sharh.json.gz', import.meta.url))).toString('utf8')); }
  catch (e) { console.error('[ERIN-ERR] sharh load', e?.message); return { bukhari: {}, muslim: {} }; }
})();

export const SOURCES = [
  { key: 'bukhari', ed: 'ara-bukhari', name: 'صحيح البخاري', sharhName: 'فتح الباري لابن حجر' },
  { key: 'muslim', ed: 'ara-muslim', name: 'صحيح مسلم', sharhName: 'المنهاج شرح النووي' },
].map((s) => {
  const nums = Object.keys(SHARH[s.key] || {}).map(Number).filter((n) => n > 0).sort((a, b) => a - b);
  return { ...s, nums, n: nums.length, w: nums.length };
});

const FALLBACK = (() => { try { return JSON.parse(fs.readFileSync(new URL('./hadith_fallback.json', import.meta.url), 'utf8')); } catch { return []; } })();

const cleanup = (s) => String(s || '').replace(/[\u200f\u200e]/g, '').replace(/\s+/g, ' ').replace(/\s*\.\s*$/, '').trim();

/* يطلع متن كلام النبي ﷺ: أول اقتباس قبله "قال/يقول" وذكر النبي أو رسول الله */
export const extractMatn = (raw) => {
  const text = String(raw || '').replace(/[\u200f\u200e]/g, '');
  const re = /["“«]\s*([^"”»]{25,650}?)\s*["”»]/g;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 140), m.index);
    const saysIt = /(قَالَ|قال|يَقُولُ|يقول|قَالَتْ)/.test(before);
    const prophet = /(رَسُولَ|رَسُولُ|رسول|النَّبِيَّ|النَّبِيُّ|النبي)/.test(before) && /(صلى الله عليه وسلم|ﷺ|صلى الله عليه و سلم)/.test(before);
    if (saysIt && prophet) return cleanup(m[1]);
  }
  return null;
};

const rand = (n) => Math.floor(Math.random() * n);
const pickSource = () => {
  const tot = SOURCES.reduce((a, s) => a + s.w, 0);
  if (!tot) return SOURCES[0];
  let r = Math.random() * tot;
  for (const s of SOURCES) { if ((r -= s.w) < 0) return s; }
  return SOURCES[0];
};

const fetchOne = async (src, num) => {
  const r = await fetch(`${CDN}/${src.ed}/${num}.json`, { signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`${src.ed} ${num} ${r.status}`);
  const j = await r.json();
  const h = (j.hadiths || [])[0];
  if (!h) throw new Error('empty');
  return h;
};

const build = (src, h, num) => {
  const matn = extractMatn(h.text);
  if (!matn) return null;
  const number = String(h.hadithnumber ?? num);
  const sharh = SHARH[src.key]?.[number] || SHARH[src.key]?.[String(num)] || null;
  return { id: `${src.ed}:${number}`, text: matn, source: src.name, sharhName: src.sharhName, number, sharh };
};

/* بنجهّز مخزن صغير في الذاكرة (يتملي بالخلفية بالتوازي) عشان الرد يبقى فوري */
const POOL = [];
let filling = false;
const tryOne = async () => {
  const src = pickSource();
  if (!src.n) return null;
  const num = src.nums[rand(src.n)];
  try {
    const h = build(src, await fetchOne(src, num), num);
    if (h && h.sharh) return h;   // مفيش شرح = مش بنستخدمه
  } catch (e) { /* أرقام ناقصة في المصدر بترجع 403: عادي، نجرب غيرها */ }
  return null;
};
export const refillPool = async (target = 24) => {
  if (filling) return;
  filling = true;
  try {
    for (let round = 0; round < 12 && POOL.length < target; round++) {
      const got = await Promise.all([tryOne(), tryOne(), tryOne(), tryOne()]);
      for (const h of got) if (h && !POOL.some((x) => x.id === h.id)) POOL.push(h);
    }
  } finally { filling = false; }
};

/* يرجّع { id, text, source, number, sharh } أو null. avoid = Set من id اللي اتبعتت قريب في نفس الجروب */
export const randomHadith = async (avoid = new Set()) => {
  const idx = POOL.findIndex((x) => !avoid.has(x.id));
  if (idx >= 0) {
    const [h] = POOL.splice(idx, 1);
    if (POOL.length < 10) refillPool().catch(() => {});
    return h;
  }
  refillPool().catch(() => {});
  for (let i = 0; i < 10; i++) {
    const src = pickSource();
    if (!src.n) continue;
    const num = src.nums[rand(src.n)];
    const id = `${src.ed}:${num}`;
    if (avoid.has(id)) continue;
    try {
      const h = build(src, await fetchOne(src, num), num);
      if (h && h.sharh) return h;
    } catch (e) {
      console.error('[ERIN-ERR] hadith fetch', e?.message);
    }
  }
  const pool = FALLBACK.filter((x) => !avoid.has(x.id));
  const f = (pool.length ? pool : FALLBACK)[rand((pool.length ? pool : FALLBACK).length || 1)];
  if (f && !f.sharh) f.sharh = SHARH[f.source === 'صحيح مسلم' ? 'muslim' : 'bukhari']?.[String(f.number)] || null;
  return f || null;
};

export const formatHadith = (h) => {
  let out = `📖 *حديث شريف*\n\n«${h.text}»`;
  if (h.sharh) out += `\n\n📝 *الشرح:*\n${h.sharh}`;
  out += `\n\n> ${h.source} — رقم ${h.number}`;
  if (h.sharh) out += `\n> الشرح: ${h.sharhName || 'شرح مختصر'}`;
  return out;
};

/* ذاكرة الجروب: آخر 40 حديث ماتتكررش */
const recent = new Map();
export const recentFor = (chat) => { if (!recent.has(chat)) recent.set(chat, []); return recent.get(chat); };
export const remember = (chat, id) => { const a = recentFor(chat); a.push(id); while (a.length > 40) a.shift(); };
