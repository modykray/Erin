/* رد البوت على استيكر: لما حد يرد باستيكر على رسالة من البوت (بالأخص فويس نوت)،
   بننزّل الاستيكر ونوصّفه للموديل (صورة للثابت، فريمات للأنيميشن، تفريغ لو فيه صوت)،
   وبعدين بنرد بأسلوب الشخصية اللي اترد عليها. مفيش أي تخزين: كل الملفات المؤقتة بتتمسح بعد الرد. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { geminiText } from './gemini.js';
import { isSentByUs } from './selfchat.js';
import { quotedId, lookupSent } from './voice_thread.js';

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args, tmo = 30000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 64 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

/* استيكر؟ (نفس الشكل اللي بييجي من واتساب) */
export const isStickerMsg = (m) => {
  const msg = m?.message || {};
  return !!(msg.stickerMessage || /sticker/i.test(String(m?.mtype || m?.mimetype || '')));
};

/* الاستيكر ده رد على رسالة من البوت نفسه؟ (fromMe أو رسالة بعتناها وسجلناها) */
export const isReplyToBot = (m) => {
  const q = m?.quoted;
  if (q) {
    const id = String(q.key?.id || q.id || '');
    if (q.key?.fromMe === true) return true;
    if (id && (isSentByUs(id) || lookupSent(id))) return true;
    if (q.fromMe === true) return true;
  }
  const id = quotedId(m);
  return !!(id && (isSentByUs(id) || lookupSent(id)));
};

/* الاستيكر لازم يرد على فويس نوت من شخصية (أمر صوت أو استكمال فويس)، مش على أي رسالة من البوت.
   السجل اللي بنكتبه وقت إرسال الفويس هو اللي بيحدد ده: رسالة نص/قائمة/أمر ملهاش سجل. */
export const voiceReplyRec = (m) => {
  const id = quotedId(m);
  if (!id) return null;
  return lookupSent(id);
};

export const isReplyToVoice = (m) => {
  if (!isReplyToBot(m)) return false;
  if (!voiceReplyRec(m)) return false;
  const q = m?.quoted;
  const am = q?.message?.audioMessage || q?.audioMessage || q?.msg?.audioMessage;
  /* لو نوع الرسالة معروف ومش فويس → مش سياق أصوات */
  if (am && am.ptt === false && !/audio/i.test(String(am.mimetype || ''))) return false;
  return true;
};

/* صور الاستيكر للموديل: صورة واحدة للثابت، وشبكة ٢×٢ فريمات للمتحرك.
   sharp الأول (بيفهم الـanimated webp اللي ffmpeg-static مش بيفكّه)، وffmpeg كخطة بديلة. */
export const stickerFrames = async (buf, { animated = false } = {}) => {
  if (!buf?.length) throw new Error('empty-sticker');
  try {
    const sharp = (await import('sharp')).default;
    if (!animated) {
      const png = await sharp(buf).resize({ width: 512, withoutEnlargement: true }).png().toBuffer();
      return { png };
    }
    const meta = await sharp(buf).metadata();
    const n = Math.max(1, Number(meta.pages) || 1);
    const idx = n > 1 ? [...new Set([0, Math.floor((n - 1) / 3), Math.floor((2 * (n - 1)) / 3), n - 1])] : [0];
    const T = 240, COLS = 2, ROWS = Math.ceil(idx.length / COLS);
    const comps = [];
    for (let k = 0; k < idx.length; k++) {
      const tile = await sharp(buf, { page: idx[k] }).resize(T, T, { fit: 'contain', background: '#000' }).png().toBuffer();
      comps.push({ input: tile, left: (k % COLS) * T, top: Math.floor(k / COLS) * T });
    }
    const png = await sharp({ create: { width: COLS * T, height: ROWS * T, channels: 3, background: '#000' } })
      .composite(comps).png().toBuffer();
    return { png, frames: idx.length };
  } catch (e) {
    /* خطة بديلة: ffmpeg (بيشتغل مع الستيكر الثابت دايمًا) */
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'stk-'));
    const bin = await ffBin();
    const src = path.join(work, 'in.webp');
    fs.writeFileSync(src, buf);
    const out = path.join(work, 'one.png');
    const r = await run(bin, ['-hide_banner', '-y', '-i', src, '-vf', 'scale=512:-1:force_original_aspect_ratio=decrease', '-frames:v', '1', out]);
    try {
      if (r.code !== 0 || !fs.existsSync(out)) throw new Error('frame-fail');
      return { png: fs.readFileSync(out) };
    } finally { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} }
  }
};

/* صوت الاستيكر (لو موجود) → mp3 عشان يتفرّغ */
export const stickerAudio = async (buf, dir) => {
  const bin = await ffBin();
  const src = path.join(dir, 'in.webp');
  const out = path.join(dir, 'a.mp3');
  if (!fs.existsSync(src)) fs.writeFileSync(src, buf);
  const r = await run(bin, ['-hide_banner', '-y', '-i', src, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '32k', out]);
  if (r.code !== 0 || !fs.existsSync(out)) return null;
  return fs.readFileSync(out);
};

const DESCRIBE_SYS = 'انت بتوصف استيكر واتساب لموديل تاني عشان يرد عليه. اوصف اللي في الصورة بالعربي في سطر أو سطرين: '
  + 'الشخصية أو الوش، التعبير (مبسوط/مصدوم/مستفز/بيضحك/غضبان)، الحركة لو فيه، وأي كلام مكتوب. '
  + 'متألّفش حاجة مش باينة. لو الصورة مش واضحة قول: (استيكر مش واضح).';

/* وصف الاستيكر بالكامل. بيرجع نص وصفي أو '' لو فشل. */
export const describeSticker = async (buf, opts = {}) => {
  const sticker = opts.sticker || {};
  const animated = !!(sticker.isAnimated || sticker.isVideo);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'stk-'));
  try {
    let image = null;
    try {
      const f = await stickerFrames(buf, { animated });
      image = { data: Buffer.from(f.png).toString('base64'), mime: 'image/png' };
      opts.log?.('[ERIN-STKR] frames', JSON.stringify({ animated, frames: f.frames || 1, bytes: f.png.length }));
    } catch (e) { opts.log?.('[ERIN-STKR] frame-fail', String(e?.message || e).slice(0, 60)); }

    /* صوت الاستيكر لو موجود: بيتفرّغ وبيتبعت مع الصورة */
    let said = '';
    try {
      const audio = await stickerAudio(buf, work);
      if (audio && opts.transcribe) {
        said = String(await opts.transcribe(audio) || '').trim();
        if (/مفيش كلام واضح/.test(said)) said = '';
      }
    } catch {}

    if (!image && !said) return '';
    const user = 'اوصف الاستيكر ده.' + (said ? `\nوفيه صوت بيقول: ${said}` : '');
    const r = await (opts.ask || geminiText)({
      system: DESCRIBE_SYS, user, image: image || undefined, maxTokens: 160, temperature: 0.4, timeout: 25000,
    });
    const out = String(r?.text || '').trim();
    if (!out || /استيكر مش واضح/.test(out)) return '';
    return said ? `${out}\n(صوت الاستيكر: ${said})` : out;
  } finally { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} }
};

/* نص السؤال اللي بيروح للشخصية: وصف الاستيكر + اللي كانت بترد عليه */
export const stickerQuestion = (desc, quotedText = '') => {
  const q = quotedText ? `\n\nالرسالة اللي هو بيرد عليها: «${String(quotedText).slice(0, 300)}»` : '';
  return `حد رد عليك باستيكر${desc ? `، وده اللي فيه: ${desc}` : ' (مش واضح)'}${q}\n\nرد عليه رد قصير بأسلوبك على اللي في الاستيكر.`;
};
