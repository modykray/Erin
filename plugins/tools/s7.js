/* S7: رد على فيديو قصير بأمر .S7 → البوت يبعته ملصق صوتي (ملصق متحرك + صوته).
   كل التحويل محلي بـffmpeg، مفيش أي خدمة أو مفتاح. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { make, say } from '../../lib/funlib.js';
import { sendSoundSticker } from '../../lib/soundsticker.js';

const MAX_BYTES = 950 * 1024;        /* حد واتساب للملصق وللصوت */
const MAX_SRC = 30 * 1024 * 1024;    /* أكبر فيديو بنستقبله */
const MAX_SEC = 5;                   /* ملصق الفيديو في واتساب ٥ ثواني */

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: 120000 }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

const durOf = (txt) => {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(txt || '');
  return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) : 0;
};
const hasAudio = (txt) => /Stream #\d+:\d+.*: Audio:/.test(txt || '');
/* بنقبل أي حاجة مش واضح إنها مش فيديو، وساعتها ffmpeg هو اللي يحكم */
const notVideo = (q) => {
  const mime = String(q?.mimetype || q?.msg?.mimetype || '');
  const type = String(q?.mtype || q?.type || '');
  if (/^video\//i.test(mime) || /video/i.test(type)) return false;
  return /^(image|audio|application)\//i.test(mime);
};

export default make('s7', 20000, async (m, { conn }) => {
  const q = m.quoted;
  if (!q) return m.reply('*رد على فيديو قصير واكتب .S7*\n_البوت يحوّله ملصق متحرك بصوته 🐦_');
  if (notVideo(q)) return m.reply('*ده مش فيديو 🐦*\nرد على فيديو قصير (لحد ٥ ثواني) واكتب .S7');

  let src = '';
  let dir = '';
  try {
    let buf = null;
    try { buf = await q.download(); } catch (e) { console.error('[ERIN-ERR] s7 dl', e?.message); }
    if (!buf || !buf.length) return say(conn, m, 'مش عارف أنزّل الفيديو ده 😅 جرب تبعته تاني');
    if (buf.length > MAX_SRC) return say(conn, m, 'الفيديو كبير أوي 🙈 ابعت واحد أقصر من ٣٠ ميجا');

    dir = fs.mkdtempSync(path.join(os.tmpdir(), 's7-'));
    src = path.join(dir, 'in.bin');
    fs.writeFileSync(src, buf);

    const bin = await ffBin();
    const probe = await run(bin, ['-hide_banner', '-i', src]);
    if (!hasAudio(probe.stderr)) return say(conn, m, 'الفيديو ده مفيهوش صوت 🙉\nالملصق الصوتي محتاج فيديو فيه صوت');
    const real = durOf(probe.stderr);
    const dur = Math.max(1, Math.min(MAX_SEC, Math.round(real || MAX_SEC)));

    const webp = path.join(dir, 'out.webp');
    const ogg = path.join(dir, 'out.ogg');

    const makeWebp = async (fps, qv) => {
      try { fs.unlinkSync(webp); } catch {}
      const r = await run(bin, ['-hide_banner', '-y', '-t', String(dur), '-i', src, '-an',
        '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
        '-c:v', 'libwebp', '-lossless', '0', '-q:v', String(qv), '-loop', '0', '-pix_fmt', 'yuva420p', webp]);
      return r.code === 0 && fs.existsSync(webp) && fs.statSync(webp).size > 1024;
    };
    let okWebp = false;
    for (const [fps, qv] of [[12, 60], [10, 45], [8, 32], [6, 25]]) {
      okWebp = await makeWebp(fps, qv);
      if (okWebp && fs.statSync(webp).size <= MAX_BYTES) break;
      okWebp = false;
    }
    if (!okWebp) return say(conn, m, 'مش قادر أحوّل الفيديو ده لملصق 😕 جرب فيديو تاني أقصر');

    const makeOgg = async (br) => {
      try { fs.unlinkSync(ogg); } catch {}
      const r = await run(bin, ['-hide_banner', '-y', '-t', String(dur), '-i', src, '-vn', '-map', '0:a:0',
        '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', br, '-vbr', 'off', ogg]);
      return r.code === 0 && fs.existsSync(ogg) && fs.statSync(ogg).size > 512;
    };
    let okOgg = false;
    for (const br of ['48k', '32k', '24k']) {
      okOgg = await makeOgg(br);
      if (okOgg && fs.statSync(ogg).size <= MAX_BYTES) break;
      okOgg = false;
    }
    if (!okOgg) return say(conn, m, 'مش قادر أطلع الصوت من الفيديو ده 😕 جرب فيديو تاني');

    const sticker = fs.readFileSync(webp);
    const audio = fs.readFileSync(ogg);
    try {
      await sendSoundSticker(conn, m.chat, { sticker, audio, durationMs: dur * 1000, quoted: m });
      try { await m.react('🔊'); } catch {}
    } catch (e) {
      console.error('[ERIN-ERR] s7 send', e?.message);
      try { await conn.sendMessage(m.chat, { sticker }, { quoted: m }); } catch {}
      await say(conn, m, '_الملصق الصوتي مش راضي يتبعت دلوقتي، ده الملصق لوحده 🐦_');
    }
  } catch (e) {
    console.error('[ERIN-ERR] s7', e?.message);
    await say(conn, m, 'حصلت مشكلة وأنا بحوّل الفيديو 😕 جرب تاني');
  } finally {
    try { if (dir) fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
}, ['S7', 's7'], 'S7');
