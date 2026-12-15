/* ملصقات: بحث بالاسم عن صور، تحويلها لملصقات واتساب (webp 512)، وإرجاع بافرات جاهزة للإرسال.
   المصدر: بحث صور Bing (مفيش مفتاح مطلوب) — بناخد أول نتائج، وبنستبعد أي حاجة مش صورة. */
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);
import { geminiText } from './gemini.js';
let FFMPEG = 'ffmpeg';
try { const m = await import('ffmpeg-static'); if (m?.default) FFMPEG = m.default; } catch {}

const LOG = (t, m) => console.log('[ERIN-STK]', t, String(m || '').slice(0, 160));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MAX_STICKERS = 6;
const MAX_BYTES = 700 * 1024;

const get = async (url, ms = 12000) => {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'ar,en' }, signal: c.signal });
    if (!r.ok) throw new Error('http ' + r.status);
    return r;
  } finally { clearTimeout(t); }
};

/* روابط الصور من صفحة بحث Bing */
export const searchImages = async (q, limit = 14) => {
  const url = 'https://www.bing.com/images/search?q=' + encodeURIComponent(q) + '&form=HDRSC2&first=1';
  const r = await get(url, 15000);
  const html = await r.text();
  const out = [];
  const re = /murl&quot;:&quot;(https?:\/\/[^&"]+)/g;
  let m;
  while ((m = re.exec(html)) && out.length < limit) {
    const u = m[1].replace(/\\u002f/g, '/');
    if (/\/search|bing\.com|\.html?(\?|$)/i.test(u)) continue;
    if (!out.includes(u)) out.push(u);
  }
  return out;
};

/* مصدر تاني: Openverse (صور بترخيص مفتوح، من غير مفتاح) — بيغطي أسماء المشاهير اللي Bing مابيرجعهاش */
export const searchOpenverse = async (q, limit = 12) => {
  const url = 'https://api.openverse.org/v1/images/?page_size=' + Math.min(20, limit) + '&q=' + encodeURIComponent(q);
  const r = await get(url, 15000);
  const j = await r.json();
  const out = [];
  for (const it of (j?.results || [])) {
    const u = it?.url || it?.thumbnail;
    if (typeof u === 'string' && /^https?:\/\//.test(u) && !out.includes(u)) out.push(u);
  }
  return out;
};

/* تحويل صورة لملصق webp 512x512 مع تصغير تدريجي لحد ما تنزل تحت حد واتساب */
export const toSticker = async (buf, outPath) => {
  const inp = outPath + '.src';
  fs.writeFileSync(inp, buf);
  const combos = [
    { q: 90, size: 512 }, { q: 75, size: 512 }, { q: 60, size: 448 }, { q: 40, size: 384 }, { q: 25, size: 320 },
  ];
  try {
    for (const c of combos) {
      const pad = `scale=${c.size}:${c.size}:force_original_aspect_ratio=decrease,pad=${c.size}:${c.size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;
      const cmd = `"${FFMPEG}" -y -i "${inp}" -vf "${pad}" -c:v libwebp -lossless 0 -q:v ${c.q} -compression_level 6 -frames:v 1 -an "${outPath}"`;
      try { await execAsync(cmd, { timeout: 30000, maxBuffer: 8 * 1024 * 1024 }); } catch { continue; }
      if (!fs.existsSync(outPath)) continue;
      const size = fs.statSync(outPath).size;
      if (size <= MAX_BYTES) return size;
    }
    return 0;
  } finally { try { fs.unlinkSync(inp); } catch {} }
};

/* لو الكلمة عربي والبحث مارجّعش حاجة، بنحوّلها لكلمات إنجليزي بجيميني وبندور بيها */
const toEnglish = async (term) => {
  try {
    const r = await geminiText({
      system: 'بتترجم كلمات بحث. ردّ بس بكلمتين أو تلاتة إنجليزي، من غير شرح ولا ترقيم.',
      user: 'كلمات بحث إنجليزي للاسم أو الموضوع ده (لو اسم شخص اكتب الاسم اللاتيني الشائع): ' + term,
      maxTokens: 30, temperature: 0.2, timeout: 12000,
    });
    const t = String(r?.text || '').replace(/[\n*"']/g, ' ').trim().slice(0, 60);
    return t || '';
  } catch { return ''; }
};

/* البحث + التحويل: بيرجع { buffers, tried } */
export const buildPack = async (term, { count = MAX_STICKERS } = {}) => {
  const queries = [`${term} sticker png`, `${term} واتساب ملصقات`, `${term} sticker transparent`];
  const urls = [];
  for (const q of queries) {
    try {
      const list = await searchImages(q, 12);
      for (const u of list) if (!urls.includes(u)) urls.push(u);
    } catch (e) { LOG('search-fail', String(e?.message || e)); }
    if (urls.length >= count * 3) break;
  }
  if (urls.length < count) {
    for (const q of [term, term + ' sticker']) {
      try {
        const list = await searchOpenverse(q, 12);
        for (const u of list) if (!urls.includes(u)) urls.push(u);
      } catch (e) { LOG('openverse-fail', String(e?.message || e)); }
      if (urls.length >= count * 2) break;
    }
  }
  if (urls.length < 2) {
    const en = await toEnglish(term);
    if (en && en !== term) {
      LOG('retry-en', en);
      for (const q of [en + ' sticker png', en]) {
        try { for (const u of await searchImages(q, 12)) if (!urls.includes(u)) urls.push(u); } catch {}
        try { for (const u of await searchOpenverse(q, 12)) if (!urls.includes(u)) urls.push(u); } catch {}
      }
    }
  }
  if (!urls.length) return { buffers: [], tried: 0 };

  const tmpDir = path.join('/tmp', 'erin_stk_' + Date.now());
  fs.mkdirSync(tmpDir, { recursive: true });
  const buffers = [];
  let tried = 0;
  for (const u of urls) {
    if (buffers.length >= count) break;
    tried++;
    try {
      const r = await get(u, 9000);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 3000 || buf.length > 12 * 1024 * 1024) continue;
      const out = path.join(tmpDir, 's' + buffers.length + '.webp');
      const size = await toSticker(buf, out);
      if (!size) continue;
      buffers.push(fs.readFileSync(out));
    } catch { /* نكمل على اللي بعده */ }
  }
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  LOG('pack', JSON.stringify({ term: String(term).slice(0, 40), urls: urls.length, tried, made: buffers.length }));
  return { buffers, tried };
};
