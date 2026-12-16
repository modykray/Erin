/* دايرة الفيديو اللي بتتبعت مع `.اوامر` (رسالة فيديو دائرية = ptvMessage).
   الأصل مش واحد: مجلد على الفوليوم (/data/erin_circles) فيه مجموعة فيديوهات،
   وكل مرة حد يكتب `.اوامر` بنبعت واحد عشوائي، مش بنكرر اللي اتبعت قبل كده على طول.
   كل فيديو بيتحول مرة واحدة (مربّع 480، ≤٦٠ ثانية) وبيتكاش في الذاكرة.
   الفيديو اللي أصلًا مربّع 480 بـh264 بيتبعت زي ما هو — نفس مسار .تست7 بالظبط.
   مفيش مجلد أو مفيش فيديوهات = مفيش دايرة، ومفيش أي خطأ للمستخدم. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
export const MAX_SEC = 60;
const SIZE = 480;
const EXT = /\.(mp4|mov|webm|mkv|m4v)$/i;

export const poolDir = () => path.join(DATA_DIR, 'erin_circles');

/* ملف قديم واحد اتسجل بالغلط (مش فيديو إيرن) — بيتشال عشان مستحيل يتبعت */
export const dropLegacy = () => {
  const legacy = path.join(DATA_DIR, 'erin_circle.mp4');
  try { if (fs.existsSync(legacy)) { fs.unlinkSync(legacy); console.log('[ERIN-CIRCLE] legacy-removed'); } } catch (e) { console.log('[ERIN-CIRCLE] legacy-fail', String(e?.message || e).slice(0, 60)); }
};
dropLegacy();

export const listPool = () => {
  try {
    return fs.readdirSync(poolDir())
      .filter((f) => EXT.test(f))
      .map((f) => {
        const p = path.join(poolDir(), f);
        try { const st = fs.statSync(p); return { name: f, file: p, size: st.size, mtime: st.mtimeMs }; } catch { return null; }
      })
      .filter((x) => x && x.size > 1024)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch { return []; }
};

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args, tmo = 90000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

const durOf = (txt) => {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(txt || '');
  return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) : 0;
};

/* تحويل واحد: مربّع من النص + 480 + h264/aac + أقصى ٦٠ ثانية. أو passthrough لو جاهز. */
export const build = async (src) => {
  const bin = await ffBin();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'circle-'));
  const out = path.join(dir, 'out.mp4');
  try {
    const probe = await run(bin, ['-hide_banner', '-i', src]);
    const dur = durOf(probe.stderr);
    if (!dur) return null;
    const sec = Math.min(MAX_SEC, Math.max(1, Math.round(dur)));
    const vr = /Video:.*?(\d{2,5})x(\d{2,5})/.exec(probe.stderr);
    const square = vr && vr[1] === vr[2];
    const okCodec = /Video:\s*h264/i.test(probe.stderr);
    if (square && okCodec && dur <= MAX_SEC) {
      const raw = fs.readFileSync(src);
      if (raw.length > 1024) return { buf: raw, seconds: sec, bytes: raw.length, sourceSec: +dur.toFixed(2), passthrough: true };
    }
    const crop = `crop='min(iw,ih)':'min(iw,ih)',scale=${SIZE}:${SIZE}:flags=lanczos,setsar=1`;
    const r = await run(bin, ['-hide_banner', '-y', '-t', String(sec), '-i', src,
      '-vf', crop, '-r', '25', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-ac', '1', '-movflags', '+faststart', out]);
    if (r.code !== 0 || !fs.existsSync(out)) return null;
    const buf = fs.readFileSync(out);
    if (!buf.length) return null;
    return { buf, seconds: sec, bytes: buf.length, sourceSec: +dur.toFixed(2), passthrough: false };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
};

/* كاش لكل فيديو: المفتاح = المسار + الحجم + وقت التعديل، فلو الملف اتغير بيتحول تاني */
const cache = new Map();
const cacheKey = (e) => `${e.file}|${e.size}|${e.mtime}`;
export const __cacheSize = () => cache.size;

const getClip = async (entry) => {
  const key = cacheKey(entry);
  if (cache.has(key)) return cache.get(key);
  const built = await build(entry.file);
  if (!built) { console.log('[ERIN-CIRCLE] build-fail', entry.name); return null; }
  if (cache.size > 30) cache.clear();
  const val = { key, name: entry.name, ...built };
  cache.set(key, val);
  console.log('[ERIN-CIRCLE] ready', JSON.stringify({ file: entry.name, bytes: built.bytes, sec: built.seconds, passthrough: !!built.passthrough }));
  return val;
};

let lastKey = '';   /* آخر فيديو اتبعت — مش بنكرره على طول لو فيه غيره */
let lastName = '';
export const __last = () => lastName;

export const pick = (pool) => {
  if (!pool.length) return null;
  const fresh = pool.filter((e) => cacheKey(e) !== lastKey);
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(Math.random() * from.length)];
};

export const sendCircle = async (conn, chat, quoted) => {
  const pool = listPool();
  if (!pool.length) return false;
  const entry = pick(pool);
  const clip = entry && await getClip(entry);
  if (!clip) return false;
  try {
    if (typeof conn?.circular !== 'function') throw new Error('no-circular');
    await conn.circular(chat, { vid: clip.buf, sec: clip.seconds }, quoted);
    lastKey = clip.key; lastName = clip.name;
    console.log('[ERIN-CIRCLE] sent', JSON.stringify({ file: clip.name, bytes: clip.bytes, sec: clip.seconds, pool: pool.length }));
    return true;
  } catch (e) {
    console.log('[ERIN-CIRCLE] send-fail', String(e?.message || e).slice(0, 90));
    return false;
  }
};
