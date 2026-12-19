import fs from 'node:fs';
import crypto from 'node:crypto';
process.env.SONG_API_URL = process.env.SONG_API_URL || 'https://eemadd-trap-and-rap-acestep.hf.space';
process.env.SONG_MODE = 'gradio';
process.env.SONG_TIMEOUT_MS = process.env.SONG_TIMEOUT_MS || '240000';
const { makeSong } = await import('./lib/song/index.js');
const t0 = Date.now();
const LYR = 'قلبي تعبان والليل طويل\nبمشي في الشارع لوحدي\nبحلم بيوم أحسن\nوالشمس تطلع عليّا';
try {
  const out = await makeSong(LYR, {});
  const buf = out.buf;
  fs.writeFileSync('/downloads/make-test.mp3', buf);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  console.log(JSON.stringify({ ok: true, mode: out.request?.mode, bytes: buf.length, sha256: sha, ms: Date.now() - t0, metas: out.metas || null }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, code: e?.code || null, error: String(e?.message || e).slice(0, 200), ms: Date.now() - t0 }));
}
