/* جربوع: ملصق صوتي ثابت بيتبعت لما حد يرد على رسالة ويكتب "جربوع".
   الأصل بيتخزن على /data/erin_jarbou3 (webp + ogg/opus + meta) — مفيش أي تحميل من نت.
   التغيير للمالك بس: يبعت الملصق الصوتي للبوت في الخاص وهو بيتسجل. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DIR = ((process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.') || '.') + '/erin_jarbou3';
const F = { sticker: path.join(DIR, 'sticker.webp'), audio: path.join(DIR, 'audio.ogg'), meta: path.join(DIR, 'meta.json') };

const CLEAN = /[\u064B-\u0652\u0670\u0640]/g;
export const normalize = (t) => String(t || '')
  .replace(CLEAN, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

export const TRIGGER = 'جربوع';
/* البادئة (نقطة/هاش/سلاش/تعجب) — الأمر الرسمي ".جربوع" */
export const hasPrefix = (t) => /^[.#/!]/.test(String(t || '').trim());

/* الزناد: ".جربوع" (ومعاه منشن أو أي كلام تاني)، أو "جربوع" لوحدها كرد */
export const isTrigger = (t) => {
  const raw = String(t || '').trim();
  const body = raw.replace(/^[.#/!]+\s*/, '');
  if (hasPrefix(raw)) return normalize(body.split(/\s+/)[0] || '') === TRIGGER;
  return normalize(body) === TRIGGER;
};

export const hasAsset = () => { try { return fs.existsSync(F.sticker) && fs.existsSync(F.audio); } catch { return false; } };

export const loadAsset = () => {
  if (!hasAsset()) return null;
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(F.meta, 'utf8')); } catch {}
  return {
    sticker: fs.readFileSync(F.sticker),
    audio: fs.readFileSync(F.audio),
    durationMs: Number(meta.durationMs) || 1000,
    mime: meta.mime || 'audio/ogg; codecs=opus',
    native: !!meta.native,       /* الصوت اللي اتسجل mp4 (native) ولا ogg/opus */
    at: meta.at || 0
  };
};

const writeMeta = (meta) => { fs.writeFileSync(F.meta, JSON.stringify(meta)); return meta; };

/* حفظ الأصل من بايتات جاهزة (مسار .S7): بيستبدل أي أصل قديم */
export const saveAssetFromBuffers = ({ sticker, audio, durationMs, mime, source, native } = {}) => {
  if (!sticker?.length || !audio?.length) return { ok: false, error: 'empty' };
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(F.sticker, sticker);
  fs.writeFileSync(F.audio, audio);
  const meta = writeMeta({
    at: Date.now(),
    durationMs: Math.max(500, Math.round(Number(durationMs) || 1000)),
    mime: mime || 'audio/ogg; codecs=opus',
    stickerBytes: sticker.length,
    audioBytes: audio.length,
    source: source || 's7',
    native: !!native,
    sha: crypto.createHash('sha256').update(sticker).update(audio).digest('hex').slice(0, 16)
  });
  return { ok: true, ...meta };
};

/* مسح الأصل — بيرجع true لو كان فيه حاجة اتشالت */
export const clearAsset = () => {
  let removed = false;
  for (const f of Object.values(F)) { try { if (fs.existsSync(f)) { fs.unlinkSync(f); removed = true; } } catch {} }
  return removed;
};

/* بياخد رسالة الملصق الصوتي الواردة (stickerMessage فيه audioMessage) ويحفظه */
export const saveAssetFromMessage = async (stk, downloadContentFromMessage) => {
  if (!stk) return { ok: false, error: 'no-sticker' };
  const au = stk.audioMessage;
  if (!au) return { ok: false, error: 'no-audio' };
  const read = async (node, type) => {
    const chunks = [];
    const s = await downloadContentFromMessage(node, type);
    for await (const c of s) chunks.push(c);
    return Buffer.concat(chunks);
  };
  const webp = await read(stk, 'sticker');
  const audio = await read(au, 'audio');
  if (!webp?.length || !audio?.length) return { ok: false, error: 'empty' };
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(F.sticker, webp);
  fs.writeFileSync(F.audio, audio);
  const meta = writeMeta({
    at: Date.now(),
    durationMs: Math.max(500, Math.round(Number(au.seconds || 1) * 1000)),
    mime: au.mimetype || 'audio/ogg; codecs=opus',
    stickerBytes: webp.length,
    audioBytes: audio.length,
    source: 'dm-capture',
    sha: crypto.createHash('sha256').update(webp).update(audio).digest('hex').slice(0, 16)
  });
  return { ok: true, ...meta };
};

export const paths = () => ({ ...F });
