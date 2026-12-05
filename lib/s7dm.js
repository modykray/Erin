/* تجربة داخلية لملصق الصوت: /s7dm
   بيبني فيديو اختبار (٤ ثواني، لون + نغمة)، يحوّله ملصق صوتي، ويبعته لشات إيرين نفسه (DM بس).
   مفيش أي جمهور تاني: الجمهور ثابت على رقم صاحب البوت. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { sendSoundSticker } from './soundsticker.js';

const OWNER_LID = '168659775398062@lid';
let busy = false;

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};
const run = (bin, args) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: 120000 }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, err: String(se || '') });
  });
});

const buildTestClip = async (bin, file) => {
  const r = await run(bin, ['-hide_banner', '-y',
    '-f', 'lavfi', '-i', 'color=c=0x1b3a6b:s=512x512:d=4',
    '-f', 'lavfi', '-i', 'sine=frequency=660:duration=4',
    '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', file]);
  return r.code === 0 && fs.existsSync(file) && fs.statSync(file).size > 1024;
};

const handler = async (req, res, url) => {
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  if (busy) return send(429, { ok: false, error: 'busy' });
  busy = true;
  let dir = '';
  try {
    const sock = globalThis.erinSock;
    if (!sock?.user?.id) return send(503, { ok: false, error: 'socket not ready' });
    const bin = await ffBin();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 's7dm-'));
    const src = path.join(dir, 'in.mp4');
    const webp = path.join(dir, 'out.webp');
    const ogg = path.join(dir, 'out.ogg');
    if (!await buildTestClip(bin, src)) return send(500, { ok: false, error: 'clip build failed' });

    const w = await run(bin, ['-hide_banner', '-y', '-t', '4', '-i', src, '-an',
      '-vf', 'fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
      '-c:v', 'libwebp', '-lossless', '0', '-q:v', '60', '-loop', '0', '-pix_fmt', 'yuva420p', webp]);
    if (w.code !== 0) return send(500, { ok: false, error: 'webp failed', detail: w.err.slice(-200) });

    const a = await run(bin, ['-hide_banner', '-y', '-t', '4', '-i', src, '-vn', '-map', '0:a:0',
      '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', ogg]);
    if (a.code !== 0) return send(500, { ok: false, error: 'ogg failed', detail: a.err.slice(-200) });

    const sticker = fs.readFileSync(webp);
    const audio = fs.readFileSync(ogg);
    const id = await sendSoundSticker(sock, OWNER_LID, { sticker, audio, durationMs: 4000 });
    console.log('[S7-DM] test sent', JSON.stringify({ id, webp: sticker.length, ogg: audio.length }));
    return send(200, { ok: true, messageId: id, webpBytes: sticker.length, audioBytes: audio.length });
  } catch (e) {
    console.error('[ERIN-ERR] s7dm', e?.message);
    return send(500, { ok: false, error: e?.message || 'failed' });
  } finally {
    busy = false;
    try { if (dir) fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
};

global.webRoutes ??= [];
global.webRoutes.push({ prefix: '/s7dm', handler });
