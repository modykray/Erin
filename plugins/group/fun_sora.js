/* صورة: يجيب صورة لاسم — كل مرة صورة مختلفة من نفس الاسم (ويكيبيديا + ويكيميديا كومنز) */
import { make, say } from '../../lib/funlib.js';

const UA = 'ErinBot/1.0 (WhatsApp bot; contact: github.com/modykray/Erin)';
const poolCache = new Map();   /* اسم -> { t, title, imgs[] } */
const lastSent = new Map();    /* جروب|اسم -> آخر صورة اتبعتت */

const jget = async (url) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
    if (r.status === 429 && attempt === 0) { await new Promise((ok) => setTimeout(ok, 1200)); continue; }
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }
  throw new Error('http 429');
};

/* عنوان الصفحة + صورتها الأساسية من ويكيبيديا */
const wikiPage = async (lang, q) => {
  const d = await jget(`https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}` +
    '&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=1200&format=json');
  const p = Object.values(d?.query?.pages || {})[0];
  return p ? { title: p.title || '', img: p?.thumbnail?.source || '' } : null;
};

/* صور إضافية من ويكيميديا كومنز */
const commonsImgs = async (q) => {
  const d = await jget('https://commons.wikimedia.org/w/api.php?action=query&generator=search' +
    `&gsrsearch=${encodeURIComponent('filetype:bitmap ' + q)}&gsrnamespace=6&gsrlimit=20` +
    '&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1200&format=json');
  return Object.values(d?.query?.pages || {})
    .map((p) => (p.imageinfo || [])[0])
    .filter((ii) => ii && /^image\/(jpeg|png|webp)$/.test(ii.mime || '') && (ii.width || 0) >= 600 && (ii.height || 0) >= 400)
    .map((ii) => ii.thumburl || ii.url)
    .filter(Boolean);
};

export const poolFor = async (q) => {
  const key = q.toLowerCase();
  const c = poolCache.get(key);
  if (c && Date.now() - c.t < 30 * 60e3) return c;
  let page = null;
  for (const lang of ['ar', 'en']) {
    try { page = await wikiPage(lang, q); } catch (e) { console.error('[ERIN-ERR] sora wiki', lang, e?.message); }
    if (page && (page.title || page.img)) break;
  }
  let extra = [];
  try { extra = await commonsImgs(page?.title || q); } catch (e) { console.error('[ERIN-ERR] sora commons', e?.message); }
  if (!extra.length && q !== page?.title) {
    try { extra = await commonsImgs(q); } catch (e) { console.error('[ERIN-ERR] sora commons2', e?.message); }
  }
  const imgs = [...new Set([page?.img, ...extra].filter(Boolean))];
  const out = { t: Date.now(), title: page?.title || q, imgs };
  if (imgs.length) poolCache.set(key, out);
  return out;
};

export const pickFrom = (pool, last) => {
  const list = pool.imgs.filter((u) => u !== last);
  const from = list.length ? list : pool.imgs;
  return from[Math.floor(Math.random() * from.length)];
};

export default make('sora', 6000, async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*اكتب كده: .صورة رونالدو*');
  let pool;
  try { pool = await poolFor(q); } catch (e) { console.error('[ERIN-ERR] sora pool', e?.message); }
  if (!pool || !pool.imgs.length) return say(conn, m, `مفيش صورة لقيتها لـ *${q}* 🤷\n_جرب اسم أوضح أو بالإنجليزي_`);
  const lk = `${m.chat}|${q.toLowerCase()}`;
  const img = pickFrom(pool, lastSent.get(lk));
  lastSent.set(lk, img);
  try {
    await conn.sendMessage(m.chat, { image: { url: img }, caption: `📸 *${pool.title}*\n_من ويكيبيديا 🐦_` }, { quoted: m });
  } catch (e) {
    console.error('[ERIN-ERR] sora send', e?.message);
    await say(conn, m, `لقيت الصورة بس مش راضية تتبعت 🤷\n${img}`);
  }
}, ['صورة']);
