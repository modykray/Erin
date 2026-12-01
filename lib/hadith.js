/* حديث عشوائي: صحيح البخاري + صحيح مسلم (متن كلام النبي ﷺ المعلَّم بعلامات التنصيص في النص العربي).
   المصدر: fawazahmed0/hadith-api (مجاني بدون مفتاح) عبر jsDelivr، حديث واحد في كل طلب.
   بنعرض متن الحديث بس (الكلام اللي بين علامات التنصيص في النص)، ومعاه الكتاب ورقم الحديث. */
import fs from 'fs';

const CDN = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions';
export const SOURCES = [
  { ed: 'ara-bukhari', n: 7563, name: 'صحيح البخاري', w: 50 },
  { ed: 'ara-muslim', n: 7563, name: 'صحيح مسلم', w: 50 },
];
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

/* بنجهّز مخزن صغير في الذاكرة (يتملي بالخلفية بالتوازي) عشان الرد يبقى فوري */
const POOL = [];
let filling = false;
const tryOne = async () => {
  const src = pickSource();
  const num = 1 + rand(src.n);
  try {
    const h = await fetchOne(src, num);
    const matn = extractMatn(h.text);
    if (matn) return { id: `${src.ed}:${num}`, text: matn, source: src.name, number: h.hadithnumber ?? num };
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

/* يرجّع { id, text, source, number } أو null. avoid = Set من id اللي اتبعتت قريب في نفس الجروب */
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
    const num = 1 + rand(src.n);
    const id = `${src.ed}:${num}`;
    if (avoid.has(id)) continue;
    try {
      const h = await fetchOne(src, num);
      const matn = extractMatn(h.text);
      if (!matn) continue;
      return { id, text: matn, source: src.name, number: h.hadithnumber ?? num };
    } catch (e) {
      console.error('[ERIN-ERR] hadith fetch', e?.message);
    }
  }
  const pool = FALLBACK.filter((x) => !avoid.has(x.id));
  const f = (pool.length ? pool : FALLBACK)[rand((pool.length ? pool : FALLBACK).length || 1)];
  return f || null;
};

export const formatHadith = (h) => `📖 *حديث شريف*\n\n«${h.text}»\n\n> ${h.source} — رقم ${h.number}`;

/* ذاكرة الجروب: آخر 40 حديث ماتتكررش */
const recent = new Map();
export const recentFor = (chat) => { if (!recent.has(chat)) recent.set(chat, []); return recent.get(chat); };
export const remember = (chat, id) => { const a = recentFor(chat); a.push(id); while (a.length > 40) a.shift(); };
