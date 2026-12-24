/* فيديو → استيكر متحرك (webp) للحدود اللي واتساب بيقبلها:
   ٥١٢×٥١٢، ٦ ثواني كحد أقصى، webp متحرك تحت ٥٠٠ كيلو.
   الصوت مستحيل في الاستيكر: صيغة WebP نفسها مفيهاش مسار صوت — ده حد المنصة. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

let FF = 'ffmpeg';
try { const m = await import('ffmpeg-static'); if (m?.default) FF = m.default; } catch {}

export const VIDEO_STICKER_MAX = 500 * 1024;
export const MAX_SECONDS = 6;
const FPS = 15;

const run = (args, tmo = 45000) => new Promise((res, rej) => {
  execFile(FF, args, { maxBuffer: 16 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    if (err) return rej(new Error(String(se || err.message || 'ffmpeg-fail').slice(0, 120)));
    res(so);
  });
});

/* بيرجع { buf, q, bytes } — بينزّل الجودة لحد ما يدخل تحت الحد */
export const toVideoSticker = async (input) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'giv-'));
  const inp = path.join(dir, 'in.bin');
  fs.writeFileSync(inp, input);
  try {
    for (const q of [75, 50, 30, 15, 5]) {
      const out = path.join(dir, `o${q}.webp`);
      await run(['-y', '-hide_banner', '-loglevel', 'error', '-t', String(MAX_SECONDS), '-i', inp,
        '-vf', `fps=${FPS},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0`,
        '-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', String(q), '-loop', '0', '-an', '-f', 'webp', out]);
      const st = fs.statSync(out);
      if (st.size > 0 && st.size <= VIDEO_STICKER_MAX) return { buf: fs.readFileSync(out), q, bytes: st.size };
    }
    throw new Error('too-big');
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
};


/* ===== مسار تجربة محمي: بيصنّع فيديوهات بمدة معيّنة ويحوّلها — من غير أي إرسال ===== */
const authed = (req) => {
  const t = String(process.env.ERIN_ADMIN_TOKEN || '').trim();
  const g = String((req.headers && req.headers['x-erin-token']) || '').trim();
  return !!t && !!g && g === t;
};

export const installTiProbeRoute = () => {
  if (globalThis.__tiProbeRoute) return false;
  globalThis.__tiProbeRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/ti-probe',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const secs = String((url && url.searchParams.get('secs')) || '3,8,30,60').split(',').map((x) => Number(x) || 3).slice(0, 8);
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tip-'));
      const out = [];
      try {
        for (const s of secs) {
          const src = path.join(dir, `s${s}.mp4`);
          await run(['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc=size=720x1280:rate=30:duration=${s}`,
            '-f', 'lavfi', '-i', `sine=frequency=440:duration=${s}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-shortest', src]);
          const inBytes = fs.statSync(src).size;
          const t0 = Date.now();
          try {
            const got = await toVideoSticker(fs.readFileSync(src));
            out.push({ inSec: s, inBytes, bytes: got.bytes, q: got.q, ms: Date.now() - t0 });
          } catch (e) {
            out.push({ inSec: s, inBytes, error: String(e && e.message || e).slice(0, 80) });
          }
        }
        console.log('[ERIN-GIV] probe', JSON.stringify(out.map((o) => ({ s: o.inSec, b: o.bytes, q: o.q }))));
        return send(200, { ok: out.every((o) => o.bytes), max: VIDEO_STICKER_MAX, limitSec: MAX_SECONDS, results: out });
      } catch (e) {
        return send(500, { ok: false, error: String(e && e.message || e).slice(0, 140) });
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
    },
  });
  console.log('[ERIN-GIV] route on /ti-probe');
  return true;
};
