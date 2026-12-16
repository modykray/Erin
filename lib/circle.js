/* دايرة الفيديو اللي بتتبعت مع `.اوامر` (رسالة فيديو دائرية = ptvMessage).
   الأصل بيتقرأ من الفوليوم الأول (/data/erin_circle.mp4) عشان يتبدل من غير نشر،
   وبعده من assets/erin-circle.mp4 لو موجود. مفيش ملف = مفيش دايرة، ومفيش أي خطأ.
   التحويل محلي بـffmpeg-static: قص مربّع من النص + 480x480 + h264/aac، وأقصى ٦٠ ثانية. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
export const MAX_SEC = 60;
const SIZE = 480;

export const candidates = () => [
  path.join(DATA_DIR, 'erin_circle.mp4'),
  new URL('../../assets/erin-circle.mp4', import.meta.url),
];

export const sourceFile = () => {
  for (const p of candidates()) {
    try {
      const f = typeof p === 'string' ? p : p.pathname;
      if (fs.existsSync(f) && fs.statSync(f).size > 1024) return f;
    } catch {}
  }
  return null;
};

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args, tmo = 60000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

const durOf = (txt) => {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(txt || '');
  return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) : 0;
};

/* قص مربّع من نص الفيديو + توحيد المقاس + صوت aac. بيرجع {buf, seconds} أو null. */
export const build = async (src) => {
  const bin = await ffBin();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'circle-'));
  const out = path.join(dir, 'out.mp4');
  try {
    const probe = await run(bin, ['-hide_banner', '-i', src]);
    const dur = durOf(probe.stderr);
    if (!dur) return null;
    const sec = Math.min(MAX_SEC, Math.max(1, Math.round(dur)));
    const crop = `crop='min(iw,ih)':'min(iw,ih)',scale=${SIZE}:${SIZE}:flags=lanczos,setsar=1`;
    const r = await run(bin, ['-hide_banner', '-y', '-t', String(sec), '-i', src,
      '-vf', crop, '-r', '25', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-ac', '1', '-movflags', '+faststart', out]);
    if (r.code !== 0 || !fs.existsSync(out)) return null;
    const buf = fs.readFileSync(out);
    if (!buf.length) return null;
    return { buf, seconds: sec, bytes: buf.length, sourceSec: +dur.toFixed(2) };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
};

let cache = null;          /* { key, buf, seconds } */
let cachedMiss = 0;

export const load = async () => {
  const src = sourceFile();
  if (!src) return null;
  let st;
  try { st = fs.statSync(src); } catch { return null; }
  const key = `${src}|${st.size}|${st.mtimeMs}`;
  if (cache && cache.key === key) return cache;
  if (cachedMiss && Date.now() - cachedMiss < 60000) return null;   /* متجرب وفشل قريب */
  const built = await build(src);
  if (!built) { cachedMiss = Date.now(); console.log('[ERIN-CIRCLE] build-fail'); return null; }
  cache = { key, ...built };
  console.log('[ERIN-CIRCLE] ready', JSON.stringify({ bytes: built.bytes, sec: built.seconds, sourceSec: built.sourceSec }));
  return cache;
};

/* بيبعت الدايرة لو فيه أصل؛ بيرجع true لو اتبعتت. مفيش أي رفع لخطأ للمستخدم. */
export const sendCircle = async (conn, chat, quoted) => {
  const c = await load();
  if (!c) return false;
  try {
    if (typeof conn?.circular !== 'function') throw new Error('no-circular');
    await conn.circular(chat, { vid: c.buf, sec: c.seconds }, quoted);
    console.log('[ERIN-CIRCLE] sent', JSON.stringify({ bytes: c.bytes, sec: c.seconds }));
    return true;
  } catch (e) {
    console.log('[ERIN-CIRCLE] send-fail', String(e?.message || e).slice(0, 90));
    return false;
  }
};
