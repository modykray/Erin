/* مزود TTS تاني (احتياطي): Google Translate — مجاني، بلا مفتاح، بيرجع mp3، وبنحوّله ogg/opus
   بـffmpeg عشان يتبعت فويس نوت عادي على واتساب.
   الفكرة: Fish لو وقع، إيرين مايسكتش ومايرجعش نص على طول — الصوت يفضل صوت بمزود تاني.
   ملاحظة: الصوت مختلف عن صوت الشخصية في Fish، فده احتياطي بس، مش الأساس. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { joinAudio } from './voice_chunk.js';

const GT_MAX = 180;

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args, tmo = 30000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

/* تقسيم لنص صغير: Google بيرفض أي طلب أطول من ~190 حرف */
export const splitForGoogle = (text, max = GT_MAX) => {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  /* كلمة أطول من الحد (نادرة) بتتقص زي ما هي */
  const words = raw.split(' ').filter(Boolean).flatMap((w) => (w.length > max ? w.match(new RegExp('.{1,' + max + '}', 'gs')) || [w] : [w]));
  const out = [];
  let cur = '';
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if ((cur + ' ' + w).length <= max) cur += ' ' + w;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  return out.length ? out : [String(text || '').slice(0, max)];
};

export const googleMp3 = async (text) => {
  const q = encodeURIComponent(String(text || '').slice(0, GT_MAX));
  const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&q=${q}&tl=ar&client=tw-ob`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (ErinBot)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error('gt ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1024) throw new Error('gt small');
  return buf;
};

/* أي صوت → ogg/opus مونو (الشكل اللي واتساب بيقبله كـptt) */
export const toOpus = async (buf) => {
  if (!buf?.length) throw new Error('EMPTY');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttsf-'));
  const src = path.join(dir, 'in.bin');
  const dst = path.join(dir, 'out.ogg');
  try {
    fs.writeFileSync(src, buf);
    const bin = await ffBin();
    const r = await run(bin, ['-v', 'error', '-y', '-i', src, '-c:a', 'libopus', '-b:a', '32k', '-ar', '48000', '-ac', '1', '-f', 'ogg', dst]);
    if (r.code !== 0) throw new Error('ffmpeg ' + String(r.stderr || '').slice(0, 60));
    const out = fs.readFileSync(dst);
    if (!out.length) throw new Error('ffmpeg empty');
    return out;
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
};

/* النص كله → فويس واحد ogg/opus بمزود جوجل */
export const googleTtsOpus = async (text, deps = {}) => {
  const fetchMp3 = deps.fetchMp3 || googleMp3;
  const conv = deps.toOpus || toOpus;
  const join = deps.join || joinAudio;
  const parts = splitForGoogle(text);
  const bufs = [];
  for (const p of parts) {
    const mp3 = await fetchMp3(p);
    bufs.push(await conv(mp3));
  }
  if (bufs.length === 1) return bufs[0];
  return join(bufs);
};
