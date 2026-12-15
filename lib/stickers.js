/* ملصقات: بحث بالاسم عن صور، تحويلها لملصقات واتساب (webp 512)، وإرجاع بافرات جاهزة للإرسال.
   المصدر: بحث صور Bing (مفيش مفتاح مطلوب) — بناخد أول نتائج، وبنستبعد أي حاجة مش صورة. */
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { hashOf, seenSet, remember, pageOf, bumpPage, resetTerm } from './stk_history.js';
import { promisify } from 'node:util';

const execAsync = promisify(exec);
import { geminiText } from './gemini.js';
let FFMPEG = 'ffmpeg';
try { const m = await import('ffmpeg-static'); if (m?.default) FFMPEG = m.default; } catch {}

const LOG = (t, m) => console.log('[ERIN-STK]', t, String(m || '').slice(0, 160));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MAX_STICKERS = 6;
const ANIM_MAX_BYTES = 500 * 1024; /* حد واتساب للملصق المتحرك */
const ANIM_MAX = 3;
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
export const searchImages = async (q, limit = 14, page = 0) => {
  const url = 'https://www.bing.com/images/search?q=' + encodeURIComponent(q) + '&form=HDRSC2&first=' + (1 + page * 35);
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

/* بحث عن نتائج متحركة (GIF) لنفس الكلمة — Bing الأول (نفس محرك الصور الثابتة) وDDG كبديل،
   الاتنين بدون أي مفتاح. Bing بيرجّع GIF لما الكلمة نفسها فيها gif. */
const bingGifs = async (q, limit, page = 0) => {
  const first = 1 + page * 35;
  const r = await get('https://www.bing.com/images/search?q=' + encodeURIComponent(q + ' gif') + '&form=HDRSC2&first=' + first, 15000);
  const html = await r.text();
  const out = [];
  const re = /murl&quot;:&quot;(https?:\/\/[^&"]+)/g;
  let m;
  while ((m = re.exec(html))) {
    const u = m[1].replace(/\\u002f/g, '/');
    if (!/\.gif/i.test(u)) continue;
    if (!out.includes(u)) out.push(u);
    if (out.length >= limit) break;
  }
  return out;
};

const ddgGifs = async (q, limit) => {
  try {
    const page = await get('https://duckduckgo.com/?q=' + encodeURIComponent(q + ' gif') + '&iax=images&ia=images', 15000);
    const h = await page.text();
    const vm = h.match(/vqd=["']?([\d-]+)["']?/);
    if (!vm) return [];
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 15000);
    let r;
    try {
      r = await fetch(`https://duckduckgo.com/i.js?l=wt-wt&o=json&q=${encodeURIComponent(q + ' gif')}&f=,,,,,gif&vqd=${vm[1]}`,
        { headers: { 'user-agent': UA, 'accept-language': 'ar,en', referer: 'https://duckduckgo.com/' }, signal: c.signal });
    } finally { clearTimeout(t); }
    if (!r.ok) return [];
    const j = await r.json();
    return (j.results || []).map((x) => x?.image || '').filter((u) => /\.gif/i.test(u)).slice(0, limit);
  } catch { return []; }
};

export const searchAnimated = async (q, limit = 8, page = 0) => {
  let out = [];
  try { out = await bingGifs(q, limit, page); } catch (e) { LOG('bing-gif-fail', String(e?.message || e)); }
  if (!out.length) { out = await ddgGifs(q, limit); }
  return out;
};

/* تحويل GIF لملصق متحرك webp 512x512 بحجم <= 500 كيلو، مع سلّم جودة/مقاس/إطارات */
export const toAnimatedSticker = async (buf, outPath) => {
  const inp = outPath + '.gif';
  fs.writeFileSync(inp, buf);
  const combos = [
    { q: 80, size: 512, fps: 12, t: 3 },
    { q: 60, size: 512, fps: 10, t: 3 },
    { q: 45, size: 448, fps: 8, t: 2.5 },
    { q: 30, size: 384, fps: 8, t: 2 },
  ];
  try {
    for (const c of combos) {
      const vf = `scale=${c.size}:${c.size}:force_original_aspect_ratio=decrease,pad=${c.size}:${c.size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=${c.fps}`;
      const cmd = `"${FFMPEG}" -y -i "${inp}" -t ${c.t} -vf "${vf}" -c:v libwebp_anim -lossless 0 -q:v ${c.q} -loop 0 -an "${outPath}"`;
      try { await execAsync(cmd, { timeout: 40000, maxBuffer: 16 * 1024 * 1024 }); } catch { continue; }
      if (!fs.existsSync(outPath)) continue;
      const size = fs.statSync(outPath).size;
      if (size <= ANIM_MAX_BYTES) return size;
    }
    return 0;
  } finally { try { fs.unlinkSync(inp); } catch {} }
};

/* عدد إطارات ملف webp (للتأكد إنه متحرك فعلاً) */
export const framesOf = async (buf) => {
  try { const sharp = (await import('sharp')).default; const md = await sharp(buf).metadata(); return md.pages || 1; } catch { return 1; }
};

/* البحث + التحويل: بيرجع { buffers, tried } */
export const buildPack = async (term, { count = MAX_STICKERS, page = 0, exclude = new Set() } = {}) => {
  const tmpDir0 = path.join('/tmp', 'erin_stk_' + Date.now());
  fs.mkdirSync(tmpDir0, { recursive: true });
  const buffers = [];
  const anim = [];
  const hashes = [];
  /* المتحرك الأول — لو مفيش نتائج متحركة بنكمل ساكن عادي */
  try {
    const gifUrls = await searchAnimated(term, 10, page);
    for (const u of gifUrls) {
      if (anim.length >= Math.min(ANIM_MAX, count)) break;
      try {
        const r = await get(u, 12000);
        const raw = Buffer.from(await r.arrayBuffer());
        if (raw.length < 5000 || raw.length > 15 * 1024 * 1024) continue;
        const out = path.join(tmpDir0, 'a' + anim.length + '.webp');
        const size = await toAnimatedSticker(raw, out);
        if (!size) continue;
        const b = fs.readFileSync(out);
        const fr = await framesOf(b);
        if (fr < 2) continue; /* مش متحرك فعلاً — منستخدموش كملصق متحرك */
        const h = hashOf(b);
        if (exclude.has(h)) continue; /* اتبعت قبل كده */
        buffers.push(b); anim.push({ bytes: size, frames: fr }); hashes.push(h);
      } catch { /* نكمل */ }
    }
  } catch (e) { LOG('anim-search-fail', String(e?.message || e)); }
  LOG('anim', JSON.stringify({ made: anim.length })); /* من غير كلمة البحث */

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
      LOG('retry-en', JSON.stringify({ qlen: String(en).length })); /* من غير النص */
      for (const q of [en + ' sticker png', en]) {
        try { for (const u of await searchImages(q, 12)) if (!urls.includes(u)) urls.push(u); } catch {}
        try { for (const u of await searchOpenverse(q, 12)) if (!urls.includes(u)) urls.push(u); } catch {}
      }
    }
  }
  if (!urls.length) return { buffers: [], tried: 0 };

  const tmpDir = tmpDir0;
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
      const b2 = fs.readFileSync(out);
      const h2 = hashOf(b2);
      if (exclude.has(h2)) continue; /* اتبعت قبل كده */
      buffers.push(b2); hashes.push(h2);
    } catch { /* نكمل على اللي بعده */ }
  }
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  LOG('pack', JSON.stringify({ qlen: String(term).length, urls: urls.length, tried, made: buffers.length, anim: anim.length })); /* من غير كلمة البحث */
  return { buffers, tried, anim, hashes };
};

/* حزمة جديدة فعلاً: بتستثني اللي اتبعت قبل كده للمالك، وبتغيّر صفحة البحث كل مرة،
   وبترجع exhausted لو مفيش جديد خالص — عشان الأمر يقول للمستخدم بدل ما يكرر. */
export const buildNewPack = async (term, { count = MAX_STICKERS, forceReset = false } = {}) => {
  if (forceReset) resetTerm(term);
  const exclude = seenSet();
  const page = pageOf(term);
  const pack = await buildPack(term, { count, page, exclude });
  if (pack.buffers.length) {
    remember(pack.hashes);
    bumpPage(term);
    return { ...pack, exhausted: false, page, skipped: pack.tried ? 0 : 0 };
  }
  /* مفيش جديد في الصفحة دي: بنجرب صفحة تانية مرة واحدة قبل ما نقول خلص */
  const pack2 = await buildPack(term, { count, page: page + 1, exclude });
  if (pack2.buffers.length) {
    remember(pack2.hashes);
    bumpPage(term); bumpPage(term);
    return { ...pack2, exhausted: false, page: page + 1 };
  }
  bumpPage(term);
  return { buffers: [], hashes: [], anim: [], tried: pack2.tried, exhausted: true, seen: exclude.size };
};
