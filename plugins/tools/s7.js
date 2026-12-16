/* S7: رد على فيديو قصير بأمر .S7 → البوت يبعته ملصق صوتي (ملصق متحرك + صوته).
   كل التحويل محلي بـffmpeg، مفيش أي خدمة أو مفتاح. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { make, say } from '../../lib/funlib.js';
import { sendSoundSticker, logChunks } from '../../lib/soundsticker.js';
import { saveAssetFromBuffers } from '../../lib/jarbou3.js';

const MAX_BYTES = 950 * 1024;        /* حد واتساب للملصق وللصوت */
const MAX_SRC = 30 * 1024 * 1024;    /* أكبر فيديو بنستقبله */
const MAX_SEC = 5;                   /* ملصق الفيديو في واتساب ٥ ثواني */

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

/* مهلة كل ffmpeg أقل من مهلة الأمر نفسه عشان لو علّق نعرف ونسجل بدل ما الأمر يموت ساكت */
const run = (bin, args, tmo = 25000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    if (err && err.killed) console.error('[S7-FF] timeout', tmo, args.slice(0, 8).join(' '));
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

const withTimeout = (pr, ms, tag) => Promise.race([
  pr,
  new Promise((_, rej) => setTimeout(() => rej(new Error(tag + ' timeout after ' + ms + 'ms')), ms)),
]);


/* تشخيص مؤقت: تركيب ملف ogg/opus اللي بنبعته (صفحات، باكِتات، pre-skip، آخر granule) */
const oggInfo = (buf) => {
  let off = 0, pages = 0, packets = 0, preSkip = null, lastGranule = 0;
  while (off + 27 <= buf.length) {
    if (buf.toString('ascii', off, off + 4) !== 'OggS') break;
    const segs = buf[off + 26];
    if (off + 27 + segs > buf.length) break;
    let bodyLen = 0;
    for (let i = 0; i < segs; i++) bodyLen += buf[off + 27 + i];
    const granule = Number(buf.readBigUInt64LE(off + 6));
    if (granule > 0) lastGranule = granule;
    pages++;
    const body = off + 27 + segs;
    for (let i = 0; i < segs; i++) { if (buf[off + 27 + i] < 255) packets++; }
    if (preSkip === null && body + 8 <= buf.length && buf.toString('ascii', body, body + 8) === 'OpusHead') preSkip = buf.readUInt16LE(body + 10);
    off = body + bodyLen;
  }
  return { pages, packets, preSkip, lastGranule, sec: lastGranule ? +(lastGranule / 48000).toFixed(3) : 0 };
};

/* تشخيص أعمق: جدول صفحات الـogg (EOS/تسلسل/جرانول) + فك ترميز الصوت للتحقق منه */
const readU24 = (buf, off) => buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16);

const oggPages = (buf) => {
  const pages = [];
  let off = 0;
  while (off + 27 <= buf.length && buf.toString('ascii', off, off + 4) === 'OggS') {
    const flags = buf[off + 5];
    const segs = buf[off + 26];
    if (off + 27 + segs > buf.length) break;
    let bodyLen = 0;
    for (let i = 0; i < segs; i++) bodyLen += buf[off + 27 + i];
    pages.push({
      flags, eos: !!(flags & 4), bos: !!(flags & 2), cont: !!(flags & 1),
      seq: buf.readUInt32LE(off + 18), granule: Number(buf.readBigUInt64LE(off + 6)), bodyLen,
    });
    off += 27 + segs + bodyLen;
  }
  const last = pages[pages.length - 1] || null;
  return {
    count: pages.length,
    eos: !!(last && last.eos),
    seqOk: pages.every((pg, i) => pg.seq === i),
    lastGranule: last ? last.granule : 0,
    lastBody: last ? last.bodyLen : 0,
    tail: pages.slice(-2).map((pg) => `${pg.seq}:${pg.flags}:${pg.granule}:${pg.bodyLen}`),
  };
};

/* خصائص الملصق نفسه: عدد الفريمات ومدة الأنيميشن من الـANMF */
const webpInfo = (buf) => {
  const out = { bytes: buf.length, frames: 0, animMs: 0, canvas: '', flags: 0, chunks: {} };
  let off = 12;
  while (off + 8 <= buf.length) {
    const fourcc = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (off + 8 + size > buf.length) break;
    out.chunks[fourcc] = (out.chunks[fourcc] || 0) + 1;
    if (fourcc === 'VP8X' && size >= 10) {
      out.flags = buf[off + 8];
      out.canvas = `${readU24(buf, off + 8 + 4) + 1}x${readU24(buf, off + 8 + 7) + 1}`;
    }
    if (fourcc === 'ANMF' && size >= 16) { out.frames++; out.animMs += readU24(buf, off + 8 + 12); }
    off += 8 + size + (size & 1);
  }
  out.animated = !!(out.flags & 0x02);
  return out;
};

/* فك ترميز الصوت اللي هنبعته فعلاً: لازم يطلع صوت، مش أخطاء */
const decodeCheck = (bin, file) => new Promise((res) => {
  execFile(bin, ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '1', '-ar', '48000', '-'],
    { maxBuffer: 64 * 1024 * 1024, timeout: 60000, encoding: 'buffer' }, (err, so, se) => {
      const pcm = Buffer.isBuffer(so) ? so : Buffer.alloc(0);
      let peak = 0, nonzero = 0;
      for (let i = 0; i + 1 < pcm.length; i += 2) {
        const v = Math.abs(pcm.readInt16LE(i));
        if (v > peak) peak = v;
        if (v > 32) nonzero++;
      }
      const samples = Math.floor(pcm.length / 2);
      res({
        ok: !err && samples > 0,
        err: String(se || '').replace(/\s+/g, ' ').trim().slice(0, 180),
        samples, sec: +(samples / 48000).toFixed(3),
        peakDb: peak ? +(20 * Math.log10(peak / 32768)).toFixed(1) : null,
        nonzeroPct: samples ? +((nonzero / samples) * 100).toFixed(1) : 0,
      });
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

export default make('s7', 60000, async (m, { conn, text }) => {
  /* وضع تجريبي: .S7 2 يبني الملصق زي اللي واتساب نفسه بيبعته (حقل 24 + صوت mp4 + مدة أطول) */
  const NATIVE = !/^(old|1)$/i.test(String(text || '').trim());
  const q = m.quoted;
  if (!q) return m.reply('*رد على فيديو قصير واكتب .S7*\n_البوت يحوّله ملصق متحرك بصوته 🐦_');
  if (notVideo(q)) return m.reply('*ده مش فيديو 🐦*\nرد على فيديو واكتب .S7');

  let src = '';
  let dir = '';
  try {
    let buf = null;
    console.log('[S7-ENTER]', JSON.stringify({
      group: /@g\.us$/.test(String(m.chat)), quoted: !!q,
      mime: String(q?.mimetype || ''), type: String(q?.mtype || q?.type || ''),
    }));
    const dlAt = Date.now();
    try {
      buf = await withTimeout(q.download(), 20000, 'download');
      console.log('[S7-DL] ok', buf?.length || 0, 'bytes in', Date.now() - dlAt, 'ms');
    } catch (e) { console.error('[ERIN-ERR] s7 dl', Date.now() - dlAt + 'ms', e?.message); }
    if (!buf || !buf.length) return say(conn, m, 'مش عارف أنزّل الفيديو ده 😅 جرب تبعته تاني');
    if (buf.length > MAX_SRC) return say(conn, m, 'الفيديو كبير أوي 🙈 ابعت واحد أقصر من ٣٠ ميجا');

    dir = fs.mkdtempSync(path.join(os.tmpdir(), 's7-'));
    src = path.join(dir, 'in.bin');
    fs.writeFileSync(src, buf);

    const bin = await ffBin();
    const probe = await run(bin, ['-hide_banner', '-i', src]);
    console.log('[S7-STEP] probe done', Date.now() - dlAt, 'ms');
    if (!hasAudio(probe.stderr)) return say(conn, m, 'الفيديو ده مفيهوش صوت 🙉\nالملصق الصوتي محتاج فيديو فيه صوت');
    const real = durOf(probe.stderr);
    const cap = NATIVE ? 14 : MAX_SEC;
    const dur = Math.max(1, Math.min(cap, Math.round(real || cap)));

    const webp = path.join(dir, 'out.webp');
    const audPath = path.join(dir, NATIVE ? 'out.m4a' : 'out.ogg');

    const makeWebp = async (fps, qv) => {
      try { fs.unlinkSync(webp); } catch {}
      const r = await run(bin, ['-hide_banner', '-y', '-t', String(dur), '-i', src, '-an',
        '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
        '-c:v', 'libwebp', '-lossless', '0', '-q:v', String(qv), '-loop', '0', '-pix_fmt', 'yuva420p', webp]);
      return r.code === 0 && fs.existsSync(webp) && fs.statSync(webp).size > 1024;
    };
    let okWebp = false;
    let chosenFps = 0, chosenQv = 0;
    const profiles = NATIVE ? [[10, 50], [8, 40], [6, 28], [4, 20]] : [[12, 60], [10, 45], [8, 32], [6, 25]];
    for (const [fps, qv] of profiles) {
      okWebp = await makeWebp(fps, qv);
      if (okWebp) { chosenFps = fps; chosenQv = qv; }
      if (okWebp && fs.statSync(webp).size <= MAX_BYTES) break;
      okWebp = false;
    }
    if (!okWebp) return say(conn, m, 'مش قادر أحوّل الفيديو ده لملصق 😕 جرب فيديو تاني أقصر');

    const makeAudio = async (br) => {
      try { fs.unlinkSync(audPath); } catch {}
      const args = NATIVE
        ? ['-hide_banner', '-y', '-t', String(dur), '-i', src, '-vn', '-map', '0:a:0',
          '-ac', '1', '-ar', '44100', '-af', `apad=whole_dur=${dur}`, '-c:a', 'aac', '-b:a', br,
          '-movflags', '+faststart', audPath]
        : ['-hide_banner', '-y', '-t', String(dur), '-i', src, '-vn', '-map', '0:a:0',
          '-ac', '1', '-ar', '48000', '-af', `apad=whole_dur=${dur}`, '-c:a', 'libopus', '-b:a', br, '-vbr', 'on', audPath];
      const r = await run(bin, args);
      return r.code === 0 && fs.existsSync(audPath) && fs.statSync(audPath).size > 512;
    };
    let okOgg = false;
    let chosenBr = '';
    for (const br of (NATIVE ? ['64k', '48k', '32k'] : ['48k', '32k', '24k'])) {
      okOgg = await makeAudio(br);
      if (okOgg) chosenBr = br;
      if (okOgg && fs.statSync(audPath).size <= MAX_BYTES) break;
      okOgg = false;
    }
    if (!okOgg) return say(conn, m, 'مش قادر أطلع الصوت من الفيديو ده 😕 جرب فيديو تاني');
    console.log('[S7-STEP] media ready', Date.now() - dlAt, 'ms');

    const sticker = fs.readFileSync(webp);
    const audio = fs.readFileSync(audPath);
    let oggSeconds = dur;
    /* تشخيص مؤقت: خصائص الفيديو الأصلي والميديا اللي بنيناها */
    try {
      const op = await run(bin, ['-hide_banner', '-i', audPath]);
      const os_ = String(op.stderr || '');
      const om = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(os_);
      if (om) { const _d = +om[1] * 3600 + +om[2] * 60 + +om[3]; if (_d > 0.2) oggSeconds = Math.max(1, Math.round(_d)); }
      const oc = /Audio:\s*([a-z0-9]+)[^,]*,\s*(\d+) Hz,\s*([a-z]+)/i.exec(os_);
      const vs = String(probe.stderr || '');
      const vc = /Video:\s*([a-z0-9]+)[^,]*/.exec(vs);
      const vr = /Video:.*?(\d{2,5})x(\d{2,5})/.exec(vs);
      const vol = async (args) => {
        const r = await run(bin, ['-hide_banner', ...args, '-af', 'volumedetect', '-f', 'null', '-']);
        const m = /mean_volume:\s*(-?[\d.]+) dB/.exec(String(r.stderr || ''));
        const x = /max_volume:\s*(-?[\d.]+) dB/.exec(String(r.stderr || ''));
        return { mean: m ? +m[1] : null, max: x ? +x[1] : null };
      };
      const outVol = await vol(['-i', audPath]);
      const srcVol = await vol(['-t', '1', '-i', src, '-vn', '-map', '0:a:0']);
      const oi = oggInfo(audio);
      logChunks('[S7-SRC]', {
        native: NATIVE, group: /@g\.us$/.test(String(m.chat)), srcBytes: buf.length, realDur: real, dur,
        srcVideo: vc ? vc[1] : '', res: vr ? vr[1] + 'x' + vr[2] : '', srcAudio: hasAudio(vs),
        webpBytes: sticker.length, fps: chosenFps, qv: chosenQv,
        oggBytes: audio.length, br: chosenBr,
        oggDur: om ? (+om[1] * 3600 + +om[2] * 60 + +om[3]) : 0,
        oggCodec: oc ? oc[1] : '', hz: oc ? oc[2] : '', ch: oc ? oc[3] : '',
        outVol, srcVol, ogg: oi,
      });
    } catch (e) { console.error('[ERIN-ERR] s7 srclog', e?.message); }
    /* الأصل الثابت بتاع "جربوع": بيتسجل من المالك بس، وفي الخاص بس.
       أي حد تاني (أو أي جروب) بياخد الملصق زي العادة ومفيش أي حفظ ولا استبدال. */
    let jarbou3 = null;
    try {
      const dm = !String(m.chat || '').endsWith('@g.us');
      let ownerNow = m.isOwner === true;
      if (!ownerNow) { try { ownerNow = typeof globalThis.erinIsOwnerMsg === 'function' && !!globalThis.erinIsOwnerMsg(m); } catch {} }
      if (dm && ownerNow) {
        jarbou3 = saveAssetFromBuffers({
          sticker, audio, durationMs: oggSeconds * 1000,
          mime: NATIVE ? 'audio/mp4' : 'audio/ogg; codecs=opus', source: 's7', native: NATIVE,
        });
        console.log('[ERIN-JRB] saved', JSON.stringify({ ok: !!jarbou3?.ok, bytes: jarbou3?.stickerBytes || 0, audio: jarbou3?.audioBytes || 0 }));
      } else {
        console.log('[ERIN-JRB] skip', JSON.stringify({ dm, owner: !!ownerNow }));
      }
    } catch (e) { console.error('[ERIN-ERR] s7 jarbou3', e?.message); }
    /* تشخيص: نتحقق من الصوت والملصق اللي هنبعته بالظبط قبل الإرسال */
    try {
      const wi = webpInfo(sticker);
      const op2 = oggPages(audio);
      const dec = await decodeCheck(bin, audPath);
      const sa = /Audio:\s*([a-z0-9]+)[^,]*,\s*(\d+) Hz,\s*([a-z]+)/i.exec(String(probe.stderr || ''));
      logChunks('[S7-DEC]', {
        srcAudio: sa ? `${sa[1]}/${sa[2]}/${sa[3]}` : '',
        webp: { frames: wi.frames, animated: wi.animated, flags: wi.flags, canvas: wi.canvas, animMs: wi.animMs },
        oggPages: op2, dec,
        msgSeconds: oggSeconds,
      });
    } catch (e) { console.error('[ERIN-ERR] s7 dec', e?.message); }
    try {
      await sendSoundSticker(conn, m.chat, {
        sticker, audio, durationMs: oggSeconds * 1000, quoted: m,
        native: NATIVE, audioMime: NATIVE ? 'audio/mp4' : 'audio/ogg; codecs=opus',
      });
      try { await m.react('🔊'); } catch {}
      if (jarbou3?.ok) { try { await m.reply('*✅ اتحفظ كأصل «جربوع»*'); } catch {} }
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
}, ['S7', 's7'], 'S7', { dm: true });
