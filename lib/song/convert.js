/* المساحة بترجع wav (٦ ميجا لـ٣٠ ثانية). بنحوّله mp3 خفيف قبل الإرسال. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args, tmo = 60000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 64 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

export const toMp3 = async (buf, { bitrate = '96k' } = {}) => {
  if (!buf?.length) throw new Error('EMPTY');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'song-'));
  const inPath = path.join(dir, 'in.audio');
  const outPath = path.join(dir, 'out.mp3');
  try {
    fs.writeFileSync(inPath, buf);
    const bin = await ffBin();
    const r = await run(bin, ['-y', '-loglevel', 'error', '-i', inPath, '-codec:a', 'libmp3lame', '-b:a', bitrate, outPath]);
    if (r.code !== 0) throw new Error('ffmpeg ' + r.code + ' ' + r.stderr.slice(0, 80));
    const out = fs.readFileSync(outPath);
    if (!out.length) throw new Error('EMPTY_OUT');
    return out;
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
};
