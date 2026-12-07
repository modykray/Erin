import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { sendFile } from '../../system/ytdl.js';

/* ============================================================
   .لصوت — ترد على فيديو (أو أي ميديا فيها مسار صوت) والبوت
   يستخرج الصوت ويبعته mp3 عادي، قابل للتنقّل، وبجودة معقولة.
   الملفات اللي فوق سقف واتساب بتروح على تليجرام إيرين مع سطر هنا.
   ============================================================ */

let FF = 'ffmpeg';
const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); if (m?.default) FF = m.default; } catch {}
  return FF;
};

const run = (bin, args, timeout = 180000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout }, (err, stdout, stderr) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: String(stdout || ''), err: String(stderr || '') });
  });
});

const durOf = (txt) => {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(txt || '');
  return m ? Math.max(1, Math.round(+m[1] * 3600 + +m[2] * 60 + +m[3])) : 0;
};

/* بيحوّل أي بافر ميديا لـ mp3. بيرمي خطأ واضح لو مفيش مسار صوت */
export const extractAudioFromBuffer = async (buf, { title = 'audio', bitrate = '128k' } = {}) => {
  const dir = fs.existsSync('/tmp') ? '/tmp' : process.cwd();
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const src = path.join(dir, `erin_lsot_in_${stamp}`);
  const out = path.join(dir, `erin_lsot_out_${stamp}.mp3`);
  fs.writeFileSync(src, buf);
  const bin = await ffBin();
  try {
    const probe = await run(bin, ['-hide_banner', '-i', src], 30000);
    const hasAudio = /Stream #\d+:\d+.*: Audio:/.test(probe.err) || /Stream #\d+:\d+.*Audio:/.test(probe.err);
    if (!hasAudio) throw new Error('NO_AUDIO');
    const enc = await run(bin, [
      '-hide_banner', '-y', '-i', src, '-vn', '-map', '0:a:0',
      '-c:a', 'libmp3lame', '-b:a', bitrate, '-ar', '44100', '-ac', '2',
      '-write_xing', '1', '-id3v2_version', '3',
      '-metadata', `title=${String(title || 'audio').slice(0, 120)}`,
      out,
    ]);
    if (enc.code !== 0 || !fs.existsSync(out) || fs.statSync(out).size < 1024) {
      const why = (enc.err || '').split('\n').filter(Boolean).slice(-1)[0] || 'unknown';
      throw new Error('encode: ' + why.slice(0, 160));
    }
    return { file: out, dur: durOf(enc.err), bytes: fs.statSync(out).size };
  } finally {
    try { fs.unlinkSync(src); } catch {}
  }
};

const handler = async (m, { conn }) => {
  const q = m.quoted || m;
  const hasMedia = !!(q && (q.download || q.mimetype || q.mediaMessage || q.msg));
  if (!m.quoted && !hasMedia) return m.reply('*❲ 🎧 ❳* رد على فيديو أو مقطع صوتي بالأمر ده، وأنا أطلعلك الصوت لوحده.');
  try { m.react('⏳'); } catch {}
  let buf = null;
  try {
    buf = await q.download();
  } catch (e) {
    try { m.react('❌'); } catch {}
    return m.reply('❌ مش قادر أنزّل الميديا دي. جرّب ترد على الفيديو نفسه أو تبعته تاني.');
  }
  if (!buf || !buf.length) {
    try { m.react('❌'); } catch {}
    return m.reply('❌ الملف فاضي أو مش موجود. رد على فيديو تاني.');
  }
  const title = String(q.fileName || q.caption || q.text || 'audio').replace(/\.[a-z0-9]+$/i, '').slice(0, 100) || 'audio';
  try {
    const r = await extractAudioFromBuffer(buf, { title });
    const mb = Math.round(r.bytes / 1048576);
    console.log('[ERIN-LSOT]', `ok ${mb}MB ${r.dur}s chat=…${String(m.chat || '').slice(-6)}`);
    await sendFile(conn, m.chat, m, { file: r.file, title, ext: 'mp3', mime: 'audio/mpeg', noEncode: true }, 'audio');
    try { m.react('✅'); } catch {}
  } catch (e) {
    const msg = String(e?.message || e);
    console.log('[ERIN-LSOT]', `fail ${msg.slice(0, 120)}`);
    try { m.react('❌'); } catch {}
    if (msg === 'NO_AUDIO') return m.reply('❌ الميديا دي مفيهاش صوت أصلًا — فيديو من غير مسار صوت مش هينفع.');
    return m.reply('❌ مش عرفت أطلع الصوت من الملف ده.\n> لو الفيديو طويل أوي جرّب مقطع أقصر.');
  }
};

handler.usage = ['لصوت'];
handler.category = 'tools';
handler.command = ['لصوت', 'tomp3'];
export default handler;
